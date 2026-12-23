import { useCallback, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Notebook } from '../../application/notebook';
import type { CourseOverview, LessonOverview } from '../../application/local-repository';
import { errorMessage, useLoad } from '../../shared/use-load';
import { CourseForm, LessonForm } from './forms';
import { UnclassifiedNotes } from '../notes/UnclassifiedNotes';
import { Outline } from '../outline/Outline';
import { buildOutline, outlinePath, outlineRows } from '../../domain/outline';

type View = 'active' | 'archived' | 'trash';
type Manageable = { deletedAt: string | null; status?: 'active' | 'archived' };

function viewOf(entity: Manageable): View {
  if (entity.deletedAt) return 'trash';
  return entity.status === 'archived' ? 'archived' : 'active';
}

function ViewTabs({ view, onChange, counts }: {
  view: View; onChange: (value: View) => void; counts: Record<View, number>;
}) {
  return (
    <div className="filters" role="group" aria-label="顯示範圍">
      {(['active', 'archived', 'trash'] as const).map((value) => (
        <button key={value} type="button" aria-pressed={view === value} onClick={() => onChange(value)}>
          {value === 'active' ? '使用中' : value === 'archived' ? '已封存' : '垃圾桶'} ({counts[value]})
        </button>
      ))}
    </div>
  );
}

function countsOf(entities: Manageable[]): Record<View, number> {
  return {
    active: entities.filter((entity) => viewOf(entity) === 'active').length,
    archived: entities.filter((entity) => viewOf(entity) === 'archived').length,
    trash: entities.filter((entity) => viewOf(entity) === 'trash').length,
  };
}

