import { NavLink, Route, Routes, useParams } from 'react-router-dom';
import type { Notebook } from '../application/notebook';
import { CourseHome, CoursePage, LessonPage } from '../features/courses/course-pages';

function CourseRoute({ notebook }: { notebook: Notebook }) {
  const { courseId } = useParams();
  return courseId ? <CoursePage key={courseId} notebook={notebook} courseId={courseId} /> : <NotFound />;
}

function LessonRoute({ notebook }: { notebook: Notebook }) {
  const { courseId, lessonId } = useParams();
  return courseId && lessonId
    ? <LessonPage key={courseId + '/' + lessonId} notebook={notebook} courseId={courseId} lessonId={lessonId} />
    : <NotFound />;
}

function Guide() {
  return (
    <section aria-labelledby="page-title">
      <h1 id="page-title">使用說明</h1>
      <div className="panel">
        <h2>離線準備</h2>
        <p>離線功能尚未啟用。請待課前檢查、備份與離線重啟驗收完成後再用於課堂。</p>
      </div>
    </section>
  );
}

function NotFound() {
  return (
    <section aria-labelledby="page-title">
      <h1 id="page-title">找不到頁面</h1>
      <NavLink to="/">返回課程</NavLink>
    </section>
  );
}

export function App({ notebook }: { notebook: Notebook }) {
  return (
    <>
      <a
        className="skip-link"
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById('main-content')?.focus();
        }}
      >
        跳至主要內容
      </a>
      <header className="site-header">
        <NavLink className="brand" to="/" aria-label="聞思法苑首頁">
          聞思法苑 <span>DharmaNote</span>
        </NavLink>
        <nav aria-label="主要導覽">
          <NavLink to="/" end>課程</NavLink>
          <NavLink to="/guide">使用說明</NavLink>
        </nav>
      </header>
      <main className="container" id="main-content" tabIndex={-1}>
        <Routes>
          <Route path="/" element={<CourseHome notebook={notebook} />} />
          <Route path="/courses/:courseId" element={<CourseRoute notebook={notebook} />} />
          <Route path="/courses/:courseId/lessons/:lessonId" element={<LessonRoute notebook={notebook} />} />
          <Route path="/guide" element={<Guide />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
    </>
  );
}
