import type { MindMapNode, UUID } from './entities';
import { DataError } from './data-errors';

export interface OutlineIndex {
  root: MindMapNode;
  byId: ReadonlyMap<UUID, MindMapNode>;
  children: ReadonlyMap<UUID, readonly MindMapNode[]>;
}

export interface OutlineRow {
  node: MindMapNode;
  depth: number;
  hasChildren: boolean;
  matched: boolean;
}

export interface NodePosition {
  id: UUID;
  parentId: UUID;
  order: number;
}

function invalid(message: string): never {
  throw new DataError('INVALID_REFERENCE', message);
}

/** Validate the complete active tree rather than trusting any imported parent chain. */
export function buildOutline(nodes: readonly MindMapNode[], rootId: UUID | null, courseId: UUID): OutlineIndex {
  const byId = new Map<UUID, MindMapNode>();
  const children = new Map<UUID, MindMapNode[]>();
  for (const node of nodes) {
    if (node.courseId !== courseId || node.deletedAt !== null || byId.has(node.id) || !Number.isInteger(node.order)) {
      invalid('科判包含不合法、重複或跨課程的節點。');
    }
    byId.set(node.id, node);
  }
  const root = rootId === null ? undefined : byId.get(rootId);
  if (!root || root.parentId !== null || root.nodeType !== 'root') invalid('課程缺少有效根節點。');

  for (const node of byId.values()) {
    if (node.id === root.id) continue;
    if (node.nodeType === 'root' || node.parentId === null || !byId.has(node.parentId)) {
      invalid('科判階層缺少有效父節點。');
    }
    const siblings = children.get(node.parentId) ?? [];
    siblings.push(node);
    children.set(node.parentId, siblings);
  }
  for (const siblings of children.values()) {
    siblings.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  }

  const visited = new Set<UUID>();
  const stack = [root];
  while (stack.length > 0) {
    const node = stack.pop();
    if (!node) continue;
    if (visited.has(node.id)) invalid('科判包含循環關聯。');
    visited.add(node.id);
    for (const child of children.get(node.id) ?? []) stack.push(child);
  }
  if (visited.size !== byId.size) invalid('科判包含循環或無法連接根節點的關聯。');
  return { root, byId, children };
}

export function requireOutlineNode(tree: OutlineIndex, id: UUID): MindMapNode {
  const node = tree.byId.get(id);
  if (!node) invalid('節點不存在、已刪除或不屬於同一課程。');
  return node;
}

export function ancestorIds(tree: OutlineIndex, nodeId: UUID): UUID[] {
  const ancestors: UUID[] = [];
  let parentId = requireOutlineNode(tree, nodeId).parentId;
  while (parentId !== null) {
    ancestors.push(parentId);
    parentId = requireOutlineNode(tree, parentId).parentId;
  }
  return ancestors;
}

export function outlinePath(tree: OutlineIndex, nodeId: UUID): string {
  const ids = [...ancestorIds(tree, nodeId).reverse(), nodeId];
  return ids.map((id) => requireOutlineNode(tree, id).title).join(' / ');
}

export function validMoveParent(tree: OutlineIndex, nodeId: UUID, parentId: UUID): boolean {
  return nodeId !== tree.root.id && nodeId !== parentId &&
    tree.byId.has(nodeId) && tree.byId.has(parentId) && !ancestorIds(tree, parentId).includes(nodeId);
}

/** Positions are recalculated only within the two affected sibling groups. */
export function planNodeMove(tree: OutlineIndex, nodeId: UUID, parentId: UUID, beforeNodeId: UUID | null): NodePosition[] {
  const node = requireOutlineNode(tree, nodeId);
  requireOutlineNode(tree, parentId);
  if (node.parentId === null || !validMoveParent(tree, nodeId, parentId)) {
    invalid('不可移動根節點、自身或移入自己的子孫節點。');
  }
  const target = [...(tree.children.get(parentId) ?? [])].filter((sibling) => sibling.id !== nodeId);
  const index = beforeNodeId === null ? target.length : target.findIndex((sibling) => sibling.id === beforeNodeId);
  if (index < 0) invalid('排序目標已變更或不屬於指定父節點。');
  target.splice(index, 0, node);

  const positions: NodePosition[] = [];
  function addChanged(siblings: readonly MindMapNode[], groupId: UUID) {
    siblings.forEach((sibling, order) => {
      if (sibling.order !== order || sibling.parentId !== groupId) positions.push({ id: sibling.id, parentId: groupId, order });
    });
  }
  if (node.parentId !== parentId) {
    addChanged((tree.children.get(node.parentId) ?? []).filter((sibling) => sibling.id !== nodeId), node.parentId);
  }
  addChanged(target, parentId);
  return positions;
}

function normalize(value: string): string {
  return value.normalize('NFKC').toLocaleLowerCase('zh-TW');
}

/** Search shows matches and their ancestors without changing persisted collapse state. */
export function outlineRows(
  tree: OutlineIndex,
  query = '',
  expanded: ReadonlySet<UUID> = new Set(),
  collapsed: ReadonlySet<UUID> = new Set(),
): OutlineRow[] {
  const term = normalize(query.trim());
  const matched = new Set<UUID>();
  const included = new Set<UUID>();
  if (term) {
    for (const node of tree.byId.values()) {
      if ([node.title, node.content, node.sourceDescription].some((text) => text !== undefined && normalize(text).includes(term))) {
        matched.add(node.id);
        included.add(node.id);
        for (const id of ancestorIds(tree, node.id)) included.add(id);
      }
    }
  }
  const result: OutlineRow[] = [];
  const stack = [{ node: tree.root, depth: 0 }];
  while (stack.length > 0) {
    const row = stack.pop();
    if (!row || (term && !included.has(row.node.id))) continue;
    const children = tree.children.get(row.node.id) ?? [];
    result.push({ ...row, hasChildren: children.length > 0, matched: matched.has(row.node.id) });
    if (term || (!collapsed.has(row.node.id) && (expanded.has(row.node.id) || !row.node.collapsed))) {
      for (let index = children.length - 1; index >= 0; index -= 1) {
        const child = children[index];
        if (child) stack.push({ node: child, depth: row.depth + 1 });
      }
    }
  }
  return result;
}