function formatRecent(value: string): string {
  return new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function DemoBadge({ demo }: { demo: boolean }) {
  return demo ? <span className="badge demo">示範資料</span> : null;
}

function StateBadge({ entity }: { entity: Manageable }) {
  const view = viewOf(entity);
  return view !== 'active' ? <span className="badge">{view === 'trash' ? '垃圾桶' : '已封存'}</span> : null;
}

function LoadError({ message, retry }: { message: string; retry: () => void }) {
  return <div className="panel error" role="alert"><p>{message}</p><button onClick={retry}>重新讀取</button></div>;
}

function useMutation(reload: () => void) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const pending = useRef(false);

  async function perform(label: string, action: () => Promise<unknown>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage('');
    setError('');
    try {
      await action();
      setMessage(label);
      reload();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return { busy, message, error, perform };
}

function MutationFeedback({ message, error }: { message: string; error: string }) {
  return <>
    {message && <p role="status" className="success">{message}</p>}
    {error && <p role="alert" className="error">{error}</p>}
  </>;
}

export function CourseHome({ notebook }: { notebook: Notebook }) {
  const load = useCallback(async () => {
    await notebook.open();
    return notebook.listCourses();
  }, [notebook]);
  const { data, error, reload } = useLoad(load);
  const [view, setView] = useState<View>('active');
  const [creating, setCreating] = useState(false);
  const navigate = useNavigate();
  const mutation = useMutation(reload);
  const visible = data?.filter(({ course }) => viewOf(course) === view) ?? [];

  return (
    <section aria-labelledby="page-title">
      <div className="page-heading">
        <div><h1 id="page-title">課程</h1><p className="muted">管理本機課程與課次</p></div>
        <div className="actions">
          <button className="primary-button" onClick={() => setCreating(true)} disabled={!data || creating || mutation.busy}>＋ 新增課程</button>
          <button disabled={!data || creating || mutation.busy} onClick={() => void mutation.perform('已建立示範課程', async () => {
            const course = await notebook.createCourse({ title: '示範課程', description: '自製示範資料，可建立課次練習操作。', sourceKind: 'demo' });
            navigate('/courses/' + course.id);
          })}>建立示範課程</button>
        </div>
      </div>
      {error && <LoadError message={error} retry={reload} />}
      <MutationFeedback {...mutation} />
      {creating && <CourseForm onCancel={() => setCreating(false)} onSubmit={async (title, description) => {
        const course = await notebook.createCourse({ title, description });
        setCreating(false);
        navigate('/courses/' + course.id);
      }} />}
      {!data && !error && <p role="status">正在開啟本機資料庫…</p>}
      {data && <>
        <ViewTabs view={view} onChange={setView} counts={countsOf(data.map(({ course }) => course))} />
        <div className="course-grid">
          {visible.map((item) => <CourseCard key={item.course.id} item={item} />)}
        </div>
        {visible.length === 0 && <div className="panel empty"><p>{view === 'active' ? '尚無課程。新增課程即可開始建立課次。' : '目前沒有資料。'}</p></div>}
      </>}
    </section>
  );
}

function CourseCard({ item }: { item: CourseOverview }) {
  const { course } = item;
  const recentLesson = item.lessons.filter(({ lesson, lastUsedAt }) => lastUsedAt && viewOf(lesson) === 'active')
    .sort((a, b) => (b.lastUsedAt ?? '').localeCompare(a.lastUsedAt ?? ''))[0];
  return (
    <article className="panel course-card">
      <div className="badges"><DemoBadge demo={course.sourceKind === 'demo'} /><StateBadge entity={course} /></div>
      <h2><Link to={'/courses/' + course.id}>{course.title}</Link></h2>
      {course.description && <p className="preserve">{course.description}</p>}
      <p className="muted">{item.lessons.filter(({ lesson }) => lesson.deletedAt === null).length} 課次 · 未歸類 {item.unclassifiedCount} · 草稿 {item.draftCount}</p>
      {item.lastUsedAt && <p className="muted">最近使用 {formatRecent(item.lastUsedAt)}</p>}
      <div className="actions">
        <Link className="button-link" to={'/courses/' + course.id}>開啟課程<span className="sr-only"> {course.title}</span></Link>
        {viewOf(course) === 'active' && recentLesson && <Link className="button-link secondary" to={'/courses/' + course.id + '/lessons/' + recentLesson.lesson.id}>繼續最近課次</Link>}
      </div>
    </article>
  );
}

export function CoursePage({ notebook, courseId }: { notebook: Notebook; courseId: string }) {
  const load = useCallback(async () => {
    await notebook.open();
    const overview = await notebook.getCourseOverview(courseId);
    if (overview && viewOf(overview.course) === 'active') await notebook.recordVisit(courseId);
    return { overview, nodes: await notebook.listNodes(courseId) };
  }, [notebook, courseId]);
  const { data, error, reload } = useLoad(load);
  const mutation = useMutation(reload);
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [view, setView] = useState<View>('active');
  const navigate = useNavigate();
  if (!data) return error ? <LoadError message={error} retry={reload} /> : <p role="status">正在讀取課程…</p>;
  if (!data.overview) return <section><h1>找不到課程</h1><Link to="/">返回課程</Link></section>;

  const item = data.overview;
  const { course } = item;
  const active = viewOf(course) === 'active';
  const impact = '此課程保留 ' + item.noteCount + ' 筆筆記、' + item.draftCount + ' 份草稿及 ' + item.childNodeCount + ' 個子節點。';
  const revision = { id: course.id, expectedRevision: course.revision };
  const visible = item.lessons.filter(({ lesson }) => viewOf(lesson) === view);

  return (
    <section aria-labelledby="page-title">
      <p className="breadcrumbs"><Link to="/">課程</Link> / 課程詳情</p>
      <div className="page-heading">
        <div>
          <div className="badges"><DemoBadge demo={course.sourceKind === 'demo'} /><StateBadge entity={course} /></div>
          <h1 id="page-title">{course.title}</h1>
          {course.description && <p className="preserve">{course.description}</p>}
          <p className="muted">未歸類 {item.unclassifiedCount} 筆 · 草稿 {item.draftCount} 份</p>
        </div>
      </div>
      {error && <LoadError message={error} retry={reload} />}
      <MutationFeedback {...mutation} />
      <div className="actions management-actions">
        {active && <button disabled={mutation.busy || editing} onClick={() => setEditing(true)}>編輯課程</button>}
        {active && <button disabled={mutation.busy || creating} onClick={() => setCreating(true)} className="primary-button">＋ 新增課次</button>}
        {course.deletedAt === null && <button disabled={mutation.busy || editing || creating} onClick={() => {
          const archive = active;
          if (archive && !window.confirm('確定封存此課程？\n' + impact)) return;
          void mutation.perform(archive ? '課程已封存' : '課程已取消封存', () => notebook.setCourseStatus({ ...revision, status: archive ? 'archived' : 'active' }));
        }}>{active ? '封存課程' : '取消封存'}</button>}
        {course.deletedAt === null ? <button className="danger-button" disabled={mutation.busy || editing || creating} onClick={() => {
          if (window.confirm('確定將課程移至垃圾桶？\n' + impact + '\n之後可還原。')) {
            void mutation.perform('課程已移至垃圾桶', () => notebook.setCourseDeleted({ ...revision, deleted: true }));
          }
        }}>移至垃圾桶</button> : <button disabled={mutation.busy} onClick={() => void mutation.perform('課程已還原', () => notebook.setCourseDeleted({ ...revision, deleted: false }))}>還原課程</button>}
      </div>
      {editing && active && <CourseForm course={course} onCancel={() => setEditing(false)} onSubmit={async (title, description, expectedRevision) => {
        await notebook.updateCourse({ ...revision, expectedRevision: expectedRevision ?? revision.expectedRevision, title, description });
        setEditing(false);
        reload();
      }} />}
      {creating && active && <LessonForm nodes={data.nodes} onCancel={() => setCreating(false)} onSubmit={async (title, localDate, activeNodeId, summary) => {
        const lesson = await notebook.createLesson({ courseId, title, localDate, activeNodeId, summary });
        setCreating(false);
        navigate('/courses/' + courseId + '/lessons/' + lesson.id);
      }} />}
      <Outline notebook={notebook} course={course} nodes={data.nodes} readOnly={!active}
        disabled={editing || creating || mutation.busy} onChanged={reload} />
      <h2 className="section-heading">課次</h2>
      <ViewTabs view={view} onChange={setView} counts={countsOf(item.lessons.map(({ lesson }) => lesson))} />
      <div className="lesson-list">
        {visible.map((entry) => <LessonCard key={entry.lesson.id} item={entry} demo={course.sourceKind === 'demo'} />)}
      </div>
      {visible.length === 0 && <div className="panel empty">目前沒有課次。</div>}
    </section>
  );
}

function LessonCard({ item, demo }: { item: LessonOverview; demo: boolean }) {
  const { lesson } = item;
  return (
    <article className="panel lesson-card">
      <div>
        <div className="badges"><DemoBadge demo={demo} /><StateBadge entity={lesson} /></div>
        <h3><Link to={'/courses/' + lesson.courseId + '/lessons/' + lesson.id}>{lesson.title}</Link></h3>
        <p className="muted"><time dateTime={lesson.localDate}>{lesson.localDate}</time> · 未歸類 {item.unclassifiedCount} · 草稿 {item.draftCount}</p>
      </div>
      <Link className="button-link" to={'/courses/' + lesson.courseId + '/lessons/' + lesson.id}>開啟課次<span className="sr-only"> {lesson.title}</span></Link>
    </article>
  );
}

export function LessonPage({ notebook, courseId, lessonId }: { notebook: Notebook; courseId: string; lessonId: string }) {
  const load = useCallback(async () => {
    await notebook.open();
    const overview = await notebook.getCourseOverview(courseId);
    const item = overview?.lessons.find(({ lesson }) => lesson.id === lessonId);
    if (!overview || !item) return null;
    if (viewOf(overview.course) === 'active' && viewOf(item.lesson) === 'active') await notebook.recordVisit(courseId, lessonId);
    return {
      overview, item, nodes: await notebook.listNodes(courseId),
      notes: await notebook.listNotes(lessonId), drafts: await notebook.listDrafts(lessonId),
      deletedNotes: await notebook.listDeletedNotes(lessonId), preferences: await notebook.getScripturePreferences(),
    };
  }, [notebook, courseId, lessonId]);
  const { data, error, reload, applyCommitted } = useLoad(load);
  const mutation = useMutation(reload);
  const [editing, setEditing] = useState(false);
  const [draftEditing, setDraftEditing] = useState(false);
  const [selectionBusy, setSelectionBusy] = useState(false);

  if (data === undefined) return error ? <LoadError message={error} retry={reload} /> : <p role="status">正在讀取課次…</p>;
  if (data === null) return <section><h1>找不到課次</h1><Link to={'/courses/' + courseId}>返回課程</Link></section>;
  const { overview, item, nodes } = data;
  const { lesson } = item;
  const courseActive = viewOf(overview.course) === 'active';
  const active = courseActive && viewOf(lesson) === 'active';
  const revision = { id: lesson.id, expectedRevision: lesson.revision };
  function commitLesson(updated: typeof lesson) {
    applyCommitted((current) => {
      if (!current || current.item.lesson.id !== updated.id || current.item.lesson.revision > updated.revision) return current;
      const item = { ...current.item, lesson: updated };
      return { ...current, item, overview: { ...current.overview, lessons: current.overview.lessons.map((entry) =>
        entry.lesson.id === updated.id ? item : entry) } };
    });
  }

  async function selectNode(nodeId: string | null) {
    setSelectionBusy(true);
    try {
      const updated = await notebook.selectLessonNode({ ...revision, nodeId });
      commitLesson(updated);
    } finally {
      setSelectionBusy(false);
    }
  }
  const activeNode = nodes.find((node) => node.id === lesson.activeNodeId);
  const impact = '此課次保留 ' + item.noteCount + ' 筆筆記及 ' + item.draftCount + ' 份草稿。';
  let nodeOptions: { id: string; path: string }[] = [];
  try {
    const tree = buildOutline(nodes, overview.course.rootNodeId, courseId);
    nodeOptions = outlineRows(tree, '', new Set(tree.byId.keys())).map(({ node }) => ({
      id: node.id, path: outlinePath(tree, node.id),
    }));
  } catch {
    // The outline itself presents the invalid-tree message. Do not offer invalid destinations.
  }

  return (
    <section aria-labelledby="page-title">
      <p className="breadcrumbs"><Link to="/">課程</Link> / <Link to={'/courses/' + courseId}>{overview.course.title}</Link> / 課次</p>
      <div className="page-heading">
        <div>
          <div className="badges"><DemoBadge demo={overview.course.sourceKind === 'demo'} /><StateBadge entity={lesson} /></div>
          <h1 id="page-title">{lesson.title}</h1>
          <p className="muted"><time dateTime={lesson.localDate}>{lesson.localDate}</time> · 目前節點：{lesson.activeNodeId === null ? '未歸類' : activeNode?.title ?? '節點已無法使用'}</p>
          {lesson.summary && <p className="preserve">{lesson.summary}</p>}
        </div>
      </div>
      {error && <LoadError message={error} retry={reload} />}
      <MutationFeedback {...mutation} />
      <div className="actions management-actions">
        {active && <button disabled={mutation.busy || editing || draftEditing || selectionBusy} onClick={() => setEditing(true)}>編輯課次</button>}
        {courseActive && lesson.deletedAt === null && <button disabled={mutation.busy || editing || selectionBusy || (active && draftEditing)} onClick={() => {
          const archive = viewOf(lesson) === 'active';
          if (archive && !window.confirm('確定封存此課次？\n' + impact)) return;
          void mutation.perform(archive ? '課次已封存' : '課次已取消封存', () => notebook.setLessonStatus({ ...revision, status: archive ? 'archived' : 'active' }));
        }}>{viewOf(lesson) === 'active' ? '封存課次' : '取消封存'}</button>}
        {courseActive && lesson.deletedAt === null && <button className="danger-button" disabled={mutation.busy || editing || draftEditing || selectionBusy} onClick={() => {
          if (window.confirm('確定將課次移至垃圾桶？\n' + impact + '\n之後可還原。')) {
            void mutation.perform('課次已移至垃圾桶', () => notebook.setLessonDeleted({ ...revision, deleted: true }));
          }
        }}>移至垃圾桶</button>}
        {courseActive && lesson.deletedAt !== null && <button disabled={mutation.busy} onClick={() => void mutation.perform('課次已還原', () => notebook.setLessonDeleted({ ...revision, deleted: false }))}>還原課次</button>}
      </div>
      {!active && <p className="muted">此課次目前可閱讀，恢復使用後可繼續記錄。</p>}
      {editing && active && <LessonForm lesson={lesson} nodes={nodes} onCancel={() => setEditing(false)} onSubmit={async (title, localDate, activeNodeId, summary, expectedRevision) => {
        const updated = await notebook.updateLesson({ ...revision, expectedRevision: expectedRevision ?? revision.expectedRevision, title, localDate, activeNodeId, summary });
        commitLesson(updated);
        setEditing(false);
      }} />}
      <div className="lesson-workspace">
        <Outline notebook={notebook} course={overview.course} nodes={nodes} lesson={lesson} notes={data.notes}
          readOnly={!active} disabled={editing || mutation.busy || draftEditing || selectionBusy} onChanged={reload} onSelectLessonNode={selectNode} />
        <UnclassifiedNotes notebook={notebook} courseId={courseId} lessonId={lessonId} activeNodeId={lesson.activeNodeId}
          notes={data.notes.filter((note) => note.nodeId === null)} drafts={data.drafts.filter((draft) => draft.nodeId === null)}
          assignedNotes={data.notes.filter((note) => note.nodeId !== null)} assignedDrafts={data.drafts.filter((draft) => draft.nodeId !== null)}
          deletedNotes={data.deletedNotes} nodeOptions={nodeOptions} preferences={data.preferences}
          readOnly={!active} disabled={editing || mutation.busy || selectionBusy} onEditingChange={setDraftEditing} onChanged={reload} />
      </div>
    </section>
  );
}
