import { useEffect, useRef, useState } from 'react';
import { convertQwertyToHangul } from 'es-hangul';
import { isCorrect, type Question } from '../../domain/quiz';
import { diffChars } from '../../domain/hangul';
import { recordAttempt } from '../../data/repo';
import { speak } from '../../shared/audio';
import { Button, Card, Ko, PlayButton, ProgressBar, cx } from '../../shared/ui';

export interface QuizResult {
  correct: number;
  total: number;
}

/** 英文键盘按两벌식键位输入时，转换成韩文 */
function toHangulInput(text: string): string {
  if (!/[a-zA-Z]/.test(text)) return text;
  try {
    return convertQwertyToHangul(text);
  } catch {
    return text;
  }
}

export default function QuizRunner({
  questions,
  source,
  onFinish,
}: {
  questions: Question[];
  source: 'practice' | 'quiz' | 'mistakes';
  onFinish: (r: QuizResult) => void;
}) {
  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [correct, setCorrect] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const q = questions[index];
  const answered = chosen !== null;
  const ok = answered && isCorrect(q, chosen);

  useEffect(() => {
    if (!q) return;
    if (q.type === 'listen-choose') void speak(q.audio ?? '');
    if (q.type === 'spell') setTimeout(() => inputRef.current?.focus(), 50);
  }, [q]);

  function submit(value: string) {
    if (answered || !q) return;
    const right = isCorrect(q, value);
    setChosen(value);
    if (right) setCorrect((c) => c + 1);
    else if (q.audio || q.type === 'zh-ko') void speak(q.audio ?? q.answer);
    void recordAttempt(q.itemId, q.type, right, value, source);
  }

  function next() {
    if (index + 1 >= questions.length) {
      onFinish({ correct, total: questions.length });
      return;
    }
    setIndex(index + 1);
    setChosen(null);
    setTyped('');
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement && !answered) return;
      if (answered && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        next();
      } else if (!answered && q?.options) {
        const n = Number(e.key);
        if (n >= 1 && n <= q.options.length) submit(q.options[n - 1]);
      } else if (e.key === 'r' && q?.audio) void speak(q.audio);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!q) return null;

  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <ProgressBar value={index / questions.length} />
        <span className="shrink-0 text-sm text-slate-500">
          {index + 1} / {questions.length}
        </span>
      </div>
      <Card className="p-6">
        <div className="mb-4 text-sm text-slate-500">{q.instruction}</div>
        <div className="mb-6 flex min-h-20 items-center justify-center gap-4 text-center">
          {q.prompt &&
            (q.promptIsKorean ? <Ko className="text-4xl font-semibold">{q.prompt}</Ko> : <span className="text-2xl font-semibold">{q.prompt}</span>)}
          {q.audio && <PlayButton text={q.audio} size={q.prompt ? 'md' : 'lg'} />}
        </div>
        {q.hint && q.type === 'grammar' && <div className="-mt-4 mb-5 text-center text-sm text-slate-500">{q.hint}</div>}

        {q.options ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {q.options.map((o, i) => {
              const isAns = o === q.answer;
              const isPick = o === chosen;
              return (
                <button
                  key={o}
                  type="button"
                  disabled={answered}
                  onClick={() => submit(o)}
                  className={cx(
                    'flex min-h-14 items-center gap-3 rounded-xl px-4 py-3 text-left text-lg ring-1 transition',
                    !answered && 'bg-white ring-slate-300 hover:bg-blue-50 hover:ring-blue-400 dark:bg-slate-800 dark:ring-slate-600 dark:hover:bg-slate-700',
                    answered && isAns && 'bg-green-50 ring-2 ring-green-500 dark:bg-green-950',
                    answered && isPick && !isAns && 'bg-red-50 ring-2 ring-red-500 dark:bg-red-950',
                    answered && !isAns && !isPick && 'opacity-50 ring-slate-200 dark:ring-slate-700',
                  )}
                >
                  <span className="hidden w-5 text-sm text-slate-400 sm:inline">{i + 1}</span>
                  <span lang={/[가-힣ㄱ-ㅣ]/.test(o) ? 'ko' : undefined} className={/[가-힣ㄱ-ㅣ]/.test(o) ? 'font-ko' : undefined}>
                    {o}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!answered && typed.trim()) submit(toHangulInput(typed));
            }}
          >
            <input
              ref={inputRef}
              lang="ko"
              value={typed}
              disabled={answered}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="输入韩文（也可用英文键盘按韩文键位输入）"
              className="w-full rounded-xl bg-white px-4 py-3 font-ko text-2xl ring-1 ring-slate-300 outline-none focus:ring-2 focus:ring-blue-500 dark:bg-slate-800 dark:ring-slate-600"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
            />
            {/[a-zA-Z]/.test(typed) && !answered && (
              <div className="mt-1 text-sm text-slate-500">
                识别为：<Ko>{toHangulInput(typed)}</Ko>
              </div>
            )}
            {!answered && (
              <Button type="submit" className="mt-3 w-full" disabled={!typed.trim()}>
                提交
              </Button>
            )}
            {answered && !ok && (
              <div className="mt-3 text-lg">
                正确：
                <Ko>
                  {diffChars(chosen ?? '', q.answer).map((c, i) => (
                    <span key={i} className={c.ok ? '' : 'text-red-600 underline'}>
                      {c.ch}
                    </span>
                  ))}
                </Ko>
              </div>
            )}
          </form>
        )}

        {answered && (
          <div className="mt-5 flex items-center justify-between gap-3">
            <span className={cx('font-semibold', ok ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400')}>
              {ok ? '答对了' : (
                <>
                  答错了，正确答案：<span className="font-ko" lang="ko">{q.answer}</span>
                </>
              )}
            </span>
            <Button onClick={next}>
              {index + 1 >= questions.length ? '完成' : '下一题'}
            </Button>
          </div>
        )}
      </Card>
      <p className="mt-3 hidden text-center text-xs text-slate-400 sm:block">快捷键：数字键选答案 · Enter 下一题 · R 重播</p>
    </div>
  );
}
