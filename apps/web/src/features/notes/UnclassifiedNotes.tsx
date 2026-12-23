import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Notebook } from '../../application/notebook';
import type { WriteDraftInput } from '../../application/local-repository';
import { DraftSession } from '../../application/draft-session';
import type { ClassNote, Draft, NoteFields, NoteType } from '../../domain/entities';
import { errorMessage } from '../../shared/use-load';
import { NotePlacement, type NodeOption } from './NotePlacement';

const labels: Record<NoteType, string> = {
  citation: '引文', teaching: '開示速記', question: '疑問', reflection: '心得', general: '一般筆記',
};
const searchLabels: Record<ClassNote['searchStatus'], string> = {
  NA: '待查原文', Pending: '待查原文', Searching: '查找中', Candidates: '有候選',
  Review: '待核對', Confirmed: '已核對', Unresolved: '無法確認',
};

function NoteText({ fields }: { fields: NoteFields }) {
  const text = [fields.sourceHint, fields.fragmentStart, fields.fragmentEnd, fields.rawNote, fields.rawInput, ...fields.keywords]
    .filter((part) => part !== undefined && part.trim() !== '');
  return <p className="preserve">{[...new Set(text)].join('\n') || '空白草稿'}</p>;
}

interface EditorInput {
  request: WriteDraftInput;
  initial?: Draft;
}

function resumeInput(draft: Draft): EditorInput {
  return {
    initial: draft, request: {
      id: draft.id, clientMutationId: draft.clientMutationId, courseId: draft.courseId,
      lessonId: draft.lessonId, nodeId: draft.nodeId, editingNoteId: draft.editingNoteId,
      baseNoteRevision: draft.baseNoteRevision, expectedDraftRevision: draft.revision,
      noteType: draft.noteType, fields: draft.fields,
    },
  };
}

export function UnclassifiedNotes({ notebook, courseId, lessonId, notes, drafts, assignedNotes, nodeOptions, readOnly, disabled, onEditingChange, onChanged }: {
  notebook: Notebook; courseId: string; lessonId: string; notes: ClassNote[]; drafts: Draft[];
  assignedNotes: ClassNote[]; nodeOptions: NodeOption[];
  readOnly: boolean; disabled: boolean; onEditingChange: (editing: boolean) => void; onChanged: () => void;
}) {
  const [editor, setEditor] = useState<EditorInput>();
  const [savedMessage, setSavedMessage] = useState('');

  function placementSaved() {
    setSavedMessage('筆記歸位已儲存');
    onChanged();
  }

  function start() {
    setSavedMessage('');
    setEditor({ request: {
      id: crypto.randomUUID(), clientMutationId: crypto.randomUUID(), courseId, lessonId,
      nodeId: null, editingNoteId: null, baseNoteRevision: null, expectedDraftRevision: null,
      noteType: 'citation', fields: { rawNote: '', keywords: [] },
    } });
    onEditingChange(true);
  }

  return (
    <>
    <section aria-labelledby="inbox-title" className="inbox">
      <div className="page-heading">
        <div><h2 id="inbox-title">未歸類筆記</h2><p className="muted">{notes.length} 筆筆記 · {drafts.length} 份草稿</p></div>
        {!readOnly && <button className="primary-button" onClick={start} disabled={Boolean(editor) || disabled}>＋ 新增未歸類筆記</button>}
      </div>
      {savedMessage && <p role="status" className="success">{savedMessage}</p>}
      {editor && <DraftEditor key={editor.request.id} notebook={notebook} editor={editor}
        onDraftSaved={onChanged} onClose={() => {setEditor(undefined); onEditingChange(false); onChanged();}}
        onSaved={() => {setEditor(undefined); onEditingChange(false); setSavedMessage('筆記已儲存'); onChanged();}} />}
      {drafts.filter((draft) => draft.id !== editor?.request.id).map((draft) => (
        <article key={draft.id} className="panel note-card">
          <div className="badges"><span className="badge">草稿</span><span className="badge">{labels[draft.noteType]}</span></div>
          <NoteText fields={draft.fields} />
          {!readOnly && <button disabled={Boolean(editor) || disabled} onClick={() => {setSavedMessage(''); setEditor(resumeInput(draft)); onEditingChange(true);}}>繼續編輯草稿</button>}
        </article>
      ))}
      {notes.map((note) => (
        <article key={note.id} className="panel note-card">
          <div className="badges"><span className="badge">{labels[note.noteType]}</span>
            {note.noteType === 'citation' && <span className="badge">{searchLabels[note.searchStatus]}</span>}
          </div>
          <NoteText fields={note} />
          {!readOnly && nodeOptions.length > 0 && <NotePlacement notebook={notebook} note={note}
            options={nodeOptions} disabled={Boolean(editor) || disabled} onChanged={placementSaved} onReload={onChanged} />}
        </article>
      ))}
      {notes.length === 0 && drafts.length === 0 && !editor && <div className="panel empty">目前沒有未歸類筆記。</div>}
    </section>
    {assignedNotes.length > 0 && <section className="inbox" aria-labelledby="assigned-notes-title">
      <h2 id="assigned-notes-title">已歸類筆記</h2>
      {assignedNotes.map((note) => <article key={note.id} className="panel note-card">
        <p className="muted preserve">節點：{nodeOptions.find((option) => option.id === note.nodeId)?.path ?? '節點已無法使用'}</p>
        <div className="badges"><span className="badge">{labels[note.noteType]}</span>
          {note.noteType === 'citation' && <span className="badge">{searchLabels[note.searchStatus]}</span>}
        </div>
        <NoteText fields={note} />
        {!readOnly && nodeOptions.length > 0 && <NotePlacement notebook={notebook} note={note}
          options={nodeOptions} disabled={Boolean(editor) || disabled} onChanged={placementSaved} onReload={onChanged} />}
      </article>)}
    </section>}
    </>
  );
}

