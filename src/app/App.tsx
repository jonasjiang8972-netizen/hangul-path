import { lazy, Suspense, useEffect } from 'react';
import { getSettings } from '../data/db';
import { useSettings } from './hooks';
import { NavLink, Route, Routes } from 'react-router-dom';
import { cx } from '../shared/ui';
import TodayPage from '../features/today/TodayPage';

const PathPage = lazy(() => import('../features/path/PathPage'));
const HangulPage = lazy(() => import('../features/hangul/HangulPage'));
const LessonPage = lazy(() => import('../features/lesson/LessonPage'));
const PronunciationPage = lazy(() => import('../features/pronunciation/PronunciationPage'));
const ReviewPage = lazy(() => import('../features/review/ReviewPage'));
const MistakesPage = lazy(() => import('../features/review/MistakesPage'));
const LibraryPage = lazy(() => import('../features/library/LibraryPage'));
const MePage = lazy(() => import('../features/me/MePage'));
const GatePage = lazy(() => import('../features/gate/GatePage'));
const ExamListPage = lazy(() => import('../features/exam/ExamListPage'));
const ExamPage = lazy(() => import('../features/exam/ExamPage'));
const PassageListPage = lazy(() => import('../features/passage/PassageListPage'));
const PassagePage = lazy(() => import('../features/passage/PassagePage'));
const WritingListPage = lazy(() => import('../features/writing/WritingPage').then((m) => ({ default: m.WritingListPage })));
const WritingPage = lazy(() => import('../features/writing/WritingPage'));
const HanjaPage = lazy(() => import('../features/hanja/HanjaPage'));
const ChatPage = lazy(() => import('../features/chat/ChatPage'));

const NAV = [
  { to: '/', label: '今日', icon: 'M3 12l9-9 9 9M5 10v10h5v-6h4v6h5V10' },
  { to: '/path', label: '课程', icon: 'M4 5h7v14H4zM13 5h7v14h-7z' },
  { to: '/review', label: '复习', icon: 'M4 4v6h6M20 20v-6h-6M5.5 15a7 7 0 0 0 12.3 2M18.5 9a7 7 0 0 0-12.3-2' },
  { to: '/exam', label: '模考', icon: 'M9 4h6M8 4h8v3H8zM6 6h12v15H6zM9 12l2 2 4-4' },
  { to: '/library', label: '词库', icon: 'M4 4h12a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4zM8 8h8M8 12h6' },
  { to: '/me', label: '我的', icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20a8 8 0 0 1 16 0' },
];

function NavIcon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

/** 配置了后端时：打开应用和切到后台时自动同步（失败静默） */
function useAutoSync() {
  useEffect(() => {
    const run = async () => {
      const s = await getSettings();
      if (!s.serverToken) return;
      const { syncNow } = await import('../data/sync');
      await syncNow().catch(() => undefined);
    };
    void run();
    const onHide = () => document.visibilityState === 'hidden' && void run();
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, []);
}

export default function App() {
  useSettings();
  useAutoSync();
  return (
    <div className="min-h-dvh md:flex">
      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:sticky md:top-0 md:h-dvh md:w-52 md:shrink-0 md:border-t-0 md:border-r md:pb-0 dark:border-slate-800 dark:bg-slate-900/95">
        <div className="hidden px-5 pt-6 pb-4 md:block">
          <div className="text-lg font-bold">韩语学习站</div>
          <div className="font-ko text-sm text-slate-500" lang="ko">한글의 길</div>
        </div>
        <ul className="flex md:flex-col md:gap-1 md:px-3">
          {NAV.map((n) => (
            <li key={n.to} className="flex-1 md:flex-none">
              <NavLink
                to={n.to}
                end={n.to === '/'}
                className={({ isActive }) =>
                  cx(
                    'flex flex-col items-center gap-0.5 py-2 text-xs md:flex-row md:gap-3 md:rounded-lg md:px-3 md:py-2.5 md:text-base',
                    isActive ? 'text-blue-600 md:bg-blue-50 dark:text-blue-400 md:dark:bg-blue-950' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100',
                  )
                }
              >
                <NavIcon d={n.icon} />
                {n.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <main className="min-w-0 flex-1">
        <Suspense fallback={<div className="p-10 text-center text-slate-500">加载中…</div>}>
          <Routes>
            <Route path="/" element={<TodayPage />} />
            <Route path="/path" element={<PathPage />} />
            <Route path="/hangul" element={<HangulPage />} />
            <Route path="/lesson/:id" element={<LessonPage />} />
            <Route path="/pronunciation" element={<PronunciationPage />} />
            <Route path="/review" element={<ReviewPage />} />
            <Route path="/mistakes" element={<MistakesPage />} />
            <Route path="/library" element={<LibraryPage />} />
            <Route path="/me" element={<MePage />} />
            <Route path="/gate/:stage" element={<GatePage />} />
            <Route path="/exam" element={<ExamListPage />} />
            <Route path="/exam/:id" element={<ExamPage />} />
            <Route path="/reading" element={<PassageListPage type="reading" />} />
            <Route path="/listening" element={<PassageListPage type="listening" />} />
            <Route path="/passage/:id" element={<PassagePage />} />
            <Route path="/writing" element={<WritingListPage />} />
            <Route path="/writing/:id" element={<WritingPage />} />
            <Route path="/hanja" element={<HanjaPage />} />
            <Route path="/chat" element={<ChatPage />} />
            <Route path="*" element={<div className="p-10 text-center text-slate-500">页面不存在</div>} />
          </Routes>
        </Suspense>
      </main>
    </div>
  );
}
