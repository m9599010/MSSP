import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { Notebook } from '../../application/notebook';
import type { ClassNote, Course, Lesson, MindMapNode } from '../../domain/entities';
import { ancestorIds, buildOutline, outlinePath, outlineRows, validMoveParent } from '../../domain/outline';
import { errorMessage } from '../../shared/use-load';
import { focusedOutlineRows } from '../../domain/mind-map-layout';
import { MindMap } from './MindMap';

type Form =
  | { kind: 'create'; parentId: string; title: string }
  | { kind: 'rename'; id: string; expectedRevision: number; title: string }
  | { kind: 'move'; id: string; expectedRevision: number; parentId: string; beforeNodeId: string | null };

export function Outline({ notebook, course, nodes, lesson, notes = [], readOnly, disabled = false, onChanged, onSelectLessonNode }: {
  notebook: Notebook; course: Course; nodes: MindMapNode[]; lesson?: Lesson; notes?: ClassNote[];
  readOnly: boolean; disabled?: boolean; onChanged: () => void;
  onSelectLessonNode?: (nodeId: string | null) => Promise<void>;
}) {
  const model = useMemo(() => {
    try { return { tree: buildOutline(nodes, course.rootNodeId, course.id), error: '' }; }
    catch (failure) { return { tree: undefined, error: errorMessage(failure) }; }
  }, [nodes, course.rootNodeId, course.id]);
  const [localSelection, setLocalSelection] = useState<string | null>(lesson?.activeNodeId ?? course.rootNodeId);
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [form, setForm] = useState<Form>();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState<string>();
  const [structureUnlocked, setStructureUnlocked] = useState(!lesson);
  const [viewMode, setViewMode] = useState<'outline' | 'map'>('outline');
  const [focusId, setFocusId] = useState<string | null>(null);
  const [locateToken, setLocateToken] = useState(0);
  const lastOutlineLocation = useRef(0);
  const pending = useRef(false);
  const { tree } = model;
  const selectedId = lesson && !readOnly ? lesson.activeNodeId : localSelection;
  useEffect(() => {
    if (viewMode !== 'outline' || locateToken === lastOutlineLocation.current || selectedId === null) return;
    const target = document.getElementById('outline-node-' + selectedId);
    if (target) {
      target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      lastOutlineLocation.current = locateToken;
    }
  }, [viewMode, locateToken, selectedId, nodes]);
  if (!tree) return <section className="outline-panel panel"><h2>科判大綱</h2><p role="alert" className="error">{model.error}</p><button onClick={onChanged}>重新讀取</button></section>;

  const activeTree = tree;
  const selected = selectedId ? tree.byId.get(selectedId) : undefined;
  const allRows = outlineRows(tree, '', new Set(tree.byId.keys()));
  const effectiveFocus = focusId !== null && tree.byId.has(focusId) ? focusId : null;
  const rows = focusedOutlineRows(tree, query, expanded, collapsed, effectiveFocus);
  const selectedIndex = rows.findIndex((row) => row.node.id === selectedId);
  const locked = busy || disabled;
  const editable = !readOnly && !locked;
  const structureEditable = editable && structureUnlocked;
  const noteCounts = new Map<string, number>();
  for (const note of notes) if (note.nodeId) noteCounts.set(note.nodeId, (noteCounts.get(note.nodeId) ?? 0) + 1);

  async function perform(message: string, action: () => Promise<unknown>, refresh = true): Promise<boolean> {
    if (pending.current || disabled) return false;
    pending.current = true;
    setBusy(true);
    setFeedback('');
    setError('');
    try {
      await action();
      setFeedback(message);
      if (refresh) onChanged();
      return true;
    } catch (failure) {
      setError(errorMessage(failure));
      return false;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function reveal(id: string) {
    const ancestors = ancestorIds(activeTree, id);
    setExpanded((old) => new Set([...old, ...ancestors]));
    setCollapsed((old) => new Set([...old].filter((value) => !ancestors.includes(value))));
    setQuery('');
  }

  function locate(id: string) {
    if (effectiveFocus && id !== effectiveFocus && !ancestorIds(activeTree, id).includes(effectiveFocus)) {
      setFocusId(id === activeTree.root.id ? null : id);
    }
    reveal(id);
    setLocateToken((value) => value + 1);
  }

  async function select(id: string | null, center = true) {
    if (locked || form) return;
    if (lesson && !readOnly) {
      if (!(await perform('已選取節點', () => onSelectLessonNode ? onSelectLessonNode(id) : notebook.selectLessonNode({
        id: lesson.id, expectedRevision: lesson.revision, nodeId: id,
      }), !onSelectLessonNode))) return;
    }
    setLocalSelection(id);
    if (id !== null) {
      const outsideFocus = effectiveFocus && id !== effectiveFocus && !ancestorIds(activeTree, id).includes(effectiveFocus);
      if (center || query.trim() || outsideFocus) locate(id);
      else reveal(id);
    } else {
      setQuery('');
      setFocusId(null);
      setLocateToken((value) => value + 1);
    }
  }

  function switchView(next: 'outline' | 'map') {
    if (next === viewMode || busy || form) return;
    if (selected && !query.trim()) locate(selected.id);
    else setLocateToken((value) => value + 1);
    setViewMode(next);
  }

  function isCollapsed(node: MindMapNode) {
    return collapsed.has(node.id) || (!expanded.has(node.id) && node.collapsed);
  }

  function toggle(node: MindMapNode) {
    const closed = isCollapsed(node);
    if (readOnly) {
      setExpanded((old) => { const next = new Set(old); if (closed) next.add(node.id); else next.delete(node.id); return next; });
      setCollapsed((old) => { const next = new Set(old); if (closed) next.delete(node.id); else next.add(node.id); return next; });
      return;
    }
    void perform(closed ? '已展開節點' : '已收合節點', async () => {
      await notebook.setNodeCollapsed({ id: node.id, expectedRevision: node.revision, collapsed: !closed });
      setExpanded((old) => { const next = new Set(old); next.delete(node.id); return next; });
      setCollapsed((old) => { const next = new Set(old); next.delete(node.id); return next; });
    });
  }

  function move(node: MindMapNode, parentId: string, beforeNodeId: string | null) {
    return perform('節點位置已儲存', () => notebook.moveNode({
      id: node.id, expectedRevision: node.revision, parentId, beforeNodeId,
    }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!form || !structureEditable) return;
    if (form.kind === 'create') {
      const ok = await perform('節點已新增', async () => {
        await notebook.createNode({ courseId: course.id, parentId: form.parentId, title: form.title });
        const ancestors = [...ancestorIds(activeTree, form.parentId), form.parentId];
        setExpanded((old) => new Set([...old, ...ancestors]));
        setQuery('');
      });
      if (ok) setForm(undefined);
    } else if (form.kind === 'rename') {
      if (await perform('節點已改名', () => notebook.renameNode(form))) setForm(undefined);
    } else {
      if (await perform('節點位置已儲存', () => notebook.moveNode(form))) {
        setForm(undefined);
        setExpanded((old) => new Set([...old, form.parentId, ...ancestorIds(activeTree, form.parentId)]));
        setQuery('');
      }
    }
  }

  const siblings = selected?.parentId ? tree.children.get(selected.parentId) ?? [] : [];
  const position = siblings.findIndex((node) => node.id === selectedId);
  const moving = form?.kind === 'move' ? form : undefined;
  const parents = moving ? allRows.filter(({ node }) => validMoveParent(tree, moving.id, node.id)) : [];
  const targetSiblings = moving ? (tree.children.get(moving.parentId) ?? []).filter((node) => node.id !== moving.id) : [];
  const bookmarks = allRows.filter(({ node }) => node.bookmarked);

  return (
    <section className="panel outline-panel" aria-label={viewMode === 'outline' ? '科判大綱' : '科判心智圖'}>
      <div className="page-heading">
        <div><h2>{viewMode === 'outline' ? '科判大綱' : '科判心智圖'}</h2><p className="muted">{course.sourceKind === 'demo' ? '示範資料' : '使用者建立的科判'} · {nodes.length - 1} 個子節點</p></div>
        {!readOnly && <div className="actions">
          {lesson && <button type="button" aria-pressed={structureUnlocked} disabled={locked || Boolean(form)}
            onClick={() => setStructureUnlocked((value) => !value)}>{structureUnlocked ? '完成科判編輯' : '編輯科判'}</button>}
          {structureUnlocked && <button className="primary-button" disabled={!structureEditable || Boolean(form)} onClick={() => setForm({ kind: 'create', parentId: selected?.id ?? tree.root.id, title: '' })}>＋ 新增節點</button>}
        </div>}
      </div>
      <div className="filters outline-view-tabs" role="group" aria-label="科判檢視">
        <button type="button" aria-pressed={viewMode === 'outline'} disabled={busy || Boolean(form)} onClick={() => switchView('outline')}>大綱</button>
        <button type="button" aria-pressed={viewMode === 'map'} disabled={busy || Boolean(form)} onClick={() => switchView('map')}>心智圖</button>
        <button type="button" aria-pressed={effectiveFocus !== null}
          disabled={busy || Boolean(form) || (!effectiveFocus && (!selected || selected.id === tree.root.id))}
          onClick={() => {
            setFocusId(effectiveFocus ? null : selected?.id ?? null);
            if (selected) reveal(selected.id);
            setLocateToken((value) => value + 1);
          }}>專注模式</button>
      </div>
      {effectiveFocus && <div className="focus-info">
        <p className="preserve"><strong>專注分支：</strong>{outlinePath(tree, effectiveFocus)}</p>
        {query.trim() && <p className="muted">搜尋期間顯示全課程符合結果。</p>}
        {selected && selected.id !== effectiveFocus && selected.id !== tree.root.id && <button type="button" disabled={busy || Boolean(form)} onClick={() => {
          setFocusId(selected.id);
          reveal(selected.id);
          setLocateToken((value) => value + 1);
        }}>專注目前分支</button>}
      </div>}
      <label className="outline-search">搜尋科判<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="節點名稱、文字或來源" /></label>
      {query.trim() && <p role="status" className="muted">搜尋結果 {rows.filter((row) => row.matched).length} 個節點（含其上層路徑）</p>}
      {bookmarks.length > 0 && <div className="actions outline-bookmarks" aria-label="節點書籤"><span className="muted">書籤</span>{bookmarks.map(({ node }) => <button key={node.id} disabled={locked || Boolean(form)} onClick={() => void select(node.id)}>{node.title}</button>)}</div>}
      <div className="outline-current">
        <p className="preserve"><strong>選取：</strong>{selected ? outlinePath(tree, selected.id) : '未歸類'}</p>
        <div className="actions">
          {lesson && <button onClick={() => void select(null)} disabled={locked || Boolean(form) || selectedId === null}>選取未歸類</button>}
          {selected && <button onClick={() => locate(selected.id)} disabled={busy || Boolean(form)}>定位目前節點</button>}
          <button disabled={locked || Boolean(form) || selectedIndex <= 0} onClick={() => { const row = rows[selectedIndex - 1]; if (row) void select(row.node.id); }}>上一節點</button>
          <button disabled={locked || Boolean(form) || selectedIndex < 0 || selectedIndex >= rows.length - 1} onClick={() => { const row = rows[selectedIndex + 1]; if (row) void select(row.node.id); }}>下一節點</button>
          {!readOnly && selected && <>
            <button disabled={!editable || Boolean(form)} onClick={() => void perform(selected.bookmarked ? '已取消書籤' : '已加入書籤', () => notebook.setNodeBookmarked({ id: selected.id, expectedRevision: selected.revision, bookmarked: !selected.bookmarked }))}>{selected.bookmarked ? '取消書籤' : '加入書籤'}</button>
            {structureUnlocked && selected.nodeType !== 'root' && <>
              <button disabled={!structureEditable || Boolean(form)} onClick={() => setForm({ kind: 'rename', id: selected.id, expectedRevision: selected.revision, title: selected.title })}>改名</button>
              <button disabled={!structureEditable || Boolean(form)} onClick={() => setForm({ kind: 'move', id: selected.id, expectedRevision: selected.revision, parentId: selected.parentId ?? tree.root.id, beforeNodeId: null })}>移動節點</button>
              <button disabled={!structureEditable || Boolean(form) || position <= 0} onClick={() => { const previous = siblings[position - 1]; if (previous && selected.parentId) void move(selected, selected.parentId, previous.id); }}>上移</button>
              <button disabled={!structureEditable || Boolean(form) || position < 0 || position >= siblings.length - 1} onClick={() => { if (selected.parentId) void move(selected, selected.parentId, siblings[position + 2]?.id ?? null); }}>下移</button>
            </>}
          </>}
        </div>
      </div>
      {feedback && <p role="status" className="success">{feedback}</p>}
      {error && <p role="alert" className="error">{error} <button type="button" onClick={onChanged}>重新讀取</button></p>}
      {form && <form className="edit-form outline-form" onSubmit={(event) => void submit(event)} aria-label={form.kind === 'create' ? '新增節點' : form.kind === 'rename' ? '改名節點' : '移動節點'}>
        {form.kind === 'create' && <label>父節點<select value={form.parentId} disabled={locked} onChange={(event) => setForm({ ...form, parentId: event.target.value })}>
          {allRows.map(({ node }) => <option key={node.id} value={node.id}>{outlinePath(tree, node.id)}</option>)}
        </select></label>}
        {form.kind !== 'move' && <label>節點名稱<input value={form.title} required maxLength={200} disabled={locked} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label>}
        {moving && <>
          <label>移至父節點<select value={moving.parentId} disabled={locked} onChange={(event) => setForm({ ...moving, parentId: event.target.value, beforeNodeId: null })}>
            {parents.map(({ node }) => <option key={node.id} value={node.id}>{outlinePath(tree, node.id)}</option>)}
          </select></label>
          <label>插入位置<select disabled={locked} value={moving.beforeNodeId ?? ''} onChange={(event) => setForm({ ...moving, beforeNodeId: event.target.value || null })}>
            <option value="">置於最後</option>
            {targetSiblings.map((node) => <option key={node.id} value={node.id}>{node.title} 之前</option>)}
          </select></label>
        </>}
        <div className="actions"><button className="primary-button" type="submit" disabled={!structureEditable}>儲存節點</button><button type="button" disabled={busy} onClick={() => setForm(undefined)}>取消</button></div>
      </form>}
      {viewMode === 'map' ? <MindMap tree={tree} rows={rows} selectedId={selectedId} noteCounts={noteCounts}
        showCounts={lesson !== undefined} query={query} locateToken={locateToken} disabled={locked || Boolean(form)}
        isCollapsed={isCollapsed} onSelect={(id) => void select(id, false)} onCollapse={toggle} /> :
      rows.length === 0 ? <p className="muted">找不到符合的節點。</p> : <ul className="outline-list" aria-label="科判節點">
        {rows.map(({ node, depth, hasChildren, matched }) => {
          const closed = isCollapsed(node);
          const targetParent = node.parentId ?? node.id;
          const dropAllowed = Boolean(dragging && dragging !== node.id && validMoveParent(tree, dragging, targetParent));
          return <li className={'outline-row' + (node.id === selectedId ? ' selected' : '') + (matched ? ' matched' : '') + (dropAllowed ? ' drop-target' : '')}
            key={node.id} id={'outline-node-' + node.id} aria-label={outlinePath(tree, node.id)} style={{ paddingInlineStart: Math.min(depth, 8) * 12 }}
            onDragOver={(event) => { if (structureEditable && dropAllowed) { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; } }}
            onDrop={(event) => {
              if (!structureEditable || !dropAllowed || !dragging) return;
              event.preventDefault();
              const source = tree.byId.get(dragging);
              setDragging(undefined);
              if (source) void move(source, targetParent, node.parentId === null ? null : node.id);
            }}>
            {hasChildren && !query.trim() ? <button type="button" className="outline-toggle" aria-label={(closed ? '展開 ' : '收合 ') + node.title} aria-expanded={!closed} disabled={locked || Boolean(form)} onClick={() => toggle(node)}>{closed ? '＋' : '−'}</button> : <span className="outline-spacer" aria-hidden="true">·</span>}
            <button type="button" className="outline-label" aria-label={'選取節點 ' + outlinePath(tree, node.id)} aria-pressed={node.id === selectedId} disabled={locked || Boolean(form)} onClick={() => void select(node.id)}>
              <span>{node.title}</span>{node.bookmarked && <span className="badge">書籤</span>}
              {noteCounts.has(node.id) && <span className="badge">{noteCounts.get(node.id)} 筆筆記</span>}
            </button>
            {!readOnly && structureUnlocked && node.nodeType !== 'root' && <button type="button" draggable={structureEditable && !form} className="drag-handle" aria-label={'拖曳 ' + node.title}
              disabled={!structureEditable || Boolean(form)} onDragStart={(event) => { event.dataTransfer.setData('text/plain', node.id); event.dataTransfer.effectAllowed = 'move'; setDragging(node.id); }}
              onDragEnd={() => setDragging(undefined)} onClick={() => void select(node.id)}>↕</button>}
          </li>;
        })}
      </ul>}
    </section>
  );
}