function DraftEditor({ notebook, editor, onDraftSaved, onClose, onSaved }: {
  notebook: Notebook; editor: EditorInput; onDraftSaved: () => void; onClose: () => void; onSaved: () => void;
}) {
  const [type, setType] = useState(editor.request.noteType);
  const [text, setText] = useState(editor.request.fields.rawNote);
  const [session] = useState(() => new DraftSession(notebook, editor.request, editor.initial));
  const [status, setStatus] = useState(editor.initial ? '草稿已儲存' : '尚未儲存');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pending = useRef(false);
  const navigate = useNavigate();

  function clearTimer() {
    clearTimeout(timer.current);
    timer.current = undefined;
  }

  async function persist() {
    setStatus('儲存中…');
    setError('');
    try {
      await session.flush();
      setStatus(session.dirty ? '草稿中' : '草稿已儲存');
      onDraftSaved();
    } catch (failure) {
      setStatus('尚未儲存');
      setError(errorMessage(failure));
    }
  }

  function change(nextType: NoteType, nextText: string) {
    setType(nextType);
    setText(nextText);
    session.update(nextType, { ...editor.request.fields, rawNote: nextText });
    setStatus('草稿中');
    clearTimer();
    timer.current = setTimeout(() => void persist(), 300);
  }

  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (session.dirty || pending.current) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    const visibility = () => {
      if (document.visibilityState === 'hidden' && session.dirty && !pending.current) {
        clearTimeout(timer.current);
        void session.flush().then(() => {
          setStatus(session.dirty ? '草稿中' : '草稿已儲存');
          setError('');
          onDraftSaved();
        }, (failure: unknown) => {
          setStatus('尚未儲存');
          setError(errorMessage(failure));
        });
      }
    };
    const guardLink = (event: MouseEvent) => {
      if (!(session.dirty || pending.current) || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!(link instanceof HTMLAnchorElement) || link.origin !== location.origin || !link.hash.startsWith('#/')) return;
      event.preventDefault();
      event.stopPropagation();
      if (pending.current) return;
      clearTimeout(timer.current);
      pending.current = true;
      setBusy(true);
      setStatus('儲存中…');
      void session.flush().then(() => {
        pending.current = false;
        navigate(link.hash.slice(1));
      }, (failure: unknown) => {
        pending.current = false;
        setBusy(false);
        setStatus('尚未儲存');
        setError(errorMessage(failure));
      });
    };
    window.addEventListener('beforeunload', beforeUnload);
    document.addEventListener('visibilitychange', visibility);
    document.addEventListener('click', guardLink, true);
    return () => {
      clearTimeout(timer.current);
      window.removeEventListener('beforeunload', beforeUnload);
      document.removeEventListener('visibilitychange', visibility);
      document.removeEventListener('click', guardLink, true);
      if (session.dirty && !pending.current) void session.flush().catch(() => undefined);
    };
  }, [session, navigate, onDraftSaved]);

  async function submit(saveNote: boolean) {
    if (pending.current) return;
    pending.current = true;
    clearTimer();
    setBusy(true);
    setStatus('儲存中…');
    setError('');
    try {
      if (saveNote) {
        await session.save();
        onSaved();
      } else {
        await session.flush();
        onClose();
      }
    } catch (failure) {
      setStatus('尚未儲存');
      setError(errorMessage(failure));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <form className="panel edit-form" onSubmit={(event) => { event.preventDefault(); void submit(true); }} aria-label="未歸類速記">
      <h3>未歸類速記</h3>
      <label>筆記類別<select value={type} onChange={(event) => change(event.target.value as NoteType, text)} disabled={busy}>
        {Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <label>筆記文字<textarea rows={4} value={text} maxLength={20_000} onChange={(event) => change(type, event.target.value)} disabled={busy} /></label>
      <p role="status" className={status === '草稿已儲存' ? 'success' : 'muted'}>{status}</p>
      {error && <p role="alert" className="error">{error} 請保留上方輸入文字，可重試。</p>}
      <div className="actions">
        <button type="submit" className="primary-button" disabled={busy}>儲存筆記</button>
        <button type="button" disabled={busy} onClick={() => void submit(false)}>保存草稿並返回</button>
      </div>
    </form>
  );
}
