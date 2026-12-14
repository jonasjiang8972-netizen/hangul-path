import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getPassage, items } from '../../content';
import type { WordItem } from '../../content/schema';
import { db } from '../../data/db';
import { Dictionary, tokenize, type LookupHit } from '../../domain/lookup';
import { pronounce } from '../../domain/hangul';
import { shuffle } from '../../domain/quiz';
import { MASTERY_LABEL } from '../../domain/srs';
import { useMasteryMap } from '../../app/hooks';
import { speakLines, stopSpeaking } from '../../shared/audio';
import Recorder from '../../shared/Recorder';
import { Button, Card, Ko, MASTERY_STYLE, Page, PlayButton, cx } from '../../shared/ui';

const dict = new Dictionary(items.filter((i): i is WordItem => i.kind === 'word'));

function Clickable({ text, onPick }: { text: string; onPick: (word: string, hit: LookupHit | null) => void }) {
  return (
    <>
      {tokenize(text).map((t, i) =>
        t.word ? (
          <button key={i} type="button" onClick={() => onPick(t.text, dict.lookup(t.text))} className="rounded hover:bg-amber-100 dark:hover:bg-amber-900">
            {t.text}
          </button>
        ) : (
          <span key={i}>{t.text}</span>
        ),
      )}
    </>
  );
}

