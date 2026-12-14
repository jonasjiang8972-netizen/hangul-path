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
export type DialogueLine = z.infer<typeof DialogueLine>;

export const Lesson = z.object({
  id: z.string().regex(/^L[0-7]-\d{2}$/),
  stage: StageId,
  title: z.string(),
  /** hangul：字母课；dialogue：对话课文；text：文章课文（中高级） */
  kind: z.enum(['hangul', 'dialogue', 'text']),
  intro: z.string(),
  dialogue: z.array(DialogueLine).optional(),
  text: z.array(Sentence).optional(),
  items: z.array(z.string()).min(1),
  grammar: z.array(z.string()).default([]),
});
export type Lesson = z.infer<typeof Lesson>;

/** 四选一（或二选一）选择题，answer 为正确选项的下标 */
export const Choice = z.object({
  prompt: z.string(),
  options: z.array(z.string()).min(2).max(4),
  answer: z.number().int().min(0),
  explain: z.string().optional(),
});
export type Choice = z.infer<typeof Choice>;

/** 分级阅读 / 分级听力篇目 */
export const Passage = z.object({
  id: z.string().regex(/^p-L[0-7]-[rl]\d{2}$/),
  type: z.enum(['reading', 'listening']),
  stage: StageId,
  title: z.string(),
  genre: z.string(),
  text: z.array(Sentence).optional(),
  script: z.array(DialogueLine).optional(),
  questions: z.array(Choice).min(1),
});
export type Passage = z.infer<typeof Passage>;

/** TOPIK II 写作题：51、52 句子填空；53 图表说明文；54 论述文 */
export const WritingTask = z.object({
  id: z.string().regex(/^wt-5[1-4]-\d{2}$/),
  type: z.union([z.literal(51), z.literal(52), z.literal(53), z.literal(54)]),
  stage: StageId,
  instruction: z.string(),
  material: z.string(),
  chart: z
    .object({ title: z.string(), unit: z.string(), data: z.array(z.object({ label: z.string(), value: z.number() })).min(2) })
    .optional(),
  minChars: z.number().int().optional(),
  maxChars: z.number().int().optional(),
  points: z.number().int(),
  model: z.string(),
  rubric: z.array(z.string()).min(1),
});
export type WritingTask = z.infer<typeof WritingTask>;

export const ExamQuestion = Choice.extend({
  id: z.string(),
  material: z.string().optional(),
  script: z.array(DialogueLine).optional(),
});
export type ExamQuestion = z.infer<typeof ExamQuestion>;

export const MockExam = z.object({
  id: z.string().regex(/^exam-[a-z0-9-]+$/),
  level: z.enum(['TOPIK I', 'TOPIK II']),
  title: z.string(),
  minutes: z.number().int().positive(),
  listening: z.array(ExamQuestion).min(1),
  reading: z.array(ExamQuestion).min(1),
  writing: z.array(z.string()).default([]),
});
export type MockExam = z.infer<typeof MockExam>;

export const ContentBundle = z.object({
  stages: z.array(Stage),
  items: z.array(Item),
  lessons: z.array(Lesson),
  passages: z.array(Passage).default([]),
  writing: z.array(WritingTask).default([]),
  exams: z.array(MockExam).default([]),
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
    if (lesson.kind === 'text' && !lesson.text?.length) {
      issues.push({ level: 'error', message: `文章课 ${lesson.id} 缺少课文` });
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
  const checkChoice = (where: string, c: Choice) => {
    if (c.answer >= c.options.length) issues.push({ level: 'error', message: `${where} 的答案下标超出选项范围` });
    if (new Set(c.options).size !== c.options.length) issues.push({ level: 'error', message: `${where} 有重复选项` });
  };
  const seen = new Set<string>();
  const unique = (id: string) => {
    if (seen.has(id)) issues.push({ level: 'error', message: `重复的 ID：${id}` });
    seen.add(id);
  };
  for (const p of bundle.passages) {
    unique(p.id);
    if (p.type === 'reading' && !p.text?.length) issues.push({ level: 'error', message: `阅读 ${p.id} 缺少正文` });
    if (p.type === 'listening' && !p.script?.length) issues.push({ level: 'error', message: `听力 ${p.id} 缺少脚本` });
    if (p.id.split('-')[1] !== p.stage) issues.push({ level: 'error', message: `篇目 ${p.id} 的阶段不一致` });
    p.questions.forEach((q, i) => checkChoice(`${p.id} 第 ${i + 1} 题`, q));
  }
  const tasks = new Set<string>();
  for (const w of bundle.writing) {
    unique(w.id);
    tasks.add(w.id);
    if (w.id.slice(3, 5) !== String(w.type)) issues.push({ level: 'error', message: `写作题 ${w.id} 的题型不一致` });
    if (w.type === 53 && !w.chart) issues.push({ level: 'error', message: `53 题 ${w.id} 缺少图表数据` });
  }
  for (const e of bundle.exams) {
    unique(e.id);
    for (const q of [...e.listening, ...e.reading]) {
      unique(`${e.id}/${q.id}`);
      checkChoice(`${e.id}/${q.id}`, q);
    }
    for (const q of e.listening) if (!q.script?.length) issues.push({ level: 'error', message: `${e.id}/${q.id} 听力题缺少脚本` });
    if (e.level === 'TOPIK I' && e.writing.length) issues.push({ level: 'error', message: `${e.id}：TOPIK I 没有写作` });
    for (const id of e.writing) if (!tasks.has(id)) issues.push({ level: 'error', message: `${e.id} 引用了不存在的写作题 ${id}` });
  }
  return issues;
}
