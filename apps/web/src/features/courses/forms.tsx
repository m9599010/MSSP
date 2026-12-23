import { useRef, useState, type FormEvent } from 'react';
import type { Course, Lesson, MindMapNode } from '../../domain/entities';
import { errorMessage } from '../../shared/use-load';

function today(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  return ['year', 'month', 'day'].map((type) => parts.find((part) => part.type === type)?.value).join('-');
}

export function CourseForm({ course, onSubmit, onCancel }: {
  course?: Course;
  onSubmit: (title: string, description: string, expectedRevision?: number) => Promise<void>;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(course?.title ?? '');
  const [description, setDescription] = useState(course?.description ?? '');
  const [baseRevision] = useState(course?.revision);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      await onSubmit(title, description, baseRevision);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <form className="panel edit-form" onSubmit={submit} aria-label={course ? '編輯課程' : '新增課程'}>
      <h2>{course ? '編輯課程' : '新增課程'}</h2>
      <label>課程名稱<input value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={200} disabled={busy} /></label>
      <label>課程說明（選填）<textarea rows={3} value={description} onChange={(event) => setDescription(event.target.value)} disabled={busy} /></label>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="actions">
        <button type="submit" className="primary-button" disabled={busy}>{busy ? '儲存中…' : '儲存課程'}</button>
        <button type="button" disabled={busy} onClick={onCancel}>取消</button>
      </div>
    </form>
  );
}

export function LessonForm({ lesson, nodes, onSubmit, onCancel }: {
  lesson?: Lesson;
  nodes: MindMapNode[];
  onSubmit: (title: string, localDate: string, nodeId: string | null, summary: string, expectedRevision?: number) => Promise<void>;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(lesson?.title ?? '');
  const [date, setDate] = useState(lesson?.localDate ?? today());
  const [nodeId, setNodeId] = useState(lesson?.activeNodeId ?? '');
  const [summary, setSummary] = useState(lesson?.summary ?? '');
  const [baseRevision] = useState(lesson?.revision);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      await onSubmit(title, date, nodeId || null, summary, baseRevision);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <form className="panel edit-form" onSubmit={submit} aria-label={lesson ? '編輯課次' : '新增課次'}>
      <h2>{lesson ? '編輯課次' : '新增課次'}</h2>
      <label>課次名稱<input value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={200} disabled={busy} /></label>
      <label>課次日期<input type="date" value={date} onChange={(event) => setDate(event.target.value)} required disabled={busy} /></label>
      <label>目前節點<select value={nodeId} onChange={(event) => setNodeId(event.target.value)} disabled={busy}>
        <option value="">未歸類</option>
        {nodes.map((node) => <option key={node.id} value={node.id}>{node.nodeType === 'root' ? '課程根節點：' : ''}{node.title}</option>)}
        {nodeId && !nodes.some((node) => node.id === nodeId) &&
          <option value={nodeId} disabled>原節點已無法使用，請重新選擇</option>}
      </select></label>
      <label>課次摘要（選填）<textarea rows={3} value={summary} onChange={(event) => setSummary(event.target.value)} disabled={busy} /></label>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="actions">
        <button type="submit" className="primary-button" disabled={busy}>{busy ? '儲存中…' : '儲存課次'}</button>
        <button type="button" disabled={busy} onClick={onCancel}>取消</button>
      </div>
    </form>
  );
}
