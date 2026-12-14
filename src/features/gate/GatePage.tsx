import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { exams, items, lessonsOf, stages } from '../../content';
import type { Item, StageId } from '../../content/schema';
import { db } from '../../data/db';
import { GATES } from '../../domain/exam';
import { questionsFor, shuffle, type Question } from '../../domain/quiz';
import { usePassedGates } from '../../app/hooks';
import { Badge, Button, Card, Page } from '../../shared/ui';
import QuizRunner, { type QuizResult } from '../lesson/QuizRunner';

/** L0/L1 出关测：从本阶段全部条目中抽题 */
function gateQuestions(stage: StageId): Question[] {
  const pool = items.filter((i): i is Item => i.stage === stage && i.kind !== 'rule');
  const qs = pool.flatMap((item) => {
    const all = questionsFor(item, pool);
    const want = item.kind === 'hangul' ? ['listen-choose', 'roman'] : item.kind === 'word' ? ['zh-ko', 'listen-choose', 'spell'] : ['grammar'];
    const fit = all.filter((q) => want.includes(q.type));
    return fit.length ? [fit[Math.floor(Math.random() * fit.length)]] : [];
  });
  return shuffle(qs).slice(0, 20);
}

export default function GatePage() {
  const { stage = 'L0' } = useParams();
  const sid = stage as StageId;
  const info = stages.find((s) => s.id === sid);
  const rule = GATES[sid];
  const passed = usePassedGates();
  const results = useLiveQuery(() => db.examResults.orderBy('takenAt').reverse().toArray(), []) ?? [];
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [result, setResult] = useState<QuizResult | null>(null);
  const relevant = useMemo(() => (rule?.kind === 'exam' ? results.filter((r) => r.level === rule.level) : []), [results, rule]);

  if (!info || !rule) return <Page title="出关测">阶段不存在。</Page>;
  const isPassed = passed.has(sid);

  async function finish(r: QuizResult) {
    setResult(r);
    if (rule.kind === 'quiz' && r.correct / r.total >= rule.passRate) {
      const now = Date.now();
      await db.gates.put({ stage: sid, score: r.correct / r.total, passedAt: now, updatedAt: now });
    }
  }

  if (questions && !result) {
    return (
      <Page title={`${sid} 出关测`}>
        <QuizRunner questions={questions} source="quiz" onFinish={(r) => void finish(r)} />
      </Page>
    );
  }

  const next = stages[stages.findIndex((s) => s.id === sid) + 1];
  const exam = rule.kind === 'exam' ? exams.find((e) => e.level === rule.level) : undefined;

  return (
    <Page title={`${sid} ${info.name} · 出关`} actions={<Link to="/path" className="text-sm text-blue-600">返回路线</Link>}>
      <Card className="mb-4">
        <div className="mb-2 flex items-center gap-2">
          <span className="font-semibold">出关标准</span>
          {isPassed ? (
            <Badge className="bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300">已出关</Badge>
          ) : (
            <Badge className="bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">未出关</Badge>
          )}
        </div>
        <p className="mb-3">{rule.label}</p>
        <p className="text-sm text-slate-500">
          本阶段共 {lessonsOf(sid).length} 课。出关后解锁{next ? ` ${next.id} ${next.name}` : '全部内容'}。没过也不要硬闯：回到错题本和薄弱语法，1–2 周后再测。
        </p>
      </Card>

      {result && rule.kind === 'quiz' && (
        <Card className="mb-4 text-center">
          <div className="text-2xl font-bold">
            {result.correct} / {result.total}（{Math.round((result.correct / result.total) * 100)}%）
          </div>
          <p className="mt-1 text-slate-600 dark:text-slate-300">{result.correct / result.total >= rule.passRate ? '恭喜出关！' : '还没达到出关标准，先复习错题再来。'}</p>
        </Card>
      )}

      {rule.kind === 'quiz' ? (
        <Button
          onClick={() => {
            setResult(null);
            setQuestions(gateQuestions(sid));
          }}
        >
          {result ? '再测一次' : '开始出关测（20 题）'}
        </Button>
      ) : (
        <>
          <Card className="mb-4">
            <h2 className="mb-2 font-semibold">最近的 {rule.level} 模考成绩</h2>
            {relevant.length ? (
              <ul className="space-y-1">
                {relevant.slice(0, 5).map((r) => (
                  <li key={r.id} className="flex justify-between text-sm">
                    <span>{new Date(r.takenAt).toLocaleString('zh-CN')}</span>
                    <span className={r.total >= rule.min ? 'font-semibold text-green-700 dark:text-green-400' : ''}>{r.total} 分</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">还没有成绩。</p>
            )}
          </Card>
          {exam && (
            <Link to={`/exam/${exam.id}`}>
              <Button>去做 {exam.title}</Button>
            </Link>
          )}
        </>
      )}
    </Page>
  );
}
