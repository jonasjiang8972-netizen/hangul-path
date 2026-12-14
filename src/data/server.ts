import type { WritingTask } from '../content/schema';
import { getSettings, saveSettings, type HangulDB, db } from './db';

/** 与 worker/ 后端的接口约定（两端共用） */
export interface GradeResult {
  score: number;
  maxScore: number;
  content: string;
  structure: string;
  language: string;
  corrections: { original: string; revised: string; reason: string }[];
  summary: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export class ServerError extends Error {}

/** 只要填了令牌即视为已配置；地址留空表示与网站同源（本地一体化服务） */
export async function serverConfigured(database: HangulDB = db): Promise<boolean> {
  const s = await getSettings(database);
  return !!s.serverToken;
}

function apiBase(serverUrl: string): string {
  return serverUrl.replace(/\/$/, '');
}

async function call<T>(path: string, init: RequestInit = {}, database: HangulDB = db): Promise<T> {
  const s = await getSettings(database);
  if (!s.serverToken) throw new ServerError('还没有配置访问令牌（我的 → 后端服务）。');
  let res: Response;
  try {
    res = await fetch(`${apiBase(s.serverUrl)}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.serverToken}`, ...init.headers },
    });
  } catch {
    throw new ServerError('无法连接后端，请检查网络和地址。');
  }
  if (res.status === 401) throw new ServerError('令牌不正确。');
  if (!res.ok) throw new ServerError(`后端返回错误（${res.status}）：${await res.text().catch(() => '')}`);
  return (await res.json()) as T;
}

export async function health(database: HangulDB = db) {
  const s = await getSettings(database);
  let res: Response;
  try {
    res = await fetch(`${apiBase(s.serverUrl)}/api/health`);
  } catch {
    throw new ServerError('无法连接后端，请检查地址，或确认本地服务（npm run server）已启动。');
  }
  if (!res.ok) throw new ServerError(`没有找到后端（${res.status}）。如果网站不是由本地服务提供的，请填写后端地址。`);
  const h = (await res.json()) as { ok: boolean; ai: boolean; sync: boolean };
  if (s.serverToken) await call('/api/auth', {}, database); // 顺便验证令牌
  return h;
}

export function gradeWriting(task: WritingTask, text: string, database: HangulDB = db) {
  return call<GradeResult>(
    '/api/ai/grade',
    {
      method: 'POST',
      body: JSON.stringify({
        taskId: task.id,
        type: task.type,
        instruction: task.instruction,
        material: task.material,
        chart: task.chart,
        minChars: task.minChars,
        maxChars: task.maxChars,
        points: task.points,
        rubric: task.rubric,
        model: task.model,
        answer: text,
      }),
    },
    database,
  );
}

export function chat(messages: ChatMessage[], context: { stage: string; topic: string; words: string[]; grammar: string[] }, database: HangulDB = db) {
  return call<{ reply: string }>('/api/ai/chat', { method: 'POST', body: JSON.stringify({ messages, ...context }) }, database);
}

export interface SyncRecord {
  tbl: string;
  key: string;
  data: unknown;
  ts: number;
}

export function pushRecords(deviceId: string, records: SyncRecord[], database: HangulDB = db) {
  return call<{ serverTime: number; accepted: number }>('/api/sync/push', { method: 'POST', body: JSON.stringify({ deviceId, records }) }, database);
}

export function pullRecords(since: number, database: HangulDB = db) {
  return call<{ serverTime: number; records: SyncRecord[] }>(`/api/sync/pull?since=${since}`, {}, database);
}

export async function ensureDeviceId(database: HangulDB = db): Promise<string> {
  const s = await getSettings(database);
  if (s.deviceId) return s.deviceId;
  const id = crypto.randomUUID();
  await saveSettings({ deviceId: id }, database);
  return id;
}
