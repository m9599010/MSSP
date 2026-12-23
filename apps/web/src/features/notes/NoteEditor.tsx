import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Notebook } from '../../application/notebook';
import type { SaveDraftResult, WriteDraftInput } from '../../application/local-repository';
import { DraftSession } from '../../application/draft-session';
import type { Draft, EntryMode, NoteFields, NoteType } from '../../domain/entities';
import { applyQuickEntry, draftText, parseQuickEntry } from '../../domain/quick-entry';
import { copyNoteFields, MAX_NOTE_LENGTH } from '../../domain/note-rules';
import type { ScripturePreferences } from '../../domain/scripture-preferences';
import { errorMessage } from '../../shared/use-load';
import { ScriptureControls } from './ScriptureControls';

export const noteLabels: Record<NoteType, string> = {
  citation: '引文', teaching: '開示速記', question: '疑問', reflection: '心得', general: '一般筆記',
};

export interface EditorInput {
  request: WriteDraftInput;
  initial?: Draft;
}

function initialMode(editor: EditorInput): EntryMode {
  const fields = editor.request.fields;
  return editor.request.entryMode ??
    (fields.rawInput === undefined && (fields.fragmentStart !== undefined || fields.fragmentEnd !== undefined || fields.keywords.length > 0) ? 'detailed' : 'simple');
}

