import type { UUID } from './entities';
import { ancestorIds, type OutlineIndex, type OutlineRow, outlineRows } from './outline';

export const MAP_NODE_WIDTH = 240;
export const MAP_NODE_HEIGHT = 104;
const HORIZONTAL_GAP = 80;
const VERTICAL_GAP = 24;

export interface MapPosition {
  id: UUID;
  x: number;
  y: number;
}

export interface MapConnection {
  id: string;
  source: UUID;
  target: UUID;
}

export function focusedOutlineRows(
  tree: OutlineIndex,
  query: string,
  expanded: ReadonlySet<UUID>,
  collapsed: ReadonlySet<UUID>,
  focusId: UUID | null,
): OutlineRow[] {
  if (!focusId || !tree.byId.has(focusId) || query.trim()) {
    return outlineRows(tree, query, expanded, collapsed);
  }
  const ancestors = ancestorIds(tree, focusId);
  const rows = outlineRows(tree, '', new Set([...expanded, ...ancestors]), new Set([...collapsed].filter((id) => !ancestors.includes(id))));
  const start = rows.findIndex((row) => row.node.id === focusId);
  const first = rows[start];
  if (!first) return [];
  let end = start + 1;
  while (end < rows.length && (rows[end]?.depth ?? 0) > first.depth) end += 1;
  return rows.slice(start, end).map((row) => ({ ...row, depth: row.depth - first.depth }));
}

/** Deterministic left-to-right tree: leaf rows have constant spacing, each parent is centered over its visible children. */
export function layoutMindMap(rows: readonly OutlineRow[]): { positions: MapPosition[]; connections: MapConnection[] } {
  const visible = new Set(rows.map(({ node }) => node.id));
  const children = new Map<UUID, UUID[]>();
  const connections: MapConnection[] = [];
  for (const { node } of rows) {
    if (node.parentId !== null && visible.has(node.parentId)) {
      const group = children.get(node.parentId) ?? [];
      group.push(node.id);
      children.set(node.parentId, group);
      connections.push({ id: node.parentId + ':' + node.id, source: node.parentId, target: node.id });
    }
  }
  const y = new Map<UUID, number>();
  let leaf = 0;
  for (const { node } of rows) {
    if (!children.has(node.id)) {
      y.set(node.id, leaf * (MAP_NODE_HEIGHT + VERTICAL_GAP));
      leaf += 1;
    }
  }

  for (let index = rows.length - 1; index >= 0; index -= 1) {
    const row = rows[index];
    if (!row) continue;
    const group = children.get(row.node.id);
    if (!group?.length) continue;
    const first = group[0];
    const last = group[group.length - 1];
    y.set(row.node.id, ((first ? y.get(first) ?? 0 : 0) + (last ? y.get(last) ?? 0 : 0)) / 2);
  }
  return {
    positions: rows.map(({ node, depth }) => ({
      id: node.id, x: depth * (MAP_NODE_WIDTH + HORIZONTAL_GAP), y: y.get(node.id) ?? 0,
    })),
    connections,
  };
}
