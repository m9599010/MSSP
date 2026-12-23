import { useRef, useState } from 'react';
import type { Notebook } from '../../application/notebook';
import type { ClassNote, Draft, NoteFields, NoteType, NoteVersion } from '../../domain/entities';
import { copyNoteFields } from '../../domain/note-rules';
import type { ScripturePreferences } from '../../domain/scripture-preferences';
import { errorMessage } from '../../shared/use-load';
import { NotePlacement, type NodeOption } from './NotePlacement';
import { NoteEditor, type EditorInput, noteLabels } from './NoteEditor';

const searchLabels: Record<ClassNote['searchStatus'], string> = {
  NA: '待查原文', Pending: '待查原文', Searching: '查找中', Candidates: '有候選',
  Review: '待核對', Confirmed: '已核對', Unresolved: '無法確認',
};
const versionLabels: Record<NoteVersion['reason'], string> = {
  created: '建立', edited: '修訂', moved: '歸位', restored: '還原',
};

function NoteText({ fields }: { fields: NoteFields }) {
  const text = [fields.sourceHint, fields.fragmentStart, fields.fragmentEnd, fields.rawNote, fields.rawInput, ...fields.keywords]
    .filter((part) => part !== undefined && part.trim() !== '');
  return <p className="preserve">{[...new Set(text)].join('\n') || '空白草稿'}</p>;
}

function resumeInput(draft: Draft): EditorInput {
  return {
    initial: draft, request: {
      id: draft.id, clientMutationId: draft.clientMutationId, courseId: draft.courseId,
      lessonId: draft.lessonId, nodeId: draft.nodeId, editingNoteId: draft.editingNoteId,
      baseNoteRevision: draft.baseNoteRevision, expectedDraftRevision: draft.revision,
      noteType: draft.noteType, fields: draft.fields, entryMode: draft.entryMode,
    },
  };
}

function editInput(note: ClassNote): EditorInput {
  return { request: {
    id: crypto.randomUUID(), clientMutationId: crypto.randomUUID(), courseId: note.courseId,
    lessonId: note.lessonId, nodeId: note.nodeId, editingNoteId: note.id,
    baseNoteRevision: note.revision, expectedDraftRevision: null,
    noteType: note.noteType, fields: copyNoteFields(note),
  } };
}

