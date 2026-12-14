import type { Item, Lesson } from '../content/schema';
import { cardId, grade, newCard, type Grade } from '../domain/srs';
import { endOfToday, localDate } from '../domain/date';
import { db, getSettings, type CardRecord, type HangulDB, type StudyDayRecord } from './db';

const STAGE_ORDER = ['L0', 'L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7'];

/** 一个条目要建哪些卡：L2 起的单词额外加“中→韩”产出卡 */
export function cardsForItem(item: Item, now = Date.now()): CardRecord[] {
  if (item.kind === 'rule') return [];
  const cards = [newCard(item.id, 'recognize', now)];
  if (item.kind === 'word' && STAGE_ORDER.indexOf(item.stage) >= 2) cards.push(newCard(item.id, 'produce', now));
  return cards;
}

async function bumpDay(patch: Partial<Omit<StudyDayRecord, 'date'>>, database: HangulDB, now = Date.now()) {
  const date = localDate(now);
  const cur = (await database.studyDays.get(date)) ?? { date, reviews: 0, newItems: 0, lessons: 0, seconds: 0 };
  await database.studyDays.put({
    date,
    reviews: cur.reviews + (patch.reviews ?? 0),
    newItems: cur.newItems + (patch.newItems ?? 0),
    lessons: cur.lessons + (patch.lessons ?? 0),
    seconds: cur.seconds + (patch.seconds ?? 0),
  });
}

export async function saveLessonStep(lessonId: string, step: number, database: HangulDB = db) {
  const cur = await database.lessonProgress.get(lessonId);
  if (cur?.status === 'done') {
    await database.lessonProgress.update(lessonId, { step, updatedAt: Date.now() });
    return;
  }
  await database.lessonProgress.put({ lessonId, status: 'in-progress', step, bestQuiz: cur?.bestQuiz ?? 0, updatedAt: Date.now() });
}

/** 课程完成：记录成绩，为课内条目建卡（已有的卡不动） */
export async function completeLesson(lesson: Lesson, items: Item[], score: number, database: HangulDB = db, now = Date.now()) {
  return database.transaction('rw', [database.lessonProgress, database.cards, database.studyDays], async () => {
    const cur = await database.lessonProgress.get(lesson.id);
    const firstTime = cur?.status !== 'done';
    await database.lessonProgress.put({
      lessonId: lesson.id,
      status: 'done',
      step: 0,
      bestQuiz: Math.max(score, cur?.bestQuiz ?? 0),
      completedAt: cur?.completedAt ?? now,
      updatedAt: now,
    });
    const wanted = items.flatMap((i) => cardsForItem(i, now));
    const existing = new Set((await database.cards.bulkGet(wanted.map((c) => c.id))).filter(Boolean).map((c) => c!.id));
    const fresh = wanted.filter((c) => !existing.has(c.id));
    await database.cards.bulkAdd(fresh);
    await bumpDay({ lessons: firstTime ? 1 : 0, newItems: fresh.length }, database, now);
    return fresh.length;
  });
}

/** 记录一次作答，并维护错题本：答错 +1，连续答对 3 次移出 */
export async function recordAttempt(
  itemId: string,
  type: string,
  correct: boolean,
  answer: string,
  source: 'practice' | 'quiz' | 'mistakes' | 'exam',
  database: HangulDB = db,
) {
  const now = Date.now();
  await database.attempts.add({ itemId, type, correct, answer, source, createdAt: now });
  const m = await database.mistakes.get(itemId);
  if (!correct) {
    await database.mistakes.put({ itemId, wrong: (m?.wrong ?? 0) + 1, streak: 0, lastWrongAt: now });
  } else if (m) {
    if (m.streak + 1 >= 3) await database.mistakes.delete(itemId);
    else await database.mistakes.update(itemId, { streak: m.streak + 1 });
  }
}

/** 今日到期的卡（只取内容里仍存在的条目） */
export async function dueCards(now = Date.now(), database: HangulDB = db, exists: (itemId: string) => boolean = () => true) {
  const cards = await database.cards.where('due').belowOrEqual(endOfToday(now)).toArray();
  return cards.filter((c) => exists(c.itemId));
}

export async function reviewCard(card: CardRecord, rating: Grade, durationMs: number, database: HangulDB = db, now = Date.now()) {
  const { retention } = await getSettings(database);
  const next = grade(card, rating, now, retention);
  await database.transaction('rw', [database.cards, database.reviewLogs, database.studyDays], async () => {
    await database.cards.put(next);
    await database.reviewLogs.add({
      cardId: card.id,
      rating,
      reviewedAt: now,
      durationMs,
      stateBefore: card.state,
      stabilityAfter: next.stability,
    });
    await bumpDay({ reviews: 1, seconds: Math.round(Math.min(durationMs, 60000) / 1000) }, database, now);
  });
  return next;
}

export async function addStudySeconds(seconds: number, database: HangulDB = db) {
  if (seconds > 0) await bumpDay({ seconds: Math.round(seconds) }, database);
}

export { cardId };
