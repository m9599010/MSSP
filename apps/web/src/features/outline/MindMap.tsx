import { useEffect, useMemo, useRef } from 'react';
import {
  Background, Handle, Position, ReactFlow, ReactFlowProvider,
  useReactFlow, useViewportStore, useViewport, type Edge, type Node, type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import type { MindMapNode } from '../../domain/entities';
import type { OutlineIndex, OutlineRow } from '../../domain/outline';
import { outlinePath } from '../../domain/outline';
import { layoutMindMap, MAP_NODE_HEIGHT, MAP_NODE_WIDTH } from '../../domain/mind-map-layout';

const MIN_ZOOM = 0.3;
const MAX_ZOOM = 2;
const kindLabels: Record<MindMapNode['nodeType'], string> = {
  root: '課程', outline: '科判', scripture: '經文', handout: '講義', topic: '義理',
};

type MapNodeData = {
  item: MindMapNode;
  path: string;
  active: boolean;
  noteCount?: number;
  hasChildren: boolean;
  visiblyCollapsed: boolean;
  matched: boolean;
  disabled: boolean;
  onSelect: (id: string) => void;
  onCollapse: (node: MindMapNode) => void;
};
type MapNode = Node<MapNodeData, 'mindMap'>;

function MapCard({ data }: NodeProps<MapNode>) {
  const { item, active, path, visiblyCollapsed } = data;
  return (
    <div className={'mindmap-node mindmap-node--' + item.nodeType + (active ? ' mindmap-active' : '') + (data.matched ? ' mindmap-matched' : '')}>
      <Handle className="mindmap-handle" type="target" position={Position.Left} isConnectable={false} />
      <div className="mindmap-node-main">
        <button type="button" className="mindmap-node-label nodrag nopan" aria-pressed={active}
          aria-label={'選取心智圖節點 ' + path} title={path} disabled={data.disabled}
          onClick={(event) => { event.stopPropagation(); data.onSelect(item.id); }}>
          <span className="mindmap-node-type">{kindLabels[item.nodeType]}</span>
          <span className="mindmap-node-title">{item.title}</span>
          <span className="mindmap-node-meta">{data.noteCount !== undefined ? data.noteCount + ' 筆筆記' : ''}{item.bookmarked ? ' · 書籤' : ''}</span>
        </button>
        {data.hasChildren && <button type="button" className="mindmap-node-toggle nodrag nopan"
          aria-label={(visiblyCollapsed ? '展開心智圖節點 ' : '收合心智圖節點 ') + item.title}
          aria-expanded={!visiblyCollapsed} disabled={data.disabled} onClick={(event) => {
            event.stopPropagation();
            data.onCollapse(item);
          }}>{visiblyCollapsed ? '＋' : '−'}</button>}
      </div>
      <Handle className="mindmap-handle" type="source" position={Position.Right} isConnectable={false} />
    </div>
  );
}

const nodeTypes = { mindMap: MapCard };

interface MindMapProps {
  tree: OutlineIndex;
  rows: OutlineRow[];
  selectedId: string | null;
  noteCounts: ReadonlyMap<string, number>;
  showCounts: boolean;
  query: string;
  locateToken: number;
  disabled: boolean;
  isCollapsed: (node: MindMapNode) => boolean;
  onSelect: (id: string) => void;
  onCollapse: (node: MindMapNode) => void;
}

function MapCanvas({ tree, rows, selectedId, noteCounts, showCounts, query, locateToken, disabled, isCollapsed, onSelect, onCollapse }: MindMapProps) {
  const { positions, connections } = useMemo(() => layoutMindMap(rows), [rows]);
  const flow = useReactFlow<MapNode, Edge>();
  const canvasMeasured = useViewportStore((state) => state.width > 0 && state.height > 0);
  const lastLocation = useRef<string | undefined>(undefined);
  const nodes = useMemo<MapNode[]>(() => positions.map((position, index) => {
    const row = rows[index]!;
    return {
      id: position.id, type: 'mindMap', position: { x: position.x, y: position.y },
      width: MAP_NODE_WIDTH, height: MAP_NODE_HEIGHT, draggable: false, selectable: false, connectable: false, deletable: false,
      data: {
        item: row.node, path: outlinePath(tree, row.node.id), active: row.node.id === selectedId,
        noteCount: showCounts ? noteCounts.get(row.node.id) ?? 0 : undefined, matched: row.matched,
        hasChildren: row.hasChildren && !query.trim(), visiblyCollapsed: isCollapsed(row.node), disabled,
        onSelect, onCollapse,
      },
    };
  }), [positions, rows, tree, selectedId, showCounts, noteCounts, query, isCollapsed, disabled, onSelect, onCollapse]);
  const edges = useMemo<Edge[]>(() => connections.map((edge) => ({
    ...edge, type: 'smoothstep', selectable: false, deletable: false, style: { stroke: '#7f9b88', strokeWidth: 1.7 },
  })), [connections]);
  // Explicit locate requests and actual layout changes re-center; ordinary selection and gesture updates do not.
  const locationKey = locateToken + ':' + positions.map(({ id, x, y }) => id + ':' + x + ':' + y).join(',');
  useEffect(() => {
    if (!canvasMeasured || !flow.viewportInitialized || positions.length === 0 || locationKey === lastLocation.current) return;
    const first = lastLocation.current === undefined;
    lastLocation.current = locationKey;
    const targetId = query.trim() ? rows.find((row) => row.matched)?.node.id : selectedId;
    const target = positions.find((node) => node.id === targetId) ?? positions[0];
    if (first && !query.trim() && (selectedId === null || selectedId === tree.root.id) && positions.length <= 8) {
      // Card dimensions are fixed, so centering doesn't depend on the browser's node measurement timing.
      void flow.fitView({ padding: 0.15, minZoom: MIN_ZOOM, maxZoom: 1, duration: 0 });
      return;
    }
    if (target) void flow.setCenter(target.x + MAP_NODE_WIDTH / 2, target.y + MAP_NODE_HEIGHT / 2, {
      zoom: Math.max(0.65, Math.min(flow.getZoom(), 1.2)), duration: 0,
    });
  }, [canvasMeasured, flow, locationKey, positions, query, rows, selectedId, tree.root.id]);

  return <div className="mindmap">
    <MapToolbar />
    <p className="muted">空白處拖曳可平移，雙指捏合可縮放。點選節點即可定位課堂筆記。</p>
    <div className="mindmap-canvas" role="region" aria-label="心智圖畫布">
      <ReactFlow<MapNode, Edge> nodes={nodes} edges={edges} nodeTypes={nodeTypes}
        onNodeClick={(_, node) => { if (!disabled) onSelect(node.id); }}
        nodesDraggable={false} nodesConnectable={false} elementsSelectable={false} nodesFocusable={false}
        edgesFocusable={false} edgesReconnectable={false} deleteKeyCode={null}
        panOnDrag zoomOnPinch panOnScroll zoomOnScroll={false} zoomOnDoubleClick={false}
        minZoom={MIN_ZOOM} maxZoom={MAX_ZOOM} preventScrolling
        proOptions={{ hideAttribution: true }}>
        <Background color="#d7dfd7" gap={24} size={1} />
      </ReactFlow>
    </div>
  </div>;
}

function MapToolbar() {
  const flow = useReactFlow<MapNode, Edge>();
  const { zoom } = useViewport();
  return <div className="mindmap-toolbar" role="group" aria-label="心智圖縮放控制">
    <button type="button" aria-label="縮小心智圖" disabled={zoom <= MIN_ZOOM + 0.001} onClick={() => void flow.zoomOut({ duration: 0 })}>−</button>
    <output aria-label="心智圖縮放比例">{Math.round(zoom * 100)}%</output>
    <button type="button" aria-label="放大心智圖" disabled={zoom >= MAX_ZOOM - 0.001} onClick={() => void flow.zoomIn({ duration: 0 })}>＋</button>
    <button type="button" onClick={() => void flow.fitView({ padding: 0.15, minZoom: MIN_ZOOM, maxZoom: 1, duration: 0 })}>置中全圖</button>
  </div>;
}

export function MindMap(props: MindMapProps) {
  if (props.rows.length === 0) return <p className="panel empty">找不到符合的心智圖節點。</p>;
  return <ReactFlowProvider initialMinZoom={MIN_ZOOM} initialMaxZoom={MAX_ZOOM}><MapCanvas {...props} /></ReactFlowProvider>;
}