export function NoteEditor({ notebook, editor, preferences, nodeName, onDraftSaved, onClose, onSaved }: {
  notebook: Notebook; editor: EditorInput; preferences: ScripturePreferences; nodeName: string;
  onDraftSaved: () => void; onClose: () => void; onSaved: (result: SaveDraftResult) => void;
}) {
  const [type, setType] = useState(editor.request.noteType);
  const [fields, setFields] = useState(() => copyNoteFields(editor.request.fields));
  const [mode, setMode] = useState(() => initialMode(editor));
  const [keywordText, setKeywordText] = useState(() => editor.request.fields.keywords.join('、'));
  const [session] = useState(() => new DraftSession(notebook, editor.request, editor.initial));
  const [status, setStatus] = useState(editor.initial ? '草稿已儲存' : '尚未儲存');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copyStatus, setCopyStatus] = useState('');
  const [copyFallback, setCopyFallback] = useState(false);
  const [storageStatus, setStorageStatus] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pending = useRef(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const copyRef = useRef<HTMLTextAreaElement>(null);
  const navigate = useNavigate();

  useEffect(() => { inputRef.current?.focus(); }, [mode, type]);
  useEffect(() => { if (copyFallback) { copyRef.current?.focus(); copyRef.current?.select(); } }, [copyFallback]);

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

  function change(nextType: NoteType, nextFields: NoteFields, nextMode: EntryMode = mode) {
    setType(nextType);
    setFields(nextFields);
    setMode(nextMode);
    session.update(nextType, nextFields, nextMode);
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
        const result = await session.save();
        onSaved(result);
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

  async function copy() {
    setCopyStatus('');
    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable');
      await navigator.clipboard.writeText(draftText(fields));
      setCopyStatus('已複製輸入內容');
    } catch {
      setCopyFallback(true);
      setCopyStatus('請選取下方文字並手動複製。');
    }
  }

  async function checkStorage() {
    try {
      if (!navigator.storage?.estimate) throw new Error('estimate unavailable');
      const { usage, quota } = await navigator.storage.estimate();
      if (usage === undefined || quota === undefined) throw new Error('estimate unavailable');
      const mb = (value: number) => (value / 1024 / 1024).toFixed(1);
      setStorageStatus('瀏覽器估計已使用 ' + mb(usage) + ' MiB，可用配額上限 ' + mb(quota) + ' MiB。');
    } catch {
      setStorageStatus('此瀏覽器目前無法提供儲存空間估計。');
    }
  }

  const citation = type === 'citation';
  const quick = fields.rawInput ?? fields.rawNote;
  const preview = citation && mode === 'simple' ? parseQuickEntry(quick) : undefined;
  return (
    <form className="panel edit-form classroom-editor" onSubmit={(event) => { event.preventDefault(); void submit(true); }}
      aria-label={editor.request.nodeId === null ? '未歸類速記' : '課堂速記'}>
      <div className="page-heading">
        <div><h3>{editor.request.editingNoteId ? '修訂筆記' : citation ? '快速引文' : '課堂速記'}</h3>
          <p className="muted preserve">節點：{nodeName}</p></div>
      </div>
      <label>筆記類別<select value={type} onChange={(event) => change(event.target.value as NoteType, fields)} disabled={busy}>
        {Object.entries(noteLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      {citation && <>
        <div className="filters mode-tabs" role="group" aria-label="速記模式">
          <button type="button" aria-pressed={mode === 'simple'} disabled={busy} onClick={() => change(type, fields, 'simple')}>簡記模式</button>
          <button type="button" aria-pressed={mode === 'detailed'} disabled={busy} onClick={() => change(type, fields, 'detailed')}>詳細模式</button>
        </div>
        <ScriptureControls notebook={notebook} preferences={preferences} source={fields.sourceHint ?? ''} disabled={busy}
          onSource={(value) => change(type, { ...fields, sourceHint: value })} onChanged={onDraftSaved} />
      </>}
      {citation && mode === 'simple' ? <>
        <label>筆記文字<textarea ref={inputRef} rows={4} value={quick} maxLength={MAX_NOTE_LENGTH}
          placeholder="@壇經｜何期自性｜能生萬法，或直接記下任意片段"
          onChange={(event) => change(type, applyQuickEntry(fields, event.target.value))} disabled={busy} /></label>
        {preview?.structured && <div className="parse-preview">
          <h4>原始簡記解析預覽</h4>
          <p className="preserve">{'典籍：' + (preview.fields.sourceHint || '未記') + '\n前文：' + (preview.fields.fragmentStart || '未記') + '\n後文：' + (preview.fields.fragmentEnd || '未記') + (preview.fields.rawNote ? '\n重點：' + preview.fields.rawNote : '')}</p>
        </div>}
      </> : <>
        {citation && <>
          <label>前文（選填）<textarea rows={2} value={fields.fragmentStart ?? ''} onChange={(event) => change(type, { ...fields, fragmentStart: event.target.value })} disabled={busy} /></label>
          <label>後文（選填）<textarea rows={2} value={fields.fragmentEnd ?? ''} onChange={(event) => change(type, { ...fields, fragmentEnd: event.target.value })} disabled={busy} /></label>
        </>}
        <label>{citation ? '任意片段／重點' : '筆記文字'}<textarea ref={inputRef} rows={4} value={fields.rawNote}
          maxLength={MAX_NOTE_LENGTH} onChange={(event) => change(type, { ...fields, rawNote: event.target.value })} disabled={busy} /></label>
        {citation && <>
          <label>關鍵字（用頓號或逗號分隔）<input value={keywordText} disabled={busy} onChange={(event) => {
            const value = event.target.value;
            setKeywordText(value);
            change(type, { ...fields, keywords: value.split(/[、,，]/u).map((part) => part.trim()).filter(Boolean) });
          }} /></label>
          {fields.rawInput !== undefined && <details><summary>原始簡記（完整保留）</summary><p className="preserve">{fields.rawInput}</p></details>}
        </>}
      </>}
      <p role="status" className={status === '草稿已儲存' ? 'success' : 'muted'}>{status}</p>
      {error && <>
        <p role="alert" className="error">{error} 請保留上方輸入文字，可重試。</p>
        <div className="actions">
          <button type="button" disabled={busy} onClick={() => { clearTimer(); void persist(); }}>重試保存草稿</button>
          <button type="button" onClick={() => void copy()}>複製尚未保存文字</button>
          <button type="button" onClick={() => void checkStorage()}>查看儲存空間</button>
        </div>
      </>}
      {copyStatus && <p role="status" className="muted">{copyStatus}</p>}
      {copyFallback && <><label>待複製原文<textarea ref={copyRef} rows={5} readOnly value={draftText(fields)} /></label><button type="button" onClick={() => { copyRef.current?.focus(); copyRef.current?.select(); }}>全選文字</button></>}
      {storageStatus && <p role="status" className="muted">{storageStatus}</p>}
      <div className="actions">
        <button type="submit" className="primary-button" disabled={busy}>儲存筆記</button>
        <button type="button" disabled={busy} onClick={() => void submit(false)}>保存草稿並返回</button>
      </div>
    </form>
  );
}
