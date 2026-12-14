/**
 * 韩语学习站后端（Cloudflare Worker）
 * - /api/health            状态
 * - /api/ai/grade  POST    TOPIK 写作批改（Anthropic Claude API）
 * - /api/ai/chat   POST    AI 情景会话陪练
 * - /api/sync/push POST    上传变更记录（后写者胜）
 * - /api/sync/pull GET     拉取 since 之后的变更
 * - /api/backup    GET     全部记录
 * 所有 /api/* 需要 Authorization: Bearer <APP_TOKEN>（health 除外）。
 */
import {
  chatSystem,
  extractJson,
  GRADE_SYSTEM,
  gradePrompt,
  normalizeGrade,
  todayKey,
  validRecord,
  type ChatRequest,
  type GradeRequest,
  type GradeResult,
  type SyncRecord,
} from './logic';

interface D1Result<T> {
  results: T[];
}
interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  all<T>(): Promise<D1Result<T>>;
  first<T>(): Promise<T | null>;
  run(): Promise<unknown>;
}
interface D1Database {
  prepare(sql: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<unknown[]>;
}

export interface Env {
  DB?: D1Database;
  APP_TOKEN: string;
  ANTHROPIC_API_KEY?: string;
  MODEL?: string;
  ALLOWED_ORIGIN?: string;
  AI_DAILY_LIMIT?: string;
}

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers } });

function cors(env: Env, req: Request): Record<string, string> {
  const origin = req.headers.get('Origin') ?? '';
  const allowed = env.ALLOWED_ORIGIN ? env.ALLOWED_ORIGIN.split(',').map((s) => s.trim()) : [];
  const allow = allowed.length === 0 || allowed.includes(origin) ? origin || '*' : allowed[0];
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function authorized(env: Env, req: Request): boolean {
  const got = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const want = env.APP_TOKEN ?? '';
  if (!want || got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= got.charCodeAt(i) ^ want.charCodeAt(i);
  return diff === 0;
}

async function claude(env: Env, system: string, messages: { role: 'user' | 'assistant'; content: string }[], maxTokens: number): Promise<string> {
  if (!env.ANTHROPIC_API_KEY) throw new HttpError(503, '后端没有配置 ANTHROPIC_API_KEY');
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: env.MODEL || 'claude-sonnet-5-5', max_tokens: maxTokens, system, messages }),
  });
  if (!res.ok) throw new HttpError(502, `模型接口错误 ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const body = (await res.json()) as { content: { type: string; text?: string }[] };
  return body.content.filter((c) => c.type === 'text').map((c) => c.text ?? '').join('');
}

class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** 每日 AI 调用上限，控制费用 */
async function countAiCall(env: Env) {
  if (!env.DB) return;
  const limit = Number(env.AI_DAILY_LIMIT ?? 50);
  const day = todayKey();
  const row = await env.DB.prepare('SELECT count FROM usage WHERE day = ?').bind(day).first<{ count: number }>();
  if ((row?.count ?? 0) >= limit) throw new HttpError(429, `今天的 AI 调用次数已达上限（${limit}）`);
  await env.DB.prepare('INSERT INTO usage (day, count) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET count = count + 1').bind(day).run();
}

async function handle(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname;

  if (path === '/api/health') return json({ ok: true, ai: !!env.ANTHROPIC_API_KEY, sync: !!env.DB });
  if (!authorized(env, req)) return json({ error: 'unauthorized' }, 401);

  if (path === '/api/ai/grade' && req.method === 'POST') {
    const g = (await req.json()) as GradeRequest;
    if (!g?.answer || typeof g.answer !== 'string' || g.answer.length > 5000) throw new HttpError(400, '答案为空或过长');
    await countAiCall(env);
    const text = await claude(env, GRADE_SYSTEM, [{ role: 'user', content: gradePrompt(g) }], 2000);
    return json(normalizeGrade(extractJson<Partial<GradeResult>>(text), g.points));
  }

  if (path === '/api/ai/chat' && req.method === 'POST') {
    const c = (await req.json()) as ChatRequest;
    const messages = (c.messages ?? []).filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string').slice(-20);
    if (!messages.length || messages[0].role !== 'user') throw new HttpError(400, '对话需要以用户消息开始');
    await countAiCall(env);
    const reply = await claude(env, chatSystem(c), messages, 600);
    return json({ reply });
  }

  if (!env.DB) throw new HttpError(503, '后端没有绑定 D1 数据库，同步不可用');

  if (path === '/api/sync/push' && req.method === 'POST') {
    const body = (await req.json()) as { deviceId?: string; records?: SyncRecord[] };
    const records = (body.records ?? []).filter(validRecord).slice(0, 5000);
    const now = Date.now();
    const stmt = env.DB.prepare(
      `INSERT INTO records (tbl, key, data, ts, server_ts, device) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(tbl, key) DO UPDATE SET data = excluded.data, ts = excluded.ts, server_ts = excluded.server_ts, device = excluded.device
       WHERE excluded.ts >= records.ts`,
    );
    for (let i = 0; i < records.length; i += 100) {
      await env.DB.batch(records.slice(i, i + 100).map((r) => stmt.bind(r.tbl, r.key, JSON.stringify(r.data), r.ts, now, String(body.deviceId ?? ''))));
    }
    return json({ serverTime: now, accepted: records.length });
  }

  if (path === '/api/sync/pull' && req.method === 'GET') {
    const since = Number(url.searchParams.get('since') ?? 0) || 0;
    const { results } = await env.DB.prepare('SELECT tbl, key, data, ts, server_ts FROM records WHERE server_ts > ? ORDER BY server_ts LIMIT 20000')
      .bind(since)
      .all<{ tbl: string; key: string; data: string; ts: number; server_ts: number }>();
    const serverTime = results.length ? results[results.length - 1].server_ts : since;
    return json({ serverTime, records: results.map((r) => ({ tbl: r.tbl, key: r.key, data: JSON.parse(r.data), ts: r.ts })) });
  }

  if (path === '/api/backup' && req.method === 'GET') {
    const { results } = await env.DB.prepare('SELECT tbl, key, data, ts FROM records').all<{ tbl: string; key: string; data: string; ts: number }>();
    return json({ exportedAt: new Date().toISOString(), records: results.map((r) => ({ ...r, data: JSON.parse(r.data) })) });
  }

  return json({ error: 'not found' }, 404);
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const headers = cors(env, req);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    try {
      const res = await handle(req, env);
      for (const [k, v] of Object.entries(headers)) res.headers.set(k, v);
      return res;
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      return json({ error: e instanceof Error ? e.message : 'error' }, status, headers);
    }
  },
};