export default function PassagePage() {
  const { id = '' } = useParams();
  const p = getPassage(id);
  const mastery = useMasteryMap();
  const [showZh, setShowZh] = useState(false);
  const [showPronounce, setShowPronounce] = useState(false);
  const [showScript, setShowScript] = useState(false);
  const [active, setActive] = useState(-1);
  const [picked, setPicked] = useState<{ word: string; hit: LookupHit | null } | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [checked, setChecked] = useState(false);
  const orders = useMemo(() => (p ? p.questions.map((q) => shuffle(q.options.map((_, i) => i))) : []), [p]);

  useEffect(() => () => stopSpeaking(), []);
  if (!p) return <Page title="篇目不存在">请从列表进入。</Page>;

  const lines = p.type === 'reading' ? (p.text ?? []).map((t) => ({ speaker: '', ...t })) : (p.script ?? []);
  const correct = p.questions.filter((q, i) => answers[i] === q.answer).length;
  const reveal = p.type === 'reading' || showScript || checked;

  async function check() {
    setChecked(true);
    const now = Date.now();
    const prev = await db.passageProgress.get(p!.id);
    if (!prev || correct >= prev.correct) await db.passageProgress.put({ passageId: p!.id, correct, total: p!.questions.length, updatedAt: now });
  }

  return (
    <Page title={p.title} actions={<Link to={p.type === 'reading' ? '/reading' : '/listening'} className="text-sm text-blue-600">返回列表</Link>}>
      <div className="mb-3 text-sm text-slate-500">
        {p.stage} · {p.genre} · {p.type === 'reading' ? '阅读' : '听力'}
      </div>
      <Card className="mb-4">
        <div className="mb-3 flex flex-wrap gap-3 text-sm">
          <button type="button" className="text-blue-600" onClick={() => (active >= 0 ? stopSpeaking() : void speakLines(lines, setActive))}>
            {active >= 0 ? '停止' : p.type === 'reading' ? '朗读全文' : '播放录音'}
          </button>
          {p.type === 'listening' && (
            <button type="button" className="text-blue-600" onClick={() => setShowScript((v) => !v)}>
              {showScript ? '隐藏原文' : '显示原文'}
            </button>
          )}
          {reveal && (
            <>
              <button type="button" className="text-blue-600" onClick={() => setShowPronounce((v) => !v)}>
                {showPronounce ? '隐藏连音' : '显示连音'}
              </button>
              <button type="button" className="text-blue-600" onClick={() => setShowZh((v) => !v)}>
                {showZh ? '隐藏翻译' : '显示翻译'}
              </button>
            </>
          )}
        </div>
        {reveal ? (
          <div className="space-y-3">
            {lines.map((l, i) => {
              const spoken = showPronounce ? pronounce(l.ko) : l.ko;
              return (
                <div key={i} className={cx('rounded-lg p-1', active === i && 'bg-blue-50 dark:bg-blue-950')}>
                  <Ko className="text-lg leading-relaxed">
                    {l.speaker && <span className="mr-2 text-sm text-slate-500">{l.speaker}:</span>}
                    <Clickable text={l.ko} onPick={(word, hit) => setPicked({ word, hit })} />
                  </Ko>
                  {showPronounce && spoken !== l.ko && (
                    <Ko className="block text-sm text-blue-700 dark:text-blue-300">[{spoken}]</Ko>
                  )}
                  {showZh && <div className="text-slate-600 dark:text-slate-400">{l.zh}</div>}
                  {p.type === 'listening' && <Recorder text={l.ko} compact />}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-slate-500">先听录音作答，答完或点“显示原文”后可以看原文、跟读。</p>
        )}
      </Card>

      {picked && (
        <Card className="sticky bottom-20 z-10 mb-4 shadow-lg md:bottom-4">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <Ko className="text-lg font-semibold">{picked.word}</Ko>
              {picked.hit ? (
                <div>
                  {!picked.hit.exact && <span className="text-sm text-slate-500">可能是 </span>}
                  <Ko className="font-medium">{picked.hit.word.ko}</Ko> {picked.hit.word.zh}
                  <span className={cx('ml-2 rounded-full px-2 py-0.5 text-xs', MASTERY_STYLE[mastery.get(picked.hit.word.id) ?? 'new'])}>
                    {MASTERY_LABEL[mastery.get(picked.hit.word.id) ?? 'new']}
                  </span>
                </div>
              ) : (
                <div className="text-sm text-slate-500">内置词库中没有找到这个词（可能是助词、词尾变化或之后阶段的词）。</div>
              )}
            </div>
            <PlayButton text={picked.hit?.word.ko ?? picked.word} size="sm" />
            <button type="button" aria-label="关闭" className="text-slate-400" onClick={() => setPicked(null)}>
              ✕
            </button>
          </div>
        </Card>
      )}

      <h2 className="mb-2 font-semibold">问题</h2>
      {p.questions.map((q, qi) => (
        <Card key={qi} className="mb-3">
          <Ko className="mb-2 block">
            {qi + 1}. {q.prompt}
          </Ko>
          <div className="grid gap-2 sm:grid-cols-2">
            {orders[qi].map((oi, k) => {
              const sel = answers[qi] === oi;
              const right = oi === q.answer;
              return (
                <button
                  key={oi}
                  type="button"
                  disabled={checked}
                  onClick={() => setAnswers((a) => ({ ...a, [qi]: oi }))}
                  className={cx(
                    'flex gap-2 rounded-lg px-3 py-2 text-left ring-1',
                    !checked && sel && 'bg-blue-50 ring-2 ring-blue-500 dark:bg-blue-950',
                    !checked && !sel && 'ring-slate-300 dark:ring-slate-600',
                    checked && right && 'bg-green-50 ring-2 ring-green-500 dark:bg-green-950',
                    checked && sel && !right && 'bg-red-50 ring-2 ring-red-500 dark:bg-red-950',
                    checked && !right && !sel && 'opacity-60 ring-slate-200 dark:ring-slate-700',
                  )}
                >
                  <span className="text-slate-500">{'①②③④'[k]}</span>
                  <Ko>{q.options[oi]}</Ko>
                </button>
              );
            })}
          </div>
          {checked && q.explain && <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{q.explain}</p>}
        </Card>
      ))}
      {checked ? (
        <div className="flex items-center gap-3">
          <span className="font-semibold">
            答对 {correct} / {p.questions.length}
          </span>
          <Button
            variant="secondary"
            onClick={() => {
              setChecked(false);
              setAnswers({});
            }}
          >
            重做
          </Button>
        </div>
      ) : (
        <Button disabled={Object.keys(answers).length < p.questions.length} onClick={() => void check()}>
          提交答案
        </Button>
      )}
    </Page>
  );
}
