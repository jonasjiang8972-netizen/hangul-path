import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getLesson, lessonItems, lessons } from '../../content';
import type { GrammarItem, HangulItem, Item, Lesson, WordItem } from '../../content/schema';
import { PASS_RATE, practiceSet, quizSet } from '../../domain/quiz';
import { completeLesson, saveLessonStep } from '../../data/repo';
import { useLessonProgress, useSettings } from '../../app/hooks';
import { Badge, Button, Card, Ko, Page, PlayButton, cx } from '../../shared/ui';
import { pronounce, toRoman } from '../../domain/hangul';
import QuizRunner, { type QuizResult } from './QuizRunner';
import Recorder from '../../shared/Recorder';
import { speakLines, stopSpeaking } from '../../shared/audio';

type Step = 'dialogue' | 'letters' | 'words' | 'grammar' | 'practice' | 'quiz' | 'done';
const STEP_LABEL: Record<Step, string> = {
  dialogue: '课文',
  letters: '字母',
  words: '生词',
  grammar: '语法',
  practice: '练习',
  quiz: '小测',
  done: '完成',
};

function stepsOf(lesson: Lesson): Step[] {
  if (lesson.kind === 'hangul') return ['letters', 'practice', 'quiz', 'done'];
  return ['dialogue', 'words', ...(lesson.grammar.length ? (['grammar'] as Step[]) : []), 'practice', 'quiz', 'done'];
}

