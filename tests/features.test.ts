import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ContentBundle, checkContent, type WordItem } from '../src/content/schema';
import { loadRawContent } from '../scripts/load-content';
import { gatePassed, predictLevel, scoreExam } from '../src/domain/exam';
import { lessonStates } from '../src/domain/progress';
import { Dictionary, tokenize } from '../src/domain/lookup';
import { countChars, colloquialEndings } from '../src/domain/writing';
import { similarity } from '../src/domain/hangul';
import { hanjaIndex } from '../src/domain/hanja';
import { MemoryStore, extractJson, normalizeGrade, shouldReplace, gradePrompt, validRecord } from '../worker/src/logic';
import { HangulDB, saveSettings, type ExamResultRecord } from '../src/data/db';
import { completeLesson, reviewCard } from '../src/data/repo';
import { syncNow } from '../src/data/sync';
import { Rating } from '../src/domain/srs';

const bundle = ContentBundle.parse(loadRawContent());
const words = bundle.items.filter((i): i is WordItem => i.kind === 'word');

describe('内容（全部阶段）', () => {
  it('每个阶段 L0–L7 都有课程，内容无错误', () => {
    for (const s of ['L0', 'L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7']) expect(bundle.lessons.some((l) => l.stage === s)).toBe(true);
    expect(checkContent(bundle).filter((i) => i.level === 'error')).toEqual([]);
  });
  it('L2–L7 每阶段都有阅读和听力，有 TOPIK I 与 TOPIK II 模考', () => {
    for (const s of ['L2', 'L3', 'L4', 'L5', 'L6', 'L7']) {
      expect(bundle.passages.some((p) => p.stage === s && p.type === 'reading')).toBe(true);
      expect(bundle.passages.some((p) => p.stage === s && p.type === 'listening')).toBe(true);
    }
    expect(bundle.exams.map((e) => e.level).sort()).toEqual(['TOPIK I', 'TOPIK II']);
    expect(new Set(bundle.writing.map((w) => w.type))).toEqual(new Set([51, 52, 53, 54]));
  });
});

describe('模考与出关', () => {
  const t2 = bundle.exams.find((e) => e.level === 'TOPIK II')!;
  const t1 = bundle.exams.find((e) => e.level === 'TOPIK I')!;

  it('按 TOPIK 官方等级线预测等级', () => {
    expect(predictLevel('TOPIK I', 79)).toBe(0);
    expect(predictLevel('TOPIK I', 80)).toBe(1);
    expect(predictLevel('TOPIK I', 140)).toBe(2);
    expect([119, 120, 150, 190, 230].map((n) => predictLevel('TOPIK II', n))).toEqual([0, 3, 4, 5, 6]);
  });

  it('全对时听力阅读各 100 分', () => {
    const answers: Record<string, number> = {};
    for (const q of t2.listening) answers[`l/${q.id}`] = q.answer;
    for (const q of t2.reading) answers[`r/${q.id}`] = q.answer;
    const r = scoreExam(t2, answers, 60);
    expect(r).toMatchObject({ listening: 100, reading: 100, writing: 60, total: 260, level: 6 });
    expect(scoreExam(t1, {}, null)).toMatchObject({ total: 0, writing: null, level: 0 });
  });

  it('出关：L2 需 TOPIK I ≥ 80，L7 需连续 3 次 ≥ 230', () => {
    const r = (level: ExamResultRecord['level'], total: number, t: number): ExamResultRecord => ({ examId: 'x', level, listening: 0, reading: 0, writing: null, total, answers: {}, takenAt: t });
    expect(gatePassed('L2', new Map(), [r('TOPIK I', 85, 1)])).toBe(true);
    expect(gatePassed('L3', new Map(), [r('TOPIK I', 85, 1)])).toBe(false);
    expect(gatePassed('L7', new Map(), [r('TOPIK II', 240, 1), r('TOPIK II', 231, 2), r('TOPIK II', 200, 3)])).toBe(false);
    expect(gatePassed('L7', new Map(), [r('TOPIK II', 200, 1), r('TOPIK II', 240, 2), r('TOPIK II', 231, 3), r('TOPIK II', 235, 4)])).toBe(true);
    expect(gatePassed('L0', new Map([['L0', { stage: 'L0', score: 1, passedAt: 1, updatedAt: 1 }]]), [])).toBe(true);
  });

  it('未出关时下一阶段第一课锁定', () => {
    const ls = bundle.lessons.filter((l) => l.stage === 'L0' || l.stage === 'L1');
    const done = new Map(ls.filter((l) => l.stage === 'L0').map((l) => [l.id, { lessonId: l.id, status: 'done' as const, step: 0, bestQuiz: 1, updatedAt: 0 }]));
    const firstL1 = ls.find((l) => l.stage === 'L1')!.id;
    expect(lessonStates(ls, done, false, new Set()).get(firstL1)).toBe('locked');
    expect(lessonStates(ls, done, false, new Set(['L0'])).get(firstL1)).toBe('open');
  });
});