export function UnclassifiedNotes({ notebook, courseId, lessonId, activeNodeId, notes, drafts, assignedNotes, assignedDrafts, deletedNotes, nodeOptions, preferences, readOnly, disabled, onEditingChange, onChanged }: {
  notebook: Notebook; courseId: string; lessonId: string; activeNodeId: string | null;
  notes: ClassNote[]; drafts: Draft[]; assignedNotes: ClassNote[]; assignedDrafts: Draft[]; deletedNotes: ClassNote[];
  nodeOptions: NodeOption[]; preferences: ScripturePreferences;
  readOnly: boolean; disabled: boolean; onEditingChange: (editing: boolean) => void; onChanged: () => void;
}) {
  const [editor, setEditor] = useState<EditorInput>();
  const [savedMessage, setSavedMessage] = useState('');
  const lastSource = useRef<string | undefined>(undefined);
  const editorLocked = Boolean(editor) || disabled;
  const currentNode = nodeOptions.find((option) => option.id === activeNodeId);
  const nodeName = (id: string | null) => id === null ? '未歸類' : nodeOptions.find((option) => option.id === id)?.path ?? '節點已無法使用';

  function actionSaved(message: string) {
    setSavedMessage(message);
    onChanged();
  }

  function openEditor(next: EditorInput) {
    setSavedMessage('');
    setEditor(next);
    onEditingChange(true);
  }

  function start(type: NoteType, nodeId: string | null) {
    const source = type === 'citation' && preferences.keepSource ? lastSource.current ?? preferences.recent[0] : undefined;
    openEditor({ request: {
      id: crypto.randomUUID(), clientMutationId: crypto.randomUUID(), courseId, lessonId,
      nodeId, editingNoteId: null, baseNoteRevision: null, expectedDraftRevision: null,
      noteType: type, entryMode: 'simple', fields: { rawNote: '', keywords: [], ...(source ? { sourceHint: source } : {}) },
    } });
  }

  function edit(note: ClassNote) {
    const existing = [...drafts, ...assignedDrafts].filter((draft) => draft.editingNoteId === note.id)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    openEditor(existing ? resumeInput(existing) : editInput(note));
  }

  function closeEditor() {
    setEditor(undefined);
    onEditingChange(false);
    onChanged();
  }

  const draftCard = (draft: Draft) => <article key={draft.id} className="panel note-card">
    <div className="badges"><span className="badge">草稿</span><span className="badge">{noteLabels[draft.noteType]}</span></div>
    {draft.nodeId !== null && <p className="muted preserve">節點：{nodeName(draft.nodeId)}</p>}
    {draft.editingNoteId && <p className="muted">筆記修訂草稿</p>}
    {draft.noteType === 'citation' ? <NoteText fields={draft.fields} /> : <p className="preserve">{draft.fields.rawNote || '空白草稿'}</p>}
    {!readOnly && <button disabled={editorLocked} onClick={() => openEditor(resumeInput(draft))}>繼續編輯草稿</button>}
  </article>;

  const noteCard = (note: ClassNote) => <NoteCard key={note.id + ':' + note.revision} notebook={notebook}
    note={note} options={nodeOptions} readOnly={readOnly} disabled={editorLocked} onEdit={() => edit(note)}
    onChanged={actionSaved} onReload={onChanged} />;

  return (
    <div className="classroom-notes">
      <section className="inbox quick-entry-section" aria-labelledby="classroom-entry-title">
        <div className="page-heading"><div>
          <h2 id="classroom-entry-title">課堂速記</h2>
          <p className="muted preserve">目前記錄位置：{currentNode?.path ?? '未歸類'}</p>
        </div></div>
        {!readOnly && <div className="actions quick-entry-actions" aria-label="快速新增筆記">
          {(['citation', 'teaching', 'question', 'reflection', 'general'] as const).map((type) =>
            <button key={type} className={type === 'citation' ? 'primary-button' : undefined}
              disabled={editorLocked} onClick={() => start(type, currentNode?.id ?? null)}>
              ＋ {type === 'teaching' ? '開示' : noteLabels[type]}
            </button>)}
        </div>}
        {savedMessage && <p role="status" className="success">{savedMessage}</p>}
        {editor && <NoteEditor key={editor.request.id} notebook={notebook} editor={editor}
          preferences={preferences} nodeName={nodeName(editor.request.nodeId)}
          onDraftSaved={onChanged} onClose={closeEditor}
          onSaved={(result) => {
            if (result.note.noteType === 'citation' && result.note.sourceHint?.trim()) lastSource.current = result.note.sourceHint;
            closeEditor();
            setSavedMessage('筆記已儲存');
          }} />}
      </section>
      <section aria-labelledby="inbox-title" className="inbox">
        <div className="page-heading">
          <div><h2 id="inbox-title">未歸類筆記</h2><p className="muted">{notes.length} 筆筆記 · {drafts.length} 份草稿</p></div>
          {!readOnly && <button onClick={() => start('citation', null)} disabled={editorLocked}>＋ 新增未歸類筆記</button>}
        </div>
        {drafts.filter((draft) => draft.id !== editor?.request.id).map(draftCard)}
        {notes.map(noteCard)}
        {notes.length === 0 && drafts.length === 0 && !editor && <div className="panel empty">目前沒有未歸類筆記。</div>}
      </section>
      {(assignedNotes.length > 0 || assignedDrafts.length > 0) && <section className="inbox" aria-labelledby="assigned-notes-title">
        <h2 id="assigned-notes-title">已歸類筆記</h2>
        <p className="muted">{assignedNotes.length} 筆筆記 · {assignedDrafts.length} 份草稿</p>
        {assignedDrafts.filter((draft) => draft.id !== editor?.request.id).map(draftCard)}
        {assignedNotes.map(noteCard)}
      </section>}
      {deletedNotes.length > 0 && <details className="inbox note-trash">
        <summary>筆記垃圾桶（{deletedNotes.length}）</summary>
        {deletedNotes.map(noteCard)}
      </details>}
    </div>
  );
}

