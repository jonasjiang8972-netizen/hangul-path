import { createEmptyCard, fsrs, generatorParameters, Rating, State, type Card, type Grade } from 'ts-fsrs';
import type { CardRecord, Direction } from '../data/db';

export { Rating, State };
export type { Grade };

export function makeScheduler(retention = 0.9) {
  return fsrs(generatorParameters({ request_retention: retention, enable_fuzz: true, maximum_interval: 3650 }));
}

export function cardId(itemId: string, direction: Direction): string {
  return `${itemId}:${direction}`;
}

function toRecord(card: Card, base: Pick<CardRecord, 'id' | 'itemId' | 'direction'>, now: number): CardRecord {
  return {
    ...base,
    due: card.due.getTime(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsed_days,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review?.getTime(),
    updatedAt: now,
  };
}

function toCard(r: CardRecord): Card {
  return {
    due: new Date(r.due),
    stability: r.stability,
    difficulty: r.difficulty,
    elapsed_days: r.elapsed_days,
    scheduled_days: r.scheduled_days,
    learning_steps: r.learning_steps,
    reps: r.reps,
    lapses: r.lapses,
    state: r.state as State,
    last_review: r.last_review !== undefined ? new Date(r.last_review) : undefined,
  };
}

/** 新卡，立即到期 */
export function newCard(itemId: string, direction: Direction, now = Date.now()): CardRecord {
  return toRecord(createEmptyCard(new Date(now)), { id: cardId(itemId, direction), itemId, direction }, now);
}

/** 对一张卡评分，返回新状态 */
export function grade(record: CardRecord, rating: Grade, now = Date.now(), retention = 0.9): CardRecord {
  const { card } = makeScheduler(retention).next(toCard(record), new Date(now), rating);
  return toRecord(card, record, now);
}

/** 每个评分按钮对应的下次间隔（用于按钮上显示“10 分钟 / 3 天”） */
export function previewIntervals(record: CardRecord, now = Date.now(), retention = 0.9): Record<Grade, number> {
  const preview = makeScheduler(retention).repeat(toCard(record), new Date(now));
  return {
    [Rating.Again]: preview[Rating.Again].card.due.getTime() - now,
    [Rating.Hard]: preview[Rating.Hard].card.due.getTime() - now,
    [Rating.Good]: preview[Rating.Good].card.due.getTime() - now,
    [Rating.Easy]: preview[Rating.Easy].card.due.getTime() - now,
  } as Record<Grade, number>;
}

export function formatInterval(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60000));
  if (min < 60) return `${min} 分钟`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} 小时`;
  const d = Math.round(h / 24);
  if (d < 31) return `${d} 天`;
  const m = Math.round(d / 30);
  if (m < 12) return `${m} 个月`;
  return `${(d / 365).toFixed(1)} 年`;
}

/**
 * 今日复习队列：已到期的卡，逾期最久的在前，同一条目的两个方向不相邻，最多 limit 张。
 */
export function buildQueue(due: CardRecord[], limit: number): CardRecord[] {
  const sorted = [...due].sort((a, b) => a.due - b.due || a.stability - b.stability).slice(0, limit);
  const out: CardRecord[] = [];
  const pending = [...sorted];
  while (pending.length) {
    const last = out.at(-1);
    const idx = pending.findIndex((c) => !last || c.itemId !== last.itemId);
    out.push(pending.splice(idx === -1 ? 0 : idx, 1)[0]);
  }
  return out;
}

export type Mastery = 'new' | 'learning' | 'familiar' | 'mastered';

/** 掌握度：稳定度 < 7 天学习中，7–30 天熟悉，> 30 天掌握 */
export function mastery(cards: CardRecord[]): Mastery {
  if (!cards.length) return 'new';
  const s = Math.min(...cards.map((c) => (c.state === State.New ? 0 : c.stability)));
  if (s > 30) return 'mastered';
  if (s >= 7) return 'familiar';
  return 'learning';
}

export const MASTERY_LABEL: Record<Mastery, string> = {
  new: '未学',
  learning: '学习中',
  familiar: '熟悉',
  mastered: '掌握',
};
