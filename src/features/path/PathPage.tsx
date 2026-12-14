import { Link } from 'react-router-dom';
import { lessonsOf, stages } from '../../content';
import { stageProgress, type LessonState } from '../../domain/progress';
import { useLessonStates, usePassedGates } from '../../app/hooks';
import { GATES } from '../../domain/exam';
import { Badge, Card, Page, ProgressBar, cx } from '../../shared/ui';

const STATE_STYLE: Record<LessonState, string> = {
  locked: 'text-slate-400',
  open: '',
  'in-progress': 'ring-2 ring-blue-500',
  done: '',
};

export default function PathPage() {
  const states = useLessonStates();
  const passed = usePassedGates();
  return (
    <Page title="学习路线">
      <p className="mb-5 text-slate-600 dark:text-slate-300">
        从零到 TOPIK II 6 级共 8 个阶段。每课完成后，生词和语法自动进入复习。
        每个阶段末要出关才解锁下一阶段。
      </p>
      <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ['/hangul', '字母学习器'],
          ['/pronunciation', '发音规则'],
          ['/reading', '分级阅读'],
          ['/listening', '分级听力'],
          ['/writing', '写作训练'],
          ['/exam', 'TOPIK 模考'],
          ['/hanja', '汉字词根'],
          ['/chat', 'AI 陪练'],
        ].map(([to, label]) => (
          <Link key={to} to={to} className="rounded-lg bg-white px-3 py-2 text-center ring-1 ring-slate-200 hover:ring-blue-400 dark:bg-slate-900 dark:ring-slate-700">
            {label}
          </Link>
        ))}
      </div>
      <div className="space-y-4">
        {stages.map((stage) => {
          const ls = lessonsOf(stage.id);
          const { done, total } = stageProgress(ls, states);
          return (
            <Card key={stage.id}>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="text-xl font-bold">{stage.id}</span>
                <span className="text-lg font-semibold">{stage.name}</span>
                <Badge className="bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">{stage.topik}</Badge>
                <span className="ml-auto text-sm text-slate-500">{stage.period}</span>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300">目标：{stage.goal}</p>
              <p className="mb-3 flex flex-wrap items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                出关：{GATES[stage.id].label}
                {passed.has(stage.id) ? (
                  <Badge className="bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300">已出关</Badge>
                ) : (
                  <Link to={`/gate/${stage.id}`} className="text-blue-600">
                    去出关 →
                  </Link>
                )}
              </p>
              {total > 0 ? (
                <>
                  <div className="mb-3 flex items-center gap-3">
                    <ProgressBar value={done / total} />
                    <span className="shrink-0 text-sm text-slate-500">
                      {done}/{total}
                    </span>
                  </div>
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {ls.map((l) => {
                      const s = states.get(l.id) ?? 'locked';
                      const body = (
                        <div className={cx('flex items-center gap-3 rounded-lg bg-slate-50 px-3 py-2.5 dark:bg-slate-800', STATE_STYLE[s])}>
                          <span className="text-sm text-slate-500">{l.id}</span>
                          <span className="flex-1">{l.title}</span>
                          {s === 'done' && <span className="text-green-600">✓</span>}
                          {s === 'locked' && <span aria-label="未解锁">🔒</span>}
                          {s === 'in-progress' && <span className="text-xs text-blue-600">进行中</span>}
                        </div>
                      );
                      return <li key={l.id}>{s === 'locked' ? body : <Link to={`/lesson/${l.id}`}>{body}</Link>}</li>;
                    })}
                  </ul>
                </>
              ) : (
                <p className="text-sm text-slate-400">内容制作中</p>
              )}
            </Card>
          );
        })}
      </div>
    </Page>
  );
}
