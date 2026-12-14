import { describe, expect, it } from 'vitest';
import { compose, decompose, diffChars, normalizeAnswer, pickBestRecognition, pronounce, pronunciationSimilarity } from '../src/domain/hangul';
import { rankKoreanVoice, speechTimeoutMs } from '../src/shared/audio';
import { buildQueue, grade, mastery, newCard, Rating, formatInterval } from '../src/domain/srs';
import { streak, localDate } from '../src/domain/date';
import { isCorrect, practiceSet, questionsFor, quizSet, seeded } from '../src/domain/quiz';
import { lessonStates, nextLesson } from '../src/domain/progress';
import { ContentBundle, checkContent, type Item, type Lesson } from '../src/content/schema';
import { loadRawContent } from '../scripts/load-content';

describe('hangul', () => {
  it('拼合与拆分音节', () => {
    expect(compose('ㅎ', 'ㅏ', 'ㄴ')).toBe('한');
    expect(compose('ㄱ', 'ㅡ', 'ㄹ')).toBe('글');
    expect(compose('ㅇ', 'ㅏ')).toBe('아');
    expect(decompose('값')).toEqual(['ㄱ', 'ㅏ', 'ㅄ']);
    expect(decompose('a')).toBeNull();
    expect(() => compose('ㅏ', 'ㅏ')).toThrow();
  });

  it('标准发音', () => {
    expect(pronounce('국물')).toBe('궁물');
    expect(pronounce('같이')).toBe('가치');
  });

  it('拼写比较忽略空格与标点', () => {
    expect(normalizeAnswer(' 안녕히 가세요. ')).toBe('안녕히가세요');
    expect(diffChars('안넝', '안녕').map((c) => c.ok)).toEqual([true, false]);
  });

  it('跟读评分容错标准音变', () => {
    expect(pronunciationSimilarity('가치', '같이')).toBe(1);
    expect(pronunciationSimilarity('궁물', '국물')).toBe(1);
    const best = pickBestRecognition(['거짓말', '거진말'], '거짓말');
    expect(best.score).toBe(100);
    expect(best.diff.every((d) => d.ok)).toBe(true);
  });

  it('语音排序与语速超时缩放', () => {
    const basic = { name: 'Basic', lang: 'ko-KR', localService: true };
    const natural = { name: 'Microsoft SunHi Online (Natural)', lang: 'ko-KR', localService: false };
    expect(rankKoreanVoice(natural)).toBeGreaterThan(rankKoreanVoice(basic));
    expect(speechTimeoutMs('안녕하세요', 0.6)).toBeGreaterThan(speechTimeoutMs('안녕하세요', 1.0));
  });
});

describe('srs', () => {
  const t0 = new Date('2026-12-14T09:00:00').getTime();

  it('新卡评“良好”后到期时间推后，状态变化', () => {
    const c = newCard('w-L1-001', 'recognize', t0);
    expect(c.id).toBe('w-L1-001:recognize');
    expect(c.due).toBe(t0);
    const next = grade(c, Rating.Good, t0);
    expect(next.due).toBeGreaterThan(t0);
    expect(next.reps).toBe(1);
    expect(next.state).not.toBe(c.state);
  });

  it('“简单”的间隔不短于“良好”', () => {
    const c = newCard('x', 'recognize', t0);
    expect(grade(c, Rating.Easy, t0).due).toBeGreaterThanOrEqual(grade(c, Rating.Good, t0).due);
  });

  it('队列按逾期排序、同条目不相邻、有上限', () => {
    const a1 = { ...newCard('a', 'recognize', t0), due: t0 - 3 };
    const a2 = { ...newCard('a', 'produce', t0), due: t0 - 2 };
    const b = { ...newCard('b', 'recognize', t0), due: t0 - 1 };
    const q = buildQueue([b, a2, a1], 10);
    expect(q.map((c) => c.id)).toEqual(['a:recognize', 'b:recognize', 'a:produce']);
    expect(buildQueue([b, a2, a1], 2)).toHaveLength(2);
  });

  it('掌握度按稳定度分级', () => {
    const c = newCard('a', 'recognize', t0);
    expect(mastery([])).toBe('new');
    expect(mastery([{ ...c, state: 2, stability: 3 }])).toBe('learning');
    expect(mastery([{ ...c, state: 2, stability: 10 }])).toBe('familiar');
    expect(mastery([{ ...c, state: 2, stability: 40 }])).toBe('mastered');
    expect(mastery([{ ...c, state: 2, stability: 40 }, { ...c, state: 2, stability: 5 }])).toBe('learning');
  });

  it('间隔格式化', () => {
    expect(formatInterval(5 * 60000)).toBe('5 分钟');
    expect(formatInterval(3 * 86400000)).toBe('3 天');
  });
});

