import { describe, expect, it } from 'vitest';
import type { MindMapNode } from '../../src/domain/entities';
import { buildOutline, outlinePath, outlineRows, planNodeMove, validMoveParent } from '../../src/domain/outline';

function node(id: string, parentId: string | null, order: number, title = id): MindMapNode {
  return {
    id, courseId: 'course', parentId, order, title, nodeType: parentId === null ? 'root' : 'outline', sectionId: null,
    createdAt: '', updatedAt: '', revision: 1, deletedAt: null, collapsed: false, bookmarked: false, sourceKind: 'manual',
  };
}
const root = node('root', null, 0, '示範課程');
const a = { ...node('a', 'root', 0, '上層'), collapsed: true };
const b = node('b', 'root', 1, '另一節點');
const sub = node('sub', 'a', 0, '測試 ＡＢＣ');
const nodes = [b, sub, root, a];

describe('純科判結構及搜尋規則', () => {
  it('依父節點及 order 建立穩定大綱，收合只改顯示', () => {
    const tree = buildOutline(nodes, 'root', 'course');
    expect(outlineRows(tree).map(({ node }) => node.id)).toEqual(['root', 'a', 'b']);
    expect(outlineRows(tree, '', new Set(['a'])).map(({ node }) => node.id)).toEqual(['root', 'a', 'sub', 'b']);
    expect(outlinePath(tree, sub.id)).toBe('示範課程 / 上層 / 測試 ＡＢＣ');
    expect(a.collapsed).toBe(true);
  });
  it('搜尋正規化並顯示收合節點的完整祖先；不寫回原文', () => {
    const tree = buildOutline(nodes, 'root', 'course');
    expect(outlineRows(tree, ' abc ').map(({ node, matched }) => [node.id, matched])).toEqual([['root', false], ['a', false], ['sub', true]]);
    expect(outlineRows(tree, '無匹配')).toEqual([]);
    expect(sub.title).toBe('測試 ＡＢＣ');
  });
  it('拒絕重複 ID、額外根、遺失父節點、跨課程與循環', () => {
    expect(() => buildOutline([...nodes, a], 'root', 'course')).toThrow();
    expect(() => buildOutline([...nodes, node('extra', null, 0)], 'root', 'course')).toThrow();
    expect(() => buildOutline([root, { ...sub, parentId: 'missing' }], 'root', 'course')).toThrow();
    expect(() => buildOutline([root, { ...a, courseId: 'other' }], 'root', 'course')).toThrow();
    expect(() => buildOutline([root, { ...a, parentId: 'sub' }, sub], 'root', 'course')).toThrow();
  });
  it('移動規則拒絕根、自身、子孫與錯誤排序目標', () => {
    const tree = buildOutline(nodes, 'root', 'course');
    expect(validMoveParent(tree, 'a', 'sub')).toBe(false);
    expect(() => planNodeMove(tree, 'root', 'a', null)).toThrow();
    expect(() => planNodeMove(tree, 'a', 'a', null)).toThrow();
    expect(() => planNodeMove(tree, 'a', 'sub', null)).toThrow();
    expect(() => planNodeMove(tree, 'a', 'root', 'sub')).toThrow();
  });
  it('排序或跨層級移動只計算受影響的兄弟節點位置', () => {
    const tree = buildOutline(nodes, 'root', 'course');
    expect(planNodeMove(tree, 'b', 'root', 'a')).toEqual([
      { id: 'b', parentId: 'root', order: 0 }, { id: 'a', parentId: 'root', order: 1 },
    ]);
    expect(planNodeMove(tree, 'sub', 'root', 'a')).toEqual([
      { id: 'sub', parentId: 'root', order: 0 }, { id: 'a', parentId: 'root', order: 1 }, { id: 'b', parentId: 'root', order: 2 },
    ]);
    expect(planNodeMove(tree, 'b', 'root', null)).toEqual([]);
  });
  it('可處理 500 節點的測試樹與收合查找', () => {
    const large = [root, ...Array.from({ length: 499 }, (_, index) => node('n' + index, index === 0 ? 'root' : 'n' + Math.floor((index - 1) / 10), index))];
    const tree = buildOutline(large, 'root', 'course');
    expect(outlineRows(tree)).toHaveLength(500);
    expect(outlineRows(tree, 'n498').filter((row) => row.matched)).toHaveLength(1);
  });
});