function NoteCard({ notebook, note, options, readOnly, disabled, onEdit, onChanged, onReload }: {
  notebook: Notebook; note: ClassNote; options: NodeOption[]; readOnly: boolean; disabled: boolean;
  onEdit: () => void; onChanged: (message: string) => void; onReload: () => void;
}) {
  const [versions, setVersions] = useState<NoteVersion[]>();
  const [showHistory, setShowHistory] = useState(false);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const deleted = note.deletedAt !== null;
  const locked = disabled || busy;

  async function toggleHistory() {
    if (showHistory) {
      setShowHistory(false);
      return;
    }
    setHistoryBusy(true);
    setError('');
    try {
      setVersions(await notebook.listVersions(note.id));
      setShowHistory(true);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally { setHistoryBusy(false); }
  }

  async function changeDeleted(remove: boolean) {
    if (locked || pending.current) return;
    if (remove && !window.confirm('確定將此筆記移至垃圾桶？原始筆記與所有修訂版本均會保留。')) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await notebook.setNoteDeleted({ id: note.id, expectedRevision: note.revision, deleted: remove });
      onChanged(remove ? '筆記已移至垃圾桶' : '筆記已還原');
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <article className="panel note-card">
    {note.nodeId !== null && <p className="muted preserve">節點：{options.find((option) => option.id === note.nodeId)?.path ?? '節點已無法使用'}</p>}
    <div className="badges"><span className="badge">{noteLabels[note.noteType]}</span>
      {note.noteType === 'citation' && <span className="badge">{searchLabels[note.searchStatus]}</span>}
      {deleted && <span className="badge">垃圾桶</span>}
    </div>
    {note.noteType === 'citation' ? <NoteText fields={note} /> : <p className="preserve">{note.rawNote}</p>}
    <div className="actions">
      <button type="button" disabled={historyBusy} aria-expanded={showHistory} onClick={() => void toggleHistory()}>{showHistory ? '收起版本' : '查看版本'}</button>
      {!readOnly && !deleted && <>
        <button type="button" disabled={locked} onClick={onEdit}>編輯筆記</button>
        <button type="button" className="danger-button" disabled={locked} onClick={() => void changeDeleted(true)}>移除筆記</button>
      </>}
      {!readOnly && deleted && <button type="button" disabled={locked} onClick={() => void changeDeleted(false)}>還原筆記</button>}
    </div>
    {error && <p role="alert" className="error">{error} <button type="button" onClick={onReload}>重新讀取</button></p>}
    {showHistory && <section className="note-history" aria-label="筆記版本">
      <h4>筆記版本（{versions?.length ?? 0}）</h4>
      <ol>{versions?.map((version) => <li key={version.id}>
        <div className="badges">
          <span className="badge">版本 {version.revision} · {versionLabels[version.reason]}</span>
          {version.id === note.originalVersionId && <span className="badge">初始原始紀錄</span>}
        </div>
        <p className="muted">類別：{noteLabels[version.snapshot.noteType]} · 內容版本 {version.snapshot.contentRevision}</p>
        <NoteText fields={version.snapshot} />
      </li>)}</ol>
    </section>}
    {!readOnly && !deleted && options.length > 0 && <NotePlacement notebook={notebook} note={note}
      options={options} disabled={locked} onChanged={() => onChanged('筆記歸位已儲存')} onReload={onReload} />}
  </article>;
}