function Dialogue({ lesson }: { lesson: Lesson }) {
  const [showZh, setShowZh] = useState(true);
  const [showPronounce, setShowPronounce] = useState(false);
  const [active, setActive] = useState(-1);
  const [shadow, setShadow] = useState<number | null>(null);
  const lines = lesson.kind === 'text' ? (lesson.text ?? []).map((t) => ({ speaker: '', ...t })) : (lesson.dialogue ?? []);
  useEffect(() => () => stopSpeaking(), []);
  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">课文</h2>
        <div className="flex gap-3 text-sm">
          <button type="button" className="text-blue-600" onClick={() => (active >= 0 ? stopSpeaking() : void speakLines(lines, setActive))}>
            {active >= 0 ? '停止' : '播放全文'}
          </button>
          <button type="button" className="text-blue-600" onClick={() => setShowPronounce((v) => !v)}>
            {showPronounce ? '隐藏连音' : '显示连音'}
          </button>
          <button type="button" className="text-blue-600" onClick={() => setShowZh((v) => !v)}>
            {showZh ? '隐藏中文' : '显示中文'}
          </button>
        </div>
      </div>
      <ul className="space-y-3">
        {lines.map((line, i) => {
          const spoken = showPronounce ? pronounce(line.ko) : line.ko;
          return (
            <li key={i} className={cx('flex items-start gap-3 rounded-lg p-1', active === i && 'bg-blue-50 dark:bg-blue-950')}>
              <PlayButton text={line.ko} size="sm" className="mt-1" />
              <div className="min-w-0 flex-1">
                <div>
                  {line.speaker && <Ko className="mr-2 text-sm text-slate-500">{line.speaker}</Ko>}
                  <Ko className="text-xl">{line.ko}</Ko>
                </div>
                {showPronounce && spoken !== line.ko && (
                  <Ko className="block text-sm text-blue-700 dark:text-blue-300">[{spoken}]</Ko>
                )}
                {showZh && <div className="text-slate-600 dark:text-slate-400">{line.zh}</div>}
                {shadow === i ? (
                  <Recorder text={line.ko} compact />
                ) : (
                  <button type="button" className="mt-0.5 text-xs text-slate-500 hover:text-blue-600" onClick={() => setShadow(i)}>
                    跟读这一句
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function WordList({ words }: { words: WordItem[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {words.map((w) => (
        <Card key={w.id} className="flex items-start gap-3">
          <PlayButton text={w.ko} size="sm" className="mt-1" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-2">
              <Ko className="text-2xl font-semibold">{w.ko}</Ko>
              {pronounce(w.ko) !== w.ko && <Ko className="text-sm text-blue-700 dark:text-blue-300">[{pronounce(w.ko)}]</Ko>}
            </div>
            <div>
              {w.zh} <span className="text-sm text-slate-500">· {w.pos}{w.hanja ? ` · ${w.hanja}` : ''}</span>
            </div>
            {w.example && (
              <div className="mt-1 text-sm">
                <Ko>{w.example.ko}</Ko>
                <div className="text-slate-500">{w.example.zh}</div>
              </div>
            )}
          </div>
        </Card>
      ))}
    </div>
  );
}

function GrammarList({ grammar }: { grammar: GrammarItem[] }) {
  return (
    <div className="space-y-4">
      {grammar.map((g) => (
        <Card key={g.id}>
          <div className="mb-1 flex items-baseline gap-3">
            <Ko className="text-xl font-semibold">{g.pattern}</Ko>
            <span className="text-slate-600 dark:text-slate-300">{g.title}</span>
          </div>
          <p className="mb-2">{g.explain}</p>
          <p className="mb-3 rounded-lg bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800">
            <span className="font-medium">构成：</span>
            {g.form}
          </p>
          <ul className="space-y-2">
            {g.examples.map((ex) => (
              <li key={ex.ko} className="flex items-start gap-3">
                <PlayButton text={ex.ko} size="sm" />
                <div>
                  <Ko className="text-lg">{ex.ko}</Ko>
                  <div className="text-sm text-slate-500">{ex.zh}</div>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
  );
}

function Letters({ letters, showRoman }: { letters: HangulItem[]; showRoman: boolean }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {letters.map((l) => (
        <Card key={l.id} className="flex items-center gap-4">
          <Ko className={cx('w-16 text-center font-semibold', l.group === 'batchim' ? 'text-2xl' : 'text-5xl')}>{l.ko}</Ko>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              {showRoman && <span className="font-medium">{l.roman}</span>}
              {l.name && <Ko className="text-sm text-slate-500">{l.name}</Ko>}
              <Ko className="text-sm text-slate-500">例：{l.sample}</Ko>
            </div>
            <div className="text-sm text-slate-600 dark:text-slate-300">{l.tip}</div>
          </div>
          <PlayButton text={l.sample} />
        </Card>
      ))}
    </div>
  );
}

export default function LessonPage() {
  const { id = '' } = useParams();
  const lesson = getLesson(id);
  const progress = useLessonProgress();
  const settings = useSettings();
  const navigate = useNavigate();
  const [stepIdx, setStepIdx] = useState<number | null>(null);
  const [quizResult, setQuizResult] = useState<QuizResult | null>(null);
  const [round, setRound] = useState(0);

  const all = useMemo(() => (lesson ? lessonItems(lesson) : []), [lesson]);
  const practice = useMemo(() => (lesson ? practiceSet(lesson, all) : []), [lesson, all, round]); // eslint-disable-line react-hooks/exhaustive-deps
  const quiz = useMemo(() => (lesson ? quizSet(lesson, all, lesson.kind === 'hangul' ? 10 : 8) : []), [lesson, all, round]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!lesson) return <Page title="课程不存在">请从课程页进入。</Page>;
  const steps = stepsOf(lesson);
  const saved = progress.get(lesson.id);
  const current = stepIdx ?? Math.min(saved?.status === 'in-progress' ? saved.step : 0, steps.length - 2);
  const step = steps[current];

  const go = (i: number) => {
    setStepIdx(i);
    if (steps[i] !== 'done') void saveLessonStep(lesson.id, i);
    window.scrollTo({ top: 0 });
  };

  const words = all.filter((i): i is WordItem => i.kind === 'word');
  const grammar = all.filter((i): i is GrammarItem => i.kind === 'grammar');
  const letters = all.filter((i): i is HangulItem => i.kind === 'hangul');
  const nextLesson = lessons[lessons.findIndex((l) => l.id === lesson.id) + 1];

  async function finishQuiz(r: QuizResult) {
    setQuizResult(r);
    if (r.correct / r.total >= PASS_RATE) await completeLesson(lesson!, all as Item[], r.correct / r.total);
    go(steps.indexOf('done'));
  }

  return (
    <Page
      title={`${lesson.id} ${lesson.title}`}
      actions={
        <Link to="/path" className="text-sm text-blue-600">
          返回课程
        </Link>
      }
    >
      <ol className="mb-5 flex flex-wrap gap-2">
        {steps.map((s, i) => (
          <li key={s}>
            <button
              type="button"
              disabled={s === 'done' || (s === 'quiz' && i > current && saved?.status !== 'done')}
              onClick={() => go(i)}
              className={cx(
                'rounded-full px-3 py-1 text-sm ring-1',
                i === current ? 'bg-blue-600 text-white ring-blue-600' : 'ring-slate-300 dark:ring-slate-600',
                i < current && 'text-slate-500',
              )}
            >
              {i + 1}. {STEP_LABEL[s]}
            </button>
          </li>
        ))}
      </ol>

      {current === 0 && <p className="mb-4 text-slate-700 dark:text-slate-300">{lesson.intro}</p>}

      {step === 'letters' && <Letters letters={letters} showRoman={settings.showRoman} />}
      {step === 'dialogue' && <Dialogue lesson={lesson} />}
      {step === 'words' && <WordList words={words} />}
      {step === 'grammar' && <GrammarList grammar={grammar} />}
      {step === 'practice' && <QuizRunner key={`p-${round}`} questions={practice} source="practice" onFinish={() => go(current + 1)} />}
      {step === 'quiz' && <QuizRunner key={`q-${round}`} questions={quiz} source="quiz" onFinish={finishQuiz} />}
      {step === 'done' && (
        <Card className="p-6 text-center">
          {quizResult && quizResult.correct / quizResult.total >= PASS_RATE ? (
            <>
              <div className="mb-2 text-3xl font-bold text-green-700 dark:text-green-400">本课完成</div>
              <p className="mb-5 text-slate-600 dark:text-slate-300">
                小测 {quizResult.correct} / {quizResult.total}。本课的{lesson.kind === 'hangul' ? '字母' : '生词和语法'}已加入复习，按记忆曲线安排。
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                {nextLesson && <Button onClick={() => navigate(`/lesson/${nextLesson.id}`)}>下一课：{nextLesson.title}</Button>}
                <Button variant="secondary" onClick={() => navigate('/')}>
                  回到今日
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="mb-2 text-2xl font-bold">还差一点</div>
              <p className="mb-5 text-slate-600 dark:text-slate-300">
                小测 {quizResult?.correct ?? 0} / {quizResult?.total ?? 0}，需要答对 {Math.round(PASS_RATE * 100)}% 才算完成。先回看内容再试一次。
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                <Button
                  onClick={() => {
                    setRound((r) => r + 1);
                    go(steps.indexOf('quiz'));
                  }}
                >
                  重新小测
                </Button>
                <Button variant="secondary" onClick={() => go(0)}>
                  从头复习
                </Button>
              </div>
            </>
          )}
        </Card>
      )}

      {!['practice', 'quiz', 'done'].includes(step) && (
        <div className="mt-6 flex justify-between">
          <Button variant="secondary" disabled={current === 0} onClick={() => go(current - 1)}>
            上一步
          </Button>
          <Button onClick={() => go(current + 1)}>下一步：{STEP_LABEL[steps[current + 1]]}</Button>
        </div>
      )}
      {saved?.status === 'done' && step !== 'done' && (
        <p className="mt-4 text-center text-sm text-slate-500">
          <Badge className="bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300">已完成</Badge> 最好成绩 {Math.round(saved.bestQuiz * 100)}%
        </p>
      )}
      {lesson.kind === 'hangul' && step === 'letters' && (
        <p className="mt-4 text-sm text-slate-500">
          提示：可以在<Link to="/hangul" className="text-blue-600">字母学习器</Link>里自己拼音节听发音。
          {letters[0] && ` 罗马音示例：${letters[0].sample} = ${toRoman(letters[0].sample)}`}
        </p>
      )}
    </Page>
  );
}