describe('date', () => {
  it('连续天数：今天没学时从昨天数', () => {
    const now = new Date('2026-12-14T10:00:00').getTime();
    const day = (n: number) => localDate(now - n * 86400000);
    expect(streak([day(0), day(1), day(2)], now)).toBe(3);
    expect(streak([day(1), day(2)], now)).toBe(2);
    expect(streak([day(0), day(2)], now)).toBe(1);
    expect(streak([], now)).toBe(0);
  });
});

const bundle = ContentBundle.parse(loadRawContent());
const lessonById = (id: string) => bundle.lessons.find((l) => l.id === id)!;
const itemsOf = (l: Lesson): Item[] => [...l.items, ...l.grammar].map((id) => bundle.items.find((i) => i.id === id)!);

describe('quiz', () => {
  it('单词题的选项包含答案且不重复', () => {
    const lesson = lessonById('L1-02');
    const items = itemsOf(lesson);
    for (const q of questionsFor(items[0], items, seeded(1))) {
      if (!q.options) continue;
      expect(q.options).toContain(q.answer);
      expect(new Set(q.options).size).toBe(q.options.length);
    }
  });

  it('课内练习覆盖每个条目，小测覆盖每个语法点', () => {
    const lesson = lessonById('L1-01');
    const items = itemsOf(lesson);
    const practice = practiceSet(lesson, items, seeded(2));
    for (const i of items) expect(practice.some((q) => q.itemId === i.id)).toBe(true);
    const quiz = quizSet(lesson, items, 8, seeded(3));
    expect(quiz.length).toBe(8);
    for (const g of lesson.grammar) expect(quiz.some((q) => q.itemId === g)).toBe(true);
  });

  it('字母课的练习与小测', () => {
    const lesson = lessonById('L0-01');
    const items = itemsOf(lesson);
    expect(practiceSet(lesson, items, seeded(4))).toHaveLength(items.length * 2);
    expect(quizSet(lesson, items, 10, seeded(5))).toHaveLength(10);
  });

  it('拼写题判分忽略标点空格', () => {
    const word = bundle.items.find((i) => i.id === 'w-L1-008')!;
    const spell = questionsFor(word, [word], seeded(6)).find((q) => q.type === 'spell')!;
    expect(isCorrect(spell, '안녕히가세요')).toBe(true);
    expect(isCorrect(spell, '안녕히 계세요')).toBe(false);
  });
});

describe('progress', () => {
  it('课程按顺序解锁', () => {
    const ls = bundle.lessons.slice(0, 3);
    const p = new Map([[ls[0].id, { lessonId: ls[0].id, status: 'done' as const, step: 0, bestQuiz: 1, updatedAt: 0 }]]);
    const s = lessonStates(ls, p);
    expect([...s.values()]).toEqual(['done', 'open', 'locked']);
    expect(nextLesson(ls, s)?.id).toBe(ls[1].id);
    expect([...lessonStates(ls, new Map(), true).values()]).toEqual(['open', 'open', 'open']);
  });
});

describe('content', () => {
  it('内容通过结构与引用检查', () => {
    const errors = checkContent(bundle).filter((i) => i.level === 'error');
    expect(errors).toEqual([]);
  });

  it('每个单词课都有课文和语法', () => {
    for (const l of bundle.lessons.filter((x) => x.kind === 'dialogue')) {
      expect(l.dialogue?.length).toBeGreaterThan(0);
      expect(l.grammar.length).toBeGreaterThan(0);
    }
  });
});
