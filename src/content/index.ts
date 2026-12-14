import type { ContentBundle, Item, Lesson, MockExam, Passage, Stage, StageId, WritingTask } from './schema';

// 构建时把 content/ 下的 JSON 打包进来。内容按阶段增长后可改为按阶段懒加载。
const one = import.meta.glob<unknown[]>('/content/*.json', { eager: true, import: 'default' });
const many = import.meta.glob<unknown[]>('/content/{words,grammar,lessons,passages,exams}/*.json', { eager: true, import: 'default' });

const pick = (prefix: string, src: Record<string, unknown[]>) =>
  Object.keys(src)
    .filter((k) => k.startsWith(prefix))
    .sort()
    .flatMap((k) => src[k]);

// 结构已在构建时由 scripts/validate-content.ts 校验，浏览器端不再重复解析
const bundle = {
  stages: one['/content/stages.json'],
  items: [...one['/content/hangul.json'], ...one['/content/rules.json'], ...pick('/content/words/', many), ...pick('/content/grammar/', many)],
  lessons: pick('/content/lessons/', many),
  passages: pick('/content/passages/', many),
  writing: one['/content/writing.json'] ?? [],
  exams: pick('/content/exams/', many),
} as ContentBundle;

export const stages: Stage[] = bundle.stages;
export const lessons: Lesson[] = bundle.lessons.map((l) => ({ ...l, grammar: l.grammar ?? [] }));
export const items: Item[] = bundle.items;

export const passages: Passage[] = bundle.passages;
export const writingTasks: WritingTask[] = bundle.writing;
export const exams: MockExam[] = bundle.exams.map((e) => ({ ...e, writing: e.writing ?? [] }));
export const getPassage = (id: string) => passages.find((p) => p.id === id);
export const getWritingTask = (id: string) => writingTasks.find((w) => w.id === id);
export const getExam = (id: string) => exams.find((e) => e.id === id);

const itemMap = new Map(items.map((i) => [i.id, i]));
const lessonMap = new Map(lessons.map((l) => [l.id, l]));

export function getItem(id: string): Item | undefined {
  return itemMap.get(id);
}

export function getLesson(id: string): Lesson | undefined {
  return lessonMap.get(id);
}

export function lessonsOf(stage: StageId): Lesson[] {
  return lessons.filter((l) => l.stage === stage);
}

/** 课程中全部条目（词/字母 + 语法） */
export function lessonItems(lesson: Lesson): Item[] {
  return [...lesson.items, ...lesson.grammar].map((id) => itemMap.get(id)).filter((i): i is Item => !!i);
}

/** 条目所在课程 */
const itemLesson = new Map<string, Lesson>();
for (const l of lessons) for (const id of [...l.items, ...l.grammar]) itemLesson.set(id, l);
export function lessonOfItem(id: string): Lesson | undefined {
  return itemLesson.get(id);
}

/** 条目在卡片正面显示的韩文 */
export function itemFront(item: Item): string {
  switch (item.kind) {
    case 'hangul':
      return item.ko;
    case 'word':
      return item.ko;
    case 'grammar':
      return item.pattern;
    case 'rule':
      return item.ko;
  }
}

/** 条目的中文释义 */
export function itemMeaning(item: Item): string {
  switch (item.kind) {
    case 'hangul':
      return item.roman;
    case 'word':
      return item.zh;
    case 'grammar':
      return item.title;
    case 'rule':
      return item.zh;
  }
}

/** 用于发音的文本 */
export function itemSpeech(item: Item): string {
  switch (item.kind) {
    case 'hangul':
      return item.sample;
    case 'word':
      return item.ko;
    case 'grammar':
      return item.examples[0].ko;
    case 'rule':
      return item.examples[0].written;
  }
}
