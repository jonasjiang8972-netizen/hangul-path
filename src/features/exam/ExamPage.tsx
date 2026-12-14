import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getExam, getWritingTask } from '../../content';
import type { ExamQuestion, MockExam, WritingTask } from '../../content/schema';
import { db } from '../../data/db';
import { gradeWriting, serverConfigured, type GradeResult } from '../../data/server';
import { examMax, scoreExam } from '../../domain/exam';
import { shuffle } from '../../domain/quiz';
import { countChars } from '../../domain/writing';
import { speakLines, stopSpeaking } from '../../shared/audio';
import { Button, Card, Ko, Page, cx } from '../../shared/ui';
import { GradeView, ModelAnswer, TaskPrompt, WritingEditor } from '../writing/WritingTaskView';

type Phase = 'intro' | 'test' | 'grading' | 'result';
type Section = 'listening' | 'reading' | 'writing';
const SECTION_LABEL: Record<Section, string> = { listening: '听力', reading: '阅读', writing: '写作' };

function formatLeft(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function QuestionBlock({
  q,
  no,
  prefix,
  order,
  value,
  onChange,
  review,
}: {
  q: ExamQuestion;
  no: number;
  prefix: 'l' | 'r';
  order: number[];
  value: number | undefined;
  onChange: (v: number) => void;
  review: boolean;
}) {
  const [plays, setPlays] = useState(0);
  const [playing, setPlaying] = useState(-1);
  const [showScript, setShowScript] = useState(false);
  return (
    <Card className="mb-3">
      <div className="mb-2 flex items-start gap-2">
        <span className="font-semibold">{no}.</span>
        <Ko className="flex-1">{q.prompt}</Ko>
      </div>
      {prefix === 'l' && q.script && (
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <Button
            variant="secondary"
            disabled={(!review && plays >= 2) || playing >= 0}
            onClick={async () => {
              setPlays((p) => p + 1);
              await speakLines(q.script!, setPlaying);
            }}
          >
            {playing >= 0 ? '播放中…' : review ? '重听' : `播放（剩 ${2 - plays} 次）`}
          </Button>
          {review && (
            <button type="button" className="text-sm text-blue-600" onClick={() => setShowScript((v) => !v)}>
              {showScript ? '隐藏原文' : '查看原文'}
            </button>
          )}
        </div>
      )}
      {showScript && q.script && (
        <ul className="mb-3 space-y-1 rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800">
          {q.script.map((l, i) => (
            <li key={i}>
              <Ko>
                {l.speaker}: {l.ko}
              </Ko>
              <div className="text-slate-500">{l.zh}</div>
            </li>
          ))}
        </ul>
      )}
      {q.material && <Ko className="mb-3 block rounded-lg bg-slate-50 p-3 leading-relaxed whitespace-pre-line dark:bg-slate-800">{q.material}</Ko>}
      <div className="grid gap-2 sm:grid-cols-2">
        {order.map((oi, k) => {
          const picked = value === oi;
          const right = oi === q.answer;
          return (
            <button
              key={oi}
              type="button"
              disabled={review}
              onClick={() => onChange(oi)}
              className={cx(
                'flex items-start gap-2 rounded-lg px-3 py-2 text-left ring-1',
                !review && picked && 'bg-blue-50 ring-2 ring-blue-500 dark:bg-blue-950',
                !review && !picked && 'ring-slate-300 hover:bg-slate-50 dark:ring-slate-600 dark:hover:bg-slate-800',
                review && right && 'bg-green-50 ring-2 ring-green-500 dark:bg-green-950',
                review && picked && !right && 'bg-red-50 ring-2 ring-red-500 dark:bg-red-950',
                review && !right && !picked && 'opacity-60 ring-slate-200 dark:ring-slate-700',
              )}
            >
              <span className="text-slate-500">{'①②③④'[k]}</span>
              <Ko>{q.options[oi]}</Ko>
            </button>
          );
        })}
      </div>
      {review && q.explain && <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{q.explain}</p>}
    </Card>
  );
}

export default function ExamPage() {
  const { id = '' } = useParams();
  const exam = getExam(id);
  const [phase, setPhase] = useState<Phase>('intro');
  const [section, setSection] = useState<Section>('listening');
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [deadline, setDeadline] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [grades, setGrades] = useState<Record<string, GradeResult>>({});
  const [selfScores, setSelfScores] = useState<Record<string, number>>({});
  const [hasServer, setHasServer] = useState(false);
  const [gradeError, setGradeError] = useState('');
  const [saved, setSaved] = useState<ReturnType<typeof scoreExam> | null>(null);
  const submitted = useRef(false);

  const orders = useMemo(() => {
    const o: Record<string, number[]> = {};
    if (exam) for (const [p, list] of [['l', exam.listening], ['r', exam.reading]] as const) for (const q of list) o[`${p}/${q.id}`] = shuffle(q.options.map((_, i) => i));
    return o;
  }, [exam]);
  const tasks = useMemo(() => (exam?.writing ?? []).map((w) => getWritingTask(w)).filter((t): t is WritingTask => !!t), [exam]);

  useEffect(() => {
    void serverConfigured().then(setHasServer);
    return () => stopSpeaking();
  }, []);

  useEffect(() => {
    if (phase !== 'test') return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [phase]);

  useEffect(() => {
    if (phase === 'test' && deadline && now >= deadline) submit();
  }); // eslint-disable-line react-hooks/exhaustive-deps

  if (!exam) return <Page title="模考不存在">请从模考页进入。</Page>;
  const sections: Section[] = exam.level === 'TOPIK II' ? ['listening', 'writing', 'reading'] : ['listening', 'reading'];

  function submit() {
    if (submitted.current) return;
    submitted.current = true;
    stopSpeaking();
    if (exam!.level === 'TOPIK II' && tasks.length) {
      setPhase('grading');
      if (hasServer) void autoGrade();
    } else void finish(null);
  }

  async function autoGrade() {
    setGradeError('');
    const out: Record<string, GradeResult> = {};
    try {
      for (const t of tasks) {
        const text = texts[t.id] ?? '';
        if (!text.trim()) {
          out[t.id] = { score: 0, maxScore: t.points, content: '未作答', structure: '—', language: '—', corrections: [], summary: '未作答。' };
          continue;
        }
        out[t.id] = await gradeWriting(t, text);
        setGrades({ ...out });
      }
      const total = tasks.reduce((s, t) => s + Math.min(t.points, Math.max(0, out[t.id]?.score ?? 0)), 0);
      await finish(total, out);
    } catch (e) {
      setGradeError(`${(e as Error).message} 可以改用对照范文自评。`);
    }
  }

  async function finish(writing: number | null, gradeMap: Record<string, GradeResult> = grades) {
    const r = scoreExam(exam!, answers, writing);
    const now = Date.now();
    await db.examResults.add({ examId: exam!.id, level: exam!.level, listening: r.listening, reading: r.reading, writing: r.writing, total: r.total, answers, takenAt: now });
    for (const t of tasks) {
      const text = texts[t.id] ?? '';
      if (text.trim()) {
        await db.writings.add({ taskId: t.id, text, chars: countChars(text), score: gradeMap[t.id]?.score ?? selfScores[t.id] ?? null, feedback: gradeMap[t.id], source: 'exam', createdAt: now });
      }
    }
    setSaved(r);
    setPhase('result');
    window.scrollTo({ top: 0 });
  }

  const listQs = (s: Section, review = false) => {
    const list = s === 'listening' ? exam.listening : exam.reading;
    const prefix = s === 'listening' ? 'l' : 'r';
    return list.map((q, i) => (
      <QuestionBlock
        key={q.id}
        q={q}
        no={i + 1}
        prefix={prefix}
        order={orders[`${prefix}/${q.id}`]}
        value={answers[`${prefix}/${q.id}`]}
        onChange={(v) => setAnswers((a) => ({ ...a, [`${prefix}/${q.id}`]: v }))}
        review={review}
      />
    ));
  };

  if (phase === 'intro') {
    return (
      <Page title={exam.title} actions={<Link to="/exam" className="text-sm text-blue-600">返回</Link>}>
        <Card>
          <p className="mb-2">
            共 {sections.map((s) => `${SECTION_LABEL[s]} ${s === 'writing' ? tasks.length : (s === 'listening' ? exam.listening : exam.reading).length} 题`).join('、')}，限时 {exam.minutes} 分钟，时间到自动交卷。
          </p>
          <p className="mb-2 text-sm text-slate-600 dark:text-slate-300">听力每题最多播放 2 次。各部分按 100 分换算，满分 {examMax(exam.level)}。</p>
          {exam.level === 'TOPIK II' && (
            <p className="mb-4 text-sm text-slate-600 dark:text-slate-300">
              写作{hasServer ? '交卷后由 AI 按评分要点估分。' : '交卷后对照范文和评分要点自评打分（启动本地服务并在“我的 → 后端服务”填入令牌后可用 AI 估分）。'}
            </p>
          )}
          <Button
            onClick={() => {
              setDeadline(Date.now() + exam.minutes * 60000);
              setNow(Date.now());
              setPhase('test');
            }}
          >
            开始作答
          </Button>
        </Card>
      </Page>
    );
  }

  if (phase === 'test') {
    const idx = sections.indexOf(section);
    return (
      <Page
        title={exam.title}
        actions={<span className={cx('rounded-lg px-3 py-1 font-mono text-lg', deadline - now < 300000 ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300' : 'bg-slate-100 dark:bg-slate-800')}>{formatLeft(deadline - now)}</span>}
      >
        <div className="mb-4 flex gap-2">
          {sections.map((s) => (
            <button key={s} type="button" onClick={() => setSection(s)} className={cx('rounded-full px-4 py-1.5 ring-1', s === section ? 'bg-blue-600 text-white ring-blue-600' : 'ring-slate-300 dark:ring-slate-600')}>
              {SECTION_LABEL[s]}
            </button>
          ))}
        </div>
        {section === 'writing'
          ? tasks.map((t) => (
              <Card key={t.id} className="mb-4">
                <TaskPrompt task={t} />
                <WritingEditor task={t} value={texts[t.id] ?? ''} onChange={(v) => setTexts((x) => ({ ...x, [t.id]: v }))} />
              </Card>
            ))
          : listQs(section)}
        <div className="mt-4 flex justify-between">
          <Button variant="secondary" disabled={idx === 0} onClick={() => setSection(sections[idx - 1])}>
            上一部分
          </Button>
          {idx < sections.length - 1 ? (
            <Button onClick={() => { stopSpeaking(); setSection(sections[idx + 1]); window.scrollTo({ top: 0 }); }}>下一部分：{SECTION_LABEL[sections[idx + 1]]}</Button>
          ) : (
            <Button onClick={() => confirm('确定交卷吗？') && submit()}>交卷</Button>
          )}
        </div>
      </Page>
    );
  }

  if (phase === 'grading') {
    const selfTotal = tasks.reduce((s, t) => s + (selfScores[t.id] ?? 0), 0);
    return (
      <Page title="写作评分">
        {hasServer && !gradeError && (
          <Card className="mb-4">
            AI 正在评分（{Object.keys(grades).length} / {tasks.length}）…
          </Card>
        )}
        {gradeError && <Card className="mb-4 text-amber-800 dark:text-amber-300">{gradeError}</Card>}
        {(!hasServer || gradeError) && (
          <>
            <p className="mb-4 text-slate-600 dark:text-slate-300">请对照范文和评分要点，为每道题自评打分。</p>
            {tasks.map((t) => (
              <Card key={t.id} className="mb-4">
                <TaskPrompt task={t} />
                <div className="mt-3 mb-1 text-sm font-semibold">我的答案（{countChars(texts[t.id] ?? '')} 字）</div>
                <Ko className="block rounded-lg bg-slate-50 p-3 whitespace-pre-line dark:bg-slate-800">{texts[t.id] || '（未作答）'}</Ko>
                <ModelAnswer task={t} />
                <label className="mt-3 flex items-center gap-3">
                  <span>自评得分</span>
                  <input
                    type="number"
                    min={0}
                    max={t.points}
                    value={selfScores[t.id] ?? 0}
                    onChange={(e) => setSelfScores((x) => ({ ...x, [t.id]: Math.min(t.points, Math.max(0, Number(e.target.value) || 0)) }))}
                    className="w-20 rounded-lg bg-white px-2 py-1 ring-1 ring-slate-300 dark:bg-slate-800 dark:ring-slate-600"
                  />
                  <span className="text-slate-500">/ {t.points}</span>
                </label>
              </Card>
            ))}
            <Button onClick={() => void finish(selfTotal)}>确认，写作共 {selfTotal} 分</Button>
          </>
        )}
      </Page>
    );
  }

  return <Result exam={exam} r={saved!} tasks={tasks} texts={texts} grades={grades} reviewList={listQs} />;
}

function Result({
  exam,
  r,
  tasks,
  texts,
  grades,
  reviewList,
}: {
  exam: MockExam;
  r: ReturnType<typeof scoreExam>;
  tasks: WritingTask[];
  texts: Record<string, string>;
  grades: Record<string, GradeResult>;
  reviewList: (s: Section, review?: boolean) => ReactNode;
}) {
  return (
    <Page title="模考成绩" actions={<Link to="/exam" className="text-sm text-blue-600">返回模考</Link>}>
      <Card className="mb-6 text-center">
        <div className="text-4xl font-bold">
          {r.total} <span className="text-xl text-slate-500">/ {examMax(exam.level)}</span>
        </div>
        <div className="mt-1 text-lg">{r.level ? `预测等级：${exam.level} ${r.level} 级` : '未达到最低等级线'}</div>
        <div className="mt-3 flex justify-center gap-6 text-sm text-slate-600 dark:text-slate-300">
          <span>听力 {r.listening}</span>
          {r.writing !== null && <span>写作 {r.writing}</span>}
          <span>阅读 {r.reading}</span>
        </div>
        <p className="mt-3 text-xs text-slate-500">缩减版模考题量少，分数波动较大，仅作阶段参考。</p>
      </Card>
      <h2 className="mb-2 font-semibold">听力回顾</h2>
      {reviewList('listening', true)}
      {tasks.length > 0 && (
        <>
          <h2 className="mt-6 mb-2 font-semibold">写作回顾</h2>
          {tasks.map((t) => (
            <Card key={t.id} className="mb-4">
              <TaskPrompt task={t} />
              <Ko className="mt-3 block rounded-lg bg-slate-50 p-3 whitespace-pre-line dark:bg-slate-800">{texts[t.id] || '（未作答）'}</Ko>
              {grades[t.id] && <GradeView g={grades[t.id]} />}
              <ModelAnswer task={t} />
            </Card>
          ))}
        </>
      )}
      <h2 className="mt-6 mb-2 font-semibold">阅读回顾</h2>
      {reviewList('reading', true)}
    </Page>
  );
}
