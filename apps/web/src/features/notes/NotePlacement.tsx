import { useRef, useState } from 'react';
import type { Notebook } from '../../application/notebook';
import type { ClassNote } from '../../domain/entities';
import { errorMessage } from '../../shared/use-load';

export interface NodeOption { id: string; path: string }

export function NotePlacement({ notebook, note, options, disabled, onChanged, onReload }: {
  notebook: Notebook; note: ClassNote; options: NodeOption[]; disabled: boolean; onChanged: () => void; onReload: () => void;
}) {
  const [target, setTarget] = useState(note.nodeId ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const mutation = useRef<{ target: string; revision: number; id: string } | undefined>(undefined);
  const current = note.nodeId ?? '';
  const validTarget = target === '' || options.some((option) => option.id === target);

  async function place() {
    if (!validTarget || target === current || pending.current || disabled) return;
    pending.current = true;
    setBusy(true);
    setError('');
    if (mutation.current?.target !== target || mutation.current.revision !== note.revision) {
      mutation.current = { target, revision: note.revision, id: crypto.randomUUID() };
    }
    try {
      await notebook.moveNote({ id: note.id, expectedRevision: note.revision, nodeId: target || null, clientMutationId: mutation.current.id });
      onChanged();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return <div className="placement-controls">
    <label>歸位至節點<select value={target} disabled={disabled || busy} onChange={(event) => setTarget(event.target.value)}>
      <option value="">未歸類</option>
      {options.map((option) => <option key={option.id} value={option.id}>{option.path}</option>)}
      {target && !validTarget && <option value={target} disabled>原節點已無法使用</option>}
    </select></label>
    <button type="button" className="primary-button" disabled={!validTarget || target === current || disabled || busy} onClick={() => void place()}>{busy ? '儲存中…' : '儲存歸位'}</button>
    {error && <p role="alert" className="error">{error} <button onClick={onReload}>重新讀取</button></p>}
  </div>;
}
