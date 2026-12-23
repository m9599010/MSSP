import { NavLink, Route, Routes, useParams } from 'react-router-dom';
import { useState } from 'react';
import type { Notebook } from '../application/notebook';
import { CourseHome, CoursePage, LessonPage } from '../features/courses/course-pages';
import { useOfflineCheck, type OfflineCheck } from '../shared/offline';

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

function Guide({ check, retry }: { check: OfflineCheck; retry: () => void }) {
  return (
    <section aria-labelledby="page-title">
      <h1 id="page-title">使用說明</h1>
      <div className="panel">
        <h2>離線準備</h2>
        <p>{check.message}</p>
        <button type="button" onClick={retry}>重新檢查離線資源</button>
        <p>在 iPad Safari 選擇分享、加入主畫面，並以網頁 App 開啟。從主畫面開啟後等待「離線就緒」。</p>
        <p>開啟飛航模式、完全關閉 App 後重開，建立一筆測試筆記並再次重開確認。完整備份功能尚待實作，請保留重要文字的其他副本。</p>
        {check.update && <p>有新版本。課後保存所有草稿、備份重要文字，再關閉所有視窗後重新開啟。</p>}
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
  const [attempt, setAttempt] = useState(0);
  const check = useOfflineCheck(notebook, attempt);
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
        <p className={check.status === 'ready' ? 'success' : 'muted'} role="status" aria-label="離線狀態">{check.message}</p>
        <Routes>
          <Route path="/" element={<CourseHome notebook={notebook} />} />
          <Route path="/courses/:courseId" element={<CourseRoute notebook={notebook} />} />
          <Route path="/courses/:courseId/lessons/:lessonId" element={<LessonRoute notebook={notebook} />} />
          <Route path="/guide" element={<Guide check={check} retry={() => setAttempt((value) => value + 1)} />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
    </>
  );
}
