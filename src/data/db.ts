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

/** L0/L1 出关测成绩（L2 起由模考成绩判定） */
export interface GateRecord {
  stage: string;
  score: number;
  passedAt: number;
  updatedAt: number;
}

export interface ExamResultRecord {
  id?: number;
  examId: string;
  level: 'TOPIK I' | 'TOPIK II';
  listening: number; // 换算为 100 分制
  reading: number;
  writing: number | null; // TOPIK II 写作（满分 100），未评分为 null
  total: number;
  answers: Record<string, number>;
  takenAt: number;
}

export interface WritingRecord {
  id?: number;
  taskId: string;
  text: string;
  chars: number;
  score: number | null;
  feedback?: unknown;
  source: 'practice' | 'exam';
  createdAt: number;
}

export interface PassageProgressRecord {
  passageId: string;
  correct: number;
  total: number;
  updatedAt: number;
}

export interface Settings {
  key: 'main';
  retention: number;
  dailyReviewLimit: number;
  backlogPauseNew: number;
  speechRate: number;
  speechVoice: string;
  showRoman: boolean;
  unlockAll: boolean;
  /** 可选后端（Cloudflare Worker）地址与访问令牌 */
  serverUrl: string;
  serverToken: string;
  deviceId: string;
  /** 上次拉取时服务器返回的时间（服务器时钟） */
  lastSyncAt: number;
  /** 上次推送时的本机时间 */
  lastPushAt: number;
}

export const DEFAULT_SETTINGS: Settings = {
  key: 'main',
  retention: 0.9,
  dailyReviewLimit: 150,
  backlogPauseNew: 100,
  speechRate: 0.9,
  speechVoice: '',
  showRoman: true,
  unlockAll: false,
  serverUrl: '',
  serverToken: '',
  deviceId: '',
  lastSyncAt: 0,
  lastPushAt: 0,
};

export class HangulDB extends Dexie {
  cards!: EntityTable<CardRecord, 'id'>;
  reviewLogs!: EntityTable<ReviewLogRecord, 'id'>;
  attempts!: EntityTable<AttemptRecord, 'id'>;
  mistakes!: EntityTable<MistakeRecord, 'itemId'>;
  lessonProgress!: EntityTable<LessonProgressRecord, 'lessonId'>;
  studyDays!: EntityTable<StudyDayRecord, 'date'>;
  settings!: EntityTable<Settings, 'key'>;
  gates!: EntityTable<GateRecord, 'stage'>;
  examResults!: EntityTable<ExamResultRecord, 'id'>;
  writings!: EntityTable<WritingRecord, 'id'>;
  passageProgress!: EntityTable<PassageProgressRecord, 'passageId'>;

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
    this.version(2).stores({
      gates: 'stage',
      examResults: '++id, examId, takenAt',
      writings: '++id, taskId, createdAt',
      passageProgress: 'passageId',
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
