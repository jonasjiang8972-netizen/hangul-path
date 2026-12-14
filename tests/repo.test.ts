import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { HangulDB } from '../src/data/db';
import { completeLesson, dueCards, recordAttempt, reviewCard, cardsForItem } from '../src/data/repo';
import { exportAll, importAll } from '../src/data/backup';
import { ContentBundle } from '../src/content/schema';
import { loadRawContent } from '../scripts/load-content';
import { Rating } from '../src/domain/srs';

const bundle = ContentBundle.parse(loadRawContent());
const lesson = bundle.lessons.find((l) => l.id === 'L1-01')!;
const items = [...lesson.items, ...lesson.grammar].map((id) => bundle.items.find((i) => i.id === id)!);

let db: HangulDB;
let n = 0;
beforeEach(() => {
  db = new HangulDB(`test-${n++}`);
});

describe('repo', () => {
  it('完成课程后为词和语法建卡，重复完成不重复建卡', async () => {
    const created = await completeLesson(lesson, items, 1, db);
    expect(created).toBe(items.length);
    expect(await db.cards.count()).toBe(items.length);
    expect(await completeLesson(lesson, items, 0.9, db)).toBe(0);
    const p = await db.lessonProgress.get('L1-01');
    expect(p?.status).toBe('done');
    expect(p?.bestQuiz).toBe(1);
    expect((await db.studyDays.toArray())[0].lessons).toBe(1);
  });

  it('L2 起的单词额外建产出卡', () => {
    const w = { ...(items[0] as Extract<typeof items[number], { kind: 'word' }>), stage: 'L2' as const };
    expect(cardsForItem(w).map((c) => c.direction)).toEqual(['recognize', 'produce']);
    expect(cardsForItem(items[0]).map((c) => c.direction)).toEqual(['recognize']);
  });

  it('复习后卡片推后并写日志', async () => {
    await completeLesson(lesson, items, 1, db);
    const due = await dueCards(Date.now(), db);
    expect(due.length).toBe(items.length);
    const next = await reviewCard(due[0], Rating.Good, 3000, db);
    expect(next.due).toBeGreaterThan(Date.now());
    expect(await db.reviewLogs.count()).toBe(1);
  });

  it('错题本：答错收录，连续答对 3 次移出', async () => {
    await recordAttempt('w-L1-001', 'ko-zh', false, 'x', 'quiz', db);
    expect((await db.mistakes.get('w-L1-001'))?.wrong).toBe(1);
    for (let i = 0; i < 2; i++) await recordAttempt('w-L1-001', 'ko-zh', true, 'y', 'mistakes', db);
    expect((await db.mistakes.get('w-L1-001'))?.streak).toBe(2);
    await recordAttempt('w-L1-001', 'ko-zh', true, 'y', 'mistakes', db);
    expect(await db.mistakes.get('w-L1-001')).toBeUndefined();
    expect(await db.attempts.count()).toBe(4);
  });

  it('导出再导入得到相同数据', async () => {
    await completeLesson(lesson, items, 1, db);
    const backup = await exportAll(db);
    const other = new HangulDB(`test-${n++}`);
    const rows = await importAll(JSON.parse(JSON.stringify(backup)), other);
    expect(rows).toBeGreaterThan(0);
    expect(await other.cards.count()).toBe(await db.cards.count());
    await expect(importAll({ app: 'other' }, other)).rejects.toThrow();
  });
});
