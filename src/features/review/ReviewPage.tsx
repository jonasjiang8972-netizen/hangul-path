import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getItem } from '../../content';
import type { CardRecord } from '../../data/db';
import { dueCards, reviewCard } from '../../data/repo';
import { buildQueue, formatInterval, previewIntervals, Rating, type Grade } from '../../domain/srs';
import { useSettings } from '../../app/hooks';
import { speak } from '../../shared/audio';
import { Button, Card, Empty, Page, ProgressBar, cx } from '../../shared/ui';
import { CardBack, CardFront } from './CardFace';

const GRADES: { rating: Grade; label: string; key: string; style: string }[] = [
  { rating: Rating.Again, label: '忘了', key: '1', style: 'bg-red-600 hover:bg-red-700 text-white' },
  { rating: Rating.Hard, label: '困难', key: '2', style: 'bg-amber-500 hover:bg-amber-600 text-white' },
  { rating: Rating.Good, label: '良好', key: '3', style: 'bg-green-600 hover:bg-green-700 text-white' },
  { rating: Rating.Easy, label: '简单', key: '4', style: 'bg-blue-600 hover:bg-blue-700 text-white' },
];

export default function ReviewPage() {
  const settings = useSettings();
  const [queue, setQueue] = useState<CardRecord[] | null>(null);
  const [total, setTotal] = useState(0);
  const [done, setDone] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [requeued, setRequeued] = useState<Set<string>>(new Set());
  const shownAt = useRef(Date.now());

  useEffect(() => {
    void dueCards(Date.now(), undefined, (id) => !!getItem(id)).then((cards) => {
      const q = buildQueue(cards, settings.dailyReviewLimit);
      setQueue(q);
      setTotal(q.length);
    });
    // 只在进入页面时取一次队列
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const card = queue?.[0];
  const item = card ? getItem(card.itemId) : undefined;

  useEffect(() => {
    shownAt.current = Date.now();
    setFlipped(false);
    if (card && item && card.direction === 'recognize' && (item.kind === 'word' || item.kind === 'hangul')) {
      void speak(item.kind === 'word' ? item.ko : item.sample);
    }
  }, [card?.id, card?.reps]); // eslint-disable-line react-hooks/exhaustive-deps

  async function rate(rating: Grade) {
    if (!card || !queue) return;
    const next = await reviewCard(card, rating, Date.now() - shownAt.current);
    const rest = queue.slice(1);
    // 答“忘了”的卡在本轮末尾再出现一次
    if (rating === Rating.Again && !requeued.has(card.id)) {
      setRequeued(new Set(requeued).add(card.id));
      setQueue([...rest, next]);
    } else {
      setQueue(rest);
      setDone((d) => d + 1);
    }
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!card) return;
      if (!flipped && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        setFlipped(true);
      } else if (flipped) {
        const g = GRADES.find((x) => x.key === e.key);
        if (g) void rate(g.rating);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (queue === null) return <Page title="复习">加载中…</Page>;

  if (!card || !item) {
    return (
      <Page title="复习">
        <Empty>
          {total > 0 ? `本轮复习完成，共 ${done} 张。` : '现在没有到期的卡片。'}
          <br />
          <Link to="/" className="mt-3 inline-block text-blue-600">
            回到今日
          </Link>
        </Empty>
      </Page>
    );
  }

  const intervals = flipped ? previewIntervals(card, Date.now(), settings.retention) : null;

  return (
    <Page title="复习" actions={<span className="text-sm text-slate-500">剩余 {queue.length}</span>}>
      <ProgressBar value={total ? done / total : 0} className="mb-4" />
      <Card className="flex min-h-80 flex-col items-center justify-center gap-6 p-8">
        <CardFront item={item} direction={card.direction} />
        {flipped && (
          <>
            <hr className="w-full border-slate-200 dark:border-slate-700" />
            <CardBack item={item} direction={card.direction} />
          </>
        )}
      </Card>
      <div className="mt-4">
        {!flipped ? (
          <Button className="w-full py-4 text-lg" onClick={() => setFlipped(true)}>
            显示答案
          </Button>
        ) : (
          <div className="grid grid-cols-4 gap-2">
            {GRADES.map((g) => (
              <button
                key={g.rating}
                type="button"
                onClick={() => void rate(g.rating)}
                className={cx('flex min-h-16 flex-col items-center justify-center rounded-xl px-2 py-2 font-medium', g.style)}
              >
                <span>{g.label}</span>
                <span className="text-xs opacity-90">{intervals && formatInterval(intervals[g.rating])}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <p className="mt-3 hidden text-center text-xs text-slate-400 sm:block">快捷键：空格翻面 · 1–4 评分</p>
    </Page>
  );
}
