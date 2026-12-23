import { useId, useRef, useState } from 'react';
import type { Notebook } from '../../application/notebook';
import { type ScripturePreferences, uniqueScriptureNames } from '../../domain/scripture-preferences';
import { errorMessage } from '../../shared/use-load';

export function ScriptureControls({ notebook, preferences, source, disabled, onSource, onChanged }: {
  notebook: Notebook; preferences: ScripturePreferences; source: string; disabled: boolean;
  onSource: (value: string) => void; onChanged: () => void;
}) {
  const listId = useId();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const choices = uniqueScriptureNames([...preferences.common, ...preferences.recent, ...preferences.aliases]);

  async function change(action: () => Promise<void>, clearName = false) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
      if (clearName) setName('');
      onChanged();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <div className="scripture-controls">
    <label>典籍名（選填）<input value={source} list={listId} onChange={(event) => onSource(event.target.value)} disabled={disabled} placeholder="可空白或輸入任意典籍、祖師著作" /></label>
    <datalist id={listId}>{choices.map((value) => <option key={value} value={value} />)}</datalist>
    {preferences.common.length > 0 && <div className="scripture-shortcuts" role="group" aria-label="常用典籍">
      <span className="muted">常用典籍</span>
      {preferences.common.map((value) => <button type="button" key={value} aria-label={'常用 ' + value}
        aria-pressed={source === value} disabled={disabled} onClick={() => onSource(value)}>{value}</button>)}
    </div>}
    {preferences.recent.length > 0 && <div className="scripture-shortcuts" role="group" aria-label="近期典籍">
      <span className="muted">近期典籍</span>
      {preferences.recent.map((value) => <button type="button" key={value} aria-label={'近期 ' + value}
        aria-pressed={source === value} disabled={disabled} onClick={() => onSource(value)}>{value}</button>)}
    </div>}
    <details>
      <summary>典籍捷徑設定</summary>
      <div className="scripture-settings">
        <label className="check-label"><input type="checkbox" checked={preferences.keepSource} disabled={disabled || busy}
          onChange={(event) => void change(() => notebook.setKeepCitationSource(event.target.checked))} />下一筆引文沿用近期典籍</label>
        <label>新增常用典籍<input value={name} disabled={disabled || busy} onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }} /></label>
        <div className="actions">
          <button type="button" disabled={disabled || busy || name.trim() === ''} onClick={() => void change(() => notebook.setCommonScripture(name, true), true)}>加入常用</button>
          <button type="button" disabled={disabled || busy || source.trim() === ''} onClick={() => void change(() => notebook.setCommonScripture(source, true))}>將目前典籍加入常用</button>
        </div>
        <div className="scripture-shortcuts" role="group" aria-label="移除常用典籍">
          {preferences.common.map((value) => <button type="button" key={value} disabled={disabled || busy}
            aria-label={'移除常用 ' + value} onClick={() => void change(() => notebook.setCommonScripture(value, false))}>{value} ×</button>)}
        </div>
        {busy && <p role="status">儲存典籍設定中…</p>}
        {error && <p role="alert" className="error">{error}</p>}
      </div>
    </details>
  </div>;
}