describe('点词查释义', () => {
  const dict = new Dictionary(words);
  it('还原助词与活用形', () => {
    expect(dict.lookup('시장에')?.word.ko).toBe('시장');
    expect(dict.lookup('환경을')?.word.ko).toBe('환경');
    expect(dict.lookup('봐요')?.word.ko).toBe('보다');
    expect(dict.lookup('공부해요')?.word.ko).toBe('공부하다');
    expect(dict.lookup('추우니까')?.word.ko).toBe('춥다');
    expect(dict.lookup('사용하는')?.word.ko).toBe('사용하다');
    expect(dict.lookup('…')).toBeNull();
    expect(dict.lookup('이용할')).toBeNull();
    expect(dict.lookup('입으세요')?.word.ko).toBe('입다');
  });
  it('分词保留标点', () => {
    expect(tokenize('네, 반갑습니다.').map((t) => t.text).join('')).toBe('네, 반갑습니다.');
  });
});

describe('写作与跟读', () => {
  it('字数含空格不含换行', () => {
    expect(countChars('가 나\n다')).toBe(4);
  });
  it('识别口语体', () => {
    expect(colloquialEndings('나는 학생이다. 그래서 공부해요.')).toEqual(['공부해요']);
    expect(colloquialEndings('나는 학생이다.')).toEqual([]);
  });
  it('跟读相似度', () => {
    expect(similarity('안녕하세요', '안녕하세요.')).toBe(1);
    expect(similarity('안녕하세', '안녕하세요')).toBeCloseTo(0.8);
  });
  it('汉字词根索引', () => {
    const idx = hanjaIndex(words);
    expect(idx.get('學')?.map((w) => w.ko)).toContain('학생');
    expect(idx.get('-')).toBeUndefined();
  });
});

describe('后端逻辑', () => {
  it('后写者胜与记录校验', () => {
    expect(shouldReplace(undefined, { ts: 1 })).toBe(true);
    expect(shouldReplace({ ts: 5 }, { ts: 4 })).toBe(false);
    expect(validRecord({ tbl: 'cards', key: 'a', data: {}, ts: 1 })).toBe(true);
    expect(validRecord({ tbl: 'settings', key: 'main', data: {}, ts: 1 })).toBe(false);
  });
  it('从模型回复中取 JSON 并规范分数', () => {
    const g = normalizeGrade(extractJson('好的：```json\n{"score": 72, "summary": "不错", "corrections": []}\n```'), 50);
    expect(g.score).toBe(50);
    expect(g.maxScore).toBe(50);
    expect(() => extractJson('没有')).toThrow();
  });
  it('批改提示包含字数与答案', () => {
    const t = bundle.writing.find((w) => w.type === 53)!;
    const p = gradePrompt({ ...t, taskId: t.id, answer: '가나다' });
    expect(p).toContain('考生答案字数：3');
    expect(p).toContain('<answer>');
  });
});

describe('多设备同步', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('两台设备通过后端同步卡片、复习日志与课程进度', async () => {
    const store = new MemoryStore();
    let clock = 1000;
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      const u = new URL(url);
      if (u.pathname === '/api/sync/push') {
        const body = JSON.parse(String(init?.body));
        clock += 10;
        store.push(body.deviceId, body.records, clock);
        return new Response(JSON.stringify({ serverTime: clock, accepted: body.records.length }));
      }
      if (u.pathname === '/api/sync/pull') {
        const since = Number(u.searchParams.get('since'));
        const records = store.pull(since);
        return new Response(JSON.stringify({ serverTime: clock, records }));
      }
      return new Response('{}', { status: 404 });
    });

    const a = new HangulDB('sync-a');
    const b = new HangulDB('sync-b');
    for (const d of [a, b]) await saveSettings({ serverUrl: 'https://api.test', serverToken: 't' }, d);
    const lesson = bundle.lessons.find((l) => l.id === 'L1-01')!;
    const its = [...lesson.items, ...lesson.grammar].map((id) => bundle.items.find((i) => i.id === id)!);

    await completeLesson(lesson, its, 1, a);
    const card = (await a.cards.toArray())[0];
    await reviewCard(card, Rating.Good, 2000, a);

    const ra = await syncNow(a);
    expect(ra.pushed).toBeGreaterThan(0);
    const rb = await syncNow(b);
    expect(rb.pulled).toBeGreaterThan(0);
    expect(await b.cards.count()).toBe(await a.cards.count());
    expect((await b.cards.get(card.id))?.reps).toBe(1);
    expect(await b.reviewLogs.count()).toBe(1);
    expect((await b.lessonProgress.get('L1-01'))?.status).toBe('done');

    // 再同步一次不会重复追加日志
    await syncNow(b);
    await syncNow(a);
    expect(await a.reviewLogs.count()).toBe(1);
  });
});
