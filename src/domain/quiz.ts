import type { Item, Lesson } from '../content/schema';
import { normalizeAnswer } from './hangul';

export type QuestionType = 'listen-choose' | 'ko-zh' | 'zh-ko' | 'roman' | 'spell' | 'grammar';

export interface Question {
  key: string;
  itemId: string;
  type: QuestionType;
  /** 题目说明，如“听音选字” */
  instruction: string;
  /** 主体内容（韩文或中文） */
  prompt: string;
  promptIsKorean: boolean;
  /** 自动/手动播放的韩文 */
  audio?: string;
  options?: string[];
  answer: string;
  hint?: string;
}

export type Rng = () => number;

/** 可复现的随机数（测试用） */
export function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(arr: readonly T[], rng: Rng = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 从候选里取 n 个与正确答案不同、彼此不重复的干扰项 */
function distractors(answer: string, candidates: string[], n: number, rng: Rng): string[] {
  const uniq = [...new Set(candidates.filter((c) => c && c !== answer))];
  return shuffle(uniq, rng).slice(0, n);
}

function options(answer: string, candidates: string[], rng: Rng, n = 3): string[] {
  return shuffle([answer, ...distractors(answer, candidates, n, rng)], rng);
}

/**
 * 为一个条目生成题目。pool 是用于出干扰项的同类条目（同课优先）。
 */
export function questionsFor(item: Item, pool: Item[], rng: Rng = Math.random): Question[] {
  const same = pool.filter((p) => p.kind === item.kind && p.id !== item.id);
  switch (item.kind) {
    case 'hangul': {
      const others = same.filter((p): p is Extract<Item, { kind: 'hangul' }> => p.kind === 'hangul');
      return [
        {
          key: `${item.id}:roman`,
          itemId: item.id,
          type: 'roman',
          instruction: '这个字母怎么读？',
          prompt: item.ko,
          promptIsKorean: true,
          audio: item.sample,
          options: options(item.roman, others.map((o) => o.roman), rng),
          answer: item.roman,
        },
        {
          key: `${item.id}:listen`,
          itemId: item.id,
          type: 'listen-choose',
          instruction: '听音，选出对应的字母',
          prompt: '',
          promptIsKorean: true,
          audio: item.sample,
          options: options(item.ko, others.map((o) => o.ko), rng),
          answer: item.ko,
          hint: item.sample,
        },
      ];
    }
    case 'word': {
      const others = same.filter((p): p is Extract<Item, { kind: 'word' }> => p.kind === 'word');
      return [
        {
          key: `${item.id}:ko-zh`,
          itemId: item.id,
          type: 'ko-zh',
          instruction: '选出中文意思',
          prompt: item.ko,
          promptIsKorean: true,
          audio: item.ko,
          options: options(item.zh, others.map((o) => o.zh), rng),
          answer: item.zh,
        },
        {
          key: `${item.id}:listen`,
          itemId: item.id,
          type: 'listen-choose',
          instruction: '听音，选出听到的词',
          prompt: '',
          promptIsKorean: true,
          audio: item.ko,
          options: options(item.ko, others.map((o) => o.ko), rng),
          answer: item.ko,
        },
        {
          key: `${item.id}:zh-ko`,
          itemId: item.id,
          type: 'zh-ko',
          instruction: '选出对应的韩语',
          prompt: item.zh,
          promptIsKorean: false,
          options: options(item.ko, others.map((o) => o.ko), rng),
          answer: item.ko,
        },
        {
          key: `${item.id}:spell`,
          itemId: item.id,
          type: 'spell',
          instruction: '用韩文写出来',
          prompt: item.zh,
          promptIsKorean: false,
          audio: item.ko,
          answer: item.ko,
        },
      ];
    }
    case 'grammar':
      return item.drills.map((d, i) => ({
        key: `${item.id}:drill-${i}`,
        itemId: item.id,
        type: 'grammar' as const,
        instruction: `选择正确的形式（${item.pattern}）`,
        prompt: d.q,
        promptIsKorean: true,
        options: shuffle(d.options, rng),
        answer: d.a,
        hint: d.zh,
      }));
    case 'rule':
      return [];
  }
}

/** 课内练习：每个字母/单词 2 道（识别 + 听音），语法每个练习题 1 道 */
export function practiceSet(lesson: Lesson, items: Item[], rng: Rng = Math.random): Question[] {
  const out: Question[] = [];
  for (const item of items) {
    const qs = questionsFor(item, items, rng);
    if (item.kind === 'grammar') out.push(...qs);
    else out.push(...qs.filter((q) => q.type === (lesson.kind === 'hangul' ? 'roman' : 'ko-zh') || q.type === 'listen-choose'));
  }
  return shuffle(out, rng);
}

/** 课末小测：n 道，覆盖每个语法点，单词题偏向产出（中→韩、拼写） */
export function quizSet(lesson: Lesson, items: Item[], n = 8, rng: Rng = Math.random): Question[] {
  const grammar = items.filter((i) => i.kind === 'grammar');
  const rest = items.filter((i) => i.kind !== 'grammar');
  const picked: Question[] = grammar.map((g) => shuffle(questionsFor(g, items, rng), rng)[0]).filter(Boolean);
  const preferred: QuestionType[] = lesson.kind === 'hangul' ? ['listen-choose', 'roman'] : ['zh-ko', 'spell', 'listen-choose'];
  for (const item of shuffle(rest, rng)) {
    if (picked.length >= n) break;
    const qs = questionsFor(item, items, rng).filter((q) => preferred.includes(q.type));
    if (qs.length) picked.push(qs[Math.floor(rng() * qs.length)]);
  }
  return shuffle(picked.slice(0, Math.max(n, grammar.length)), rng);
}

export function isCorrect(q: Question, input: string): boolean {
  if (q.type === 'spell') return normalizeAnswer(input) === normalizeAnswer(q.answer);
  return input === q.answer;
}

export const PASS_RATE = 0.8;
