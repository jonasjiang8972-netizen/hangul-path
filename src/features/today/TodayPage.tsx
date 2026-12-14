import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { getItem, lessons, lessonsOf, stages } from '../../content';
import { db } from '../../data/db';
import { endOfToday, localDate, streak } from '../../domain/date';
import { nextLesson } from '../../domain/progress';
import { useLessonStates, usePassedGates, useSettings } from '../../app/hooks';
import { GATES } from '../../domain/exam';
import { Button, Card, Page } from '../../shared/ui';

export default function TodayPage() {
  const navigate = useNavigate();
  const states = useLessonStates();
  const settings = useSettings();
  const due = useLiveQuery(() => db.cards.where('due').belowOrEqual(endOfToday()).filter((c) => !!getItem(c.itemId)).count(), []) ?? 0;
  const days = useLiveQuery(() => db.studyDays.toArray(), []) ?? [];
  const mistakes = useLiveQuery(() => db.mistakes.count(), []) ?? 0;
  const today = days.find((d) => d.date === localDate());
  const active = days.filter((d) => d.reviews > 0 || d.lessons > 0).map((d) => d.date);
  const passed = usePassedGates();
  const next = nextLesson(lessons, states);
  // 本阶段课程已学完但还没出关的第一个阶段
  const pendingGate = stages.find((s) => {
    const ls = lessonsOf(s.id);
    return ls.length > 0 && ls.every((l) => states.get(l.id) === 'done') && !passed.has(s.id);
  });
  const pauseNew = due > settings.backlogPauseNew;
  const doneToday = due === 0 && (today?.lessons ?? 0) > 0;

  return (
    <Page title="今日学习">
      <div className="mb-5 grid grid-cols-3 gap-3">
        <Card className="text-center">
          <div className="text-3xl font-bold">{streak(active)}</div>
          <div className="text-sm text-slate-500">连续天数</div>
        </Card>
        <Card className="text-center">
          <div className="text-3xl font-bold">{due}</div>
          <div className="text-sm text-slate-500">待复习</div>
        </Card>
        <Card className="text-center">
          <div className="text-3xl font-bold">{today?.reviews ?? 0}</div>
          <div className="text-sm text-slate-500">今日已复习</div>
        </Card>
      </div>

      {doneToday && (
        <Card className="mb-4 bg-green-50 ring-green-200 dark:bg-green-950 dark:ring-green-900">
          <div className="font-semibold text-green-800 dark:text-green-300">今天的任务完成了，已打卡。</div>
        </Card>
      )}

      <Card className="mb-4">
        <div className="mb-1 text-sm text-slate-500">第 1 步</div>
        <h2 className="mb-2 text-lg font-semibold">复习到期的卡片</h2>
        {due > 0 ? (
          <>
            <p className="mb-3 text-slate-600 dark:text-slate-300">
              有 {due} 张卡到期{due > settings.dailyReviewLimit ? `，今天先复习 ${settings.dailyReviewLimit} 张` : ''}。复习优先于新课。
            </p>
            <Button onClick={() => navigate('/review')}>开始复习</Button>
          </>
        ) : (
          <p className="text-slate-600 dark:text-slate-300">没有到期的卡片。</p>
        )}
      </Card>

      <Card className="mb-4">
        <div className="mb-1 text-sm text-slate-500">第 2 步</div>
        <h2 className="mb-2 text-lg font-semibold">今日新课</h2>
        {pauseNew ? (
          <p className="text-amber-700 dark:text-amber-400">复习积压超过 {settings.backlogPauseNew} 张，先清理复习，今天暂停新课。</p>
        ) : next ? (
          <>
            <p className="mb-3 text-slate-600 dark:text-slate-300">
              {next.id} {next.title}
            </p>
            <Button variant={due > 0 ? 'secondary' : 'primary'} onClick={() => navigate(`/lesson/${next.id}`)}>
              {states.get(next.id) === 'in-progress' ? '继续学习' : '开始新课'}
            </Button>
          </>
        ) : pendingGate ? (
          <>
            <p className="mb-3 text-slate-600 dark:text-slate-300">
              {pendingGate.id} 的课程已学完，出关后解锁下一阶段：{GATES[pendingGate.id].label}
            </p>
            <Button onClick={() => navigate(`/gate/${pendingGate.id}`)}>去出关</Button>
          </>
        ) : (
          <p className="text-slate-600 dark:text-slate-300">已学完现有课程，新内容会按阶段陆续加入。</p>
        )}
        {next && pendingGate && <p className="mt-3 text-sm text-slate-500">{pendingGate.id} 已学完，记得去出关测。</p>}
      </Card>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ['/reading', '分级阅读', '点词查释义'],
          ['/listening', '分级听力', '先听后答，再跟读'],
          ['/writing', '写作训练', 'TOPIK 51–54 题'],
        ].map(([to, t, d]) => (
          <Link key={to} to={to}>
            <Card className="h-full hover:ring-blue-400">
              <div className="font-semibold">{t}</div>
              <div className="text-sm text-slate-500">{d}</div>
            </Card>
          </Link>
        ))}
        <Link to="/hangul">
          <Card className="h-full hover:ring-blue-400">
            <div className="font-semibold">字母学习器</div>
            <div className="text-sm text-slate-500">字母表与音节拼合</div>
          </Card>
        </Link>
        <Link to="/pronunciation">
          <Card className="h-full hover:ring-blue-400">
            <div className="font-semibold">发音规则</div>
            <div className="text-sm text-slate-500">连音、紧音化、鼻音化…</div>
          </Card>
        </Link>
        <Link to="/mistakes">
          <Card className="h-full hover:ring-blue-400">
            <div className="font-semibold">错题本</div>
            <div className="text-sm text-slate-500">{mistakes} 个待巩固</div>
          </Card>
        </Link>
      </div>
    </Page>
  );
}
