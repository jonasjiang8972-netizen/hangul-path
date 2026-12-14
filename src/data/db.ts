import Dexie, { type EntityTable } from 'dexie';

export type Direction = 'recognize' | 'produce';

/** 一张复习卡。日期全部存毫秒时间戳，便于建索引和导出。 */
export interface CardRecord {
  id: string; // `${itemId}:${direction}`
  itemId: string;
  direction: Direction;
  due: number;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number; // ts-fsrs State
  last_review?: number;
  updatedAt: number;
}

export interface ReviewLogRecord {
  id?: number;
  cardId: string;
  rating: number;
  reviewedAt: number;
  durationMs: number;
  stateBefore: number;
  stabilityAfter: number;
}

export interface AttemptRecord {
  id?: number;
  itemId: string;
  type: string;
  correct: boolean;
  source: 'practice' | 'quiz' | 'mistakes' | 'exam';
  answer: string;
  createdAt: number;
}

export interface MistakeRecord {
  itemId: string;
  wrong: number;
  streak: number; // 连续答对次数，达到 3 移出错题本
  lastWrongAt: number;
}

export interface LessonProgressRecord {
  lessonId: string;
  status: 'in-progress' | 'done';
  step: number;
  bestQuiz: number;
  completedAt?: number;
  updatedAt: number;
}

export interface StudyDayRecord {
  date: string; // YYYY-MM-DD，本地时区
  reviews: number;
  newItems: number;
  lessons: number;
  seconds: number;
}

export interface Settings {
  key: 'main';
  retention: number;
  dailyReviewLimit: number;
  backlogPauseNew: number;
  speechRate: number;
  showRoman: boolean;
  unlockAll: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  key: 'main',
  retention: 0.9,
  dailyReviewLimit: 150,
  backlogPauseNew: 100,
  speechRate: 0.9,
  showRoman: true,
  unlockAll: false,
};

export class HangulDB extends Dexie {
  cards!: EntityTable<CardRecord, 'id'>;
  reviewLogs!: EntityTable<ReviewLogRecord, 'id'>;
  attempts!: EntityTable<AttemptRecord, 'id'>;
  mistakes!: EntityTable<MistakeRecord, 'itemId'>;
  lessonProgress!: EntityTable<LessonProgressRecord, 'lessonId'>;
  studyDays!: EntityTable<StudyDayRecord, 'date'>;
  settings!: EntityTable<Settings, 'key'>;

  constructor(name = 'hangul-path') {
    super(name);
    this.version(1).stores({
      cards: 'id, due, itemId, state',
      reviewLogs: '++id, cardId, reviewedAt',
      attempts: '++id, itemId, createdAt',
      mistakes: 'itemId, lastWrongAt',
      lessonProgress: 'lessonId, status',
      studyDays: 'date',
      settings: 'key',
    });
  }
}

export const db = new HangulDB();

export async function getSettings(database: HangulDB = db): Promise<Settings> {
  return { ...DEFAULT_SETTINGS, ...(await database.settings.get('main')) };
}

export async function saveSettings(patch: Partial<Omit<Settings, 'key'>>, database: HangulDB = db): Promise<void> {
  const current = await getSettings(database);
  await database.settings.put({ ...current, ...patch, key: 'main' });
}
