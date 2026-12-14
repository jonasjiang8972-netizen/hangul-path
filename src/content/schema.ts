import { z } from 'zod';

/** 阶段 ID：L0–L7 */
export const StageId = z.enum(['L0', 'L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7']);
export type StageId = z.infer<typeof StageId>;

export const Stage = z.object({
  id: StageId,
  name: z.string(),
  topik: z.string(),
  period: z.string(),
  goal: z.string(),
  gate: z.string(),
});
export type Stage = z.infer<typeof Stage>;

export const Sentence = z.object({ ko: z.string(), zh: z.string() });
export type Sentence = z.infer<typeof Sentence>;

/** 字母、收音代表音 */
export const HangulItem = z.object({
  id: z.string().regex(/^h-[a-z0-9-]+$/),
  kind: z.literal('hangul'),
  stage: z.literal('L0'),
  ko: z.string().min(1),
  roman: z.string(),
  /** 用来发音的音节（单独字母 TTS 不稳定） */
  sample: z.string().min(1),
  name: z.string().optional(),
  group: z.enum(['vowel-basic', 'vowel-compound', 'cons-plain', 'cons-aspirated', 'cons-tense', 'batchim']),
  /** 发音部位：牙音、舌音、唇音、齿音、喉音 */
  place: z.enum(['牙音', '舌音', '唇音', '齿音', '喉音']).optional(),
  tip: z.string(),
});
export type HangulItem = z.infer<typeof HangulItem>;

export const WordItem = z.object({
  id: z.string().regex(/^w-L[0-7]-\d{3}$/),
  kind: z.literal('word'),
  stage: StageId,
  ko: z.string().min(1),
  zh: z.string().min(1),
  pos: z.enum(['名', '代', '数', '量', '动', '形', '副', '感', '词组']),
  hanja: z.string().optional(),
  example: Sentence.optional(),
});
export type WordItem = z.infer<typeof WordItem>;

export const Drill = z.object({
  /** 题干，用 ___ 表示空格 */
  q: z.string().includes('___'),
  a: z.string(),
  options: z.array(z.string()).min(2),
  zh: z.string().optional(),
});
export type Drill = z.infer<typeof Drill>;

export const GrammarItem = z.object({
  id: z.string().regex(/^g-L[0-7]-\d{2}$/),
  kind: z.literal('grammar'),
  stage: StageId,
  pattern: z.string(),
  title: z.string(),
  explain: z.string(),
  form: z.string(),
  examples: z.array(Sentence).min(2),
  drills: z.array(Drill).min(1),
});
export type GrammarItem = z.infer<typeof GrammarItem>;

export const RuleItem = z.object({
  id: z.string().regex(/^r-[a-z-]+$/),
  kind: z.literal('rule'),
  stage: StageId,
  ko: z.string(),
  zh: z.string(),
  explain: z.string(),
  examples: z.array(z.object({ written: z.string(), spoken: z.string(), zh: z.string() })).min(2),
});
export type RuleItem = z.infer<typeof RuleItem>;

export const Item = z.discriminatedUnion('kind', [HangulItem, WordItem, GrammarItem, RuleItem]);
export type Item = z.infer<typeof Item>;

export const DialogueLine = z.object({ speaker: z.string(), ko: z.string(), zh: z.string() });

export const Lesson = z.object({
  id: z.string().regex(/^L[0-7]-\d{2}$/),
  stage: StageId,
  title: z.string(),
  kind: z.enum(['hangul', 'dialogue']),
  intro: z.string(),
  dialogue: z.array(DialogueLine).optional(),
  items: z.array(z.string()).min(1),
  grammar: z.array(z.string()).default([]),
});
export type Lesson = z.infer<typeof Lesson>;

export const ContentBundle = z.object({
  stages: z.array(Stage),
  items: z.array(Item),
  lessons: z.array(Lesson),
});
export type ContentBundle = z.infer<typeof ContentBundle>;

export interface ContentIssue {
  level: 'error' | 'warn';
  message: string;
}

/** 内容的引用完整性检查（浏览器与构建脚本共用） */
export function checkContent(bundle: ContentBundle): ContentIssue[] {
  const issues: ContentIssue[] = [];
  const ids = new Map<string, Item>();
  for (const item of bundle.items) {
    if (ids.has(item.id)) issues.push({ level: 'error', message: `重复的条目 ID：${item.id}` });
    ids.set(item.id, item);
  }
  const lessonIds = new Set<string>();
  const used = new Set<string>();
  for (const lesson of bundle.lessons) {
    if (lessonIds.has(lesson.id)) issues.push({ level: 'error', message: `重复的课程 ID：${lesson.id}` });
    lessonIds.add(lesson.id);
    if (!lesson.id.startsWith(lesson.stage)) {
      issues.push({ level: 'error', message: `课程 ${lesson.id} 的阶段应为 ${lesson.id.slice(0, 2)}` });
    }
    for (const ref of [...lesson.items, ...lesson.grammar]) {
      const item = ids.get(ref);
      if (!item) {
        issues.push({ level: 'error', message: `课程 ${lesson.id} 引用了不存在的条目 ${ref}` });
        continue;
      }
      if (used.has(ref)) issues.push({ level: 'error', message: `条目 ${ref} 被多个课程引用` });
      used.add(ref);
    }
    for (const ref of lesson.grammar) {
      if (ids.get(ref)?.kind !== 'grammar') issues.push({ level: 'error', message: `课程 ${lesson.id} 的 grammar 中 ${ref} 不是语法点` });
    }
    if (lesson.kind === 'dialogue' && !lesson.dialogue?.length) {
      issues.push({ level: 'error', message: `对话课 ${lesson.id} 缺少课文` });
    }
  }
  for (const item of bundle.items) {
    if ((item.kind === 'word' || item.kind === 'grammar' || item.kind === 'hangul') && !used.has(item.id)) {
      issues.push({ level: 'warn', message: `条目 ${item.id} 没有被任何课程使用` });
    }
    if (item.kind === 'grammar') {
      for (const d of item.drills) {
        if (!d.options.includes(d.a)) issues.push({ level: 'error', message: `语法 ${item.id} 的练习答案不在选项中：${d.a}` });
      }
    }
  }
  return issues;
}
