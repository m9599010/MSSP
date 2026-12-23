import { describe, expect, it } from 'vitest';
import type { MindMapNode } from '../../src/domain/entities';
import { focusedOutlineRows, layoutMindMap, MAP_NODE_HEIGHT, MAP_NODE_WIDTH } from '../../src/domain/mind-map-layout';
import { buildOutline, outlineRows } from '../../src/domain/outline';

function node(id: string, parentId: string | null, order: number, title = id): MindMapNode {
  return {
    id, courseId: 'course', parentId, order, title, nodeType: parentId === null ? 'root' : 'outline', sectionId: null,
    createdAt: '', updatedAt: '', revision: 1, deletedAt: null, collapsed: false, bookmarked: false, sourceKind: 'manual',
  };
}
const root = node('root', null, 0);
const a = node('a', 'root', 0, '第一節');
const b = node('b', 'root', 1, '第二節');
const child = node('child', 'a', 0, '子節點');
const nodes = [b, root, child, a];

describe('心智圖由同一科判樹投影', () => {
  it('以父子關係與兄弟順序決定位置及線，保留原始 UUID', () => {
    const tree = buildOutline(nodes, root.id, root.courseId);
    const rows = outlineRows(tree);
    const result = layoutMindMap(rows);
    expect(result.positions.map((position) => position.id)).toEqual(['root', 'a', 'child', 'b']);
    expect(result.connections.map(({ source, target }) => [source, target])).toEqual([['root', 'a'], ['a', 'child'], ['root', 'b']]);
    const byId = new Map(result.positions.map((position) => [position.id, position]));
    expect(byId.get('a')?.x).toBeGreaterThan(MAP_NODE_WIDTH);
    expect(byId.get('child')?.x).toBeGreaterThan(byId.get('a')?.x ?? 0);
    expect(byId.get('b')?.y).toBeGreaterThanOrEqual((byId.get('a')?.y ?? 0) + MAP_NODE_HEIGHT);
    expect(byId.get('root')?.y).toBe(((byId.get('a')?.y ?? 0) + (byId.get('b')?.y ?? 0)) / 2);
    expect(layoutMindMap(rows)).toEqual(result);
  });

  it('收合節點與搜尋只投影目前可見關聯，不產生孤兒邊', () => {
    const tree = buildOutline([root, { ...a, collapsed: true }, b, child], root.id, root.courseId);
    const collapsed = layoutMindMap(outlineRows(tree));
    expect(collapsed.positions.map(({ id }) => id)).toEqual(['root', 'a', 'b']);
    expect(collapsed.connections.map(({ target }) => target)).toEqual(['a', 'b']);
    const search = layoutMindMap(outlineRows(tree, '子節點'));
    expect(search.positions.map(({ id }) => id)).toEqual(['root', 'a', 'child']);
    expect(search.connections.map(({ target }) => target)).toEqual(['a', 'child']);
  });

  it('專注分支重設深度，保留根節點 breadcrumb 可取得，搜尋暫時回到全課程', () => {
    const tree = buildOutline([{ ...root, collapsed: true }, a, b, child], root.id, root.courseId);
    const focused = focusedOutlineRows(tree, '', new Set(), new Set(), a.id);
    expect(focused.map(({ node: entry, depth }) => [entry.id, depth])).toEqual([['a', 0], ['child', 1]]);
    expect(layoutMindMap(focused).connections).toEqual([{ id: 'a:child', source: 'a', target: 'child' }]);
    expect(focusedOutlineRows(tree, '第二節', new Set(), new Set(), a.id).map(({ node: entry }) => entry.id)).toEqual(['root', 'b']);
    expect(tree.root.collapsed).toBe(true);
  });

  it('500 個節點完整投影，坐標有限且同深度不重疊', () => {
    const large = [root, ...Array.from({ length: 499 }, (_, index) => node('n' + index, index === 0 ? 'root' : 'n' + Math.floor((index - 1) / 8), index))];
    const tree = buildOutline(large, root.id, root.courseId);
    const projection = layoutMindMap(outlineRows(tree));
    expect(projection.positions).toHaveLength(500);
    expect(projection.connections).toHaveLength(499);
    const levels = new Map<number, number[]>();
    for (const position of projection.positions) {
      expect(Number.isFinite(position.x) && Number.isFinite(position.y)).toBe(true);
      const level = levels.get(position.x) ?? [];
      level.push(position.y);
      levels.set(position.x, level);
    }
    for (const level of levels.values()) {
      level.sort((x, y) => x - y);
      for (let index = 1; index < level.length; index += 1) {
        expect((level[index] ?? 0) - (level[index - 1] ?? 0)).toBeGreaterThanOrEqual(MAP_NODE_HEIGHT);
      }
    }
  });
});
