/**
 * 后端 API 的共用部分：路由、鉴权、CORS、AI 调用。
 * 存储通过 Store 接口注入：本地 SQLite（server/）或 Cloudflare D1（worker/）。
 * 只使用标准 Request / Response，Node 与 Worker 都能运行。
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

export interface Store {
  /** 写入记录（后写者胜），返回接受的条数 */
  push(device: string, records: SyncRecord[], now: number): Promise<number>;
  /** 读取 server_ts > since 的记录 */
  pull(since: number): Promise<{ serverTime: number; records: SyncRecord[] }>;
  all(): Promise<SyncRecord[]>;
  /** 记一次 AI 调用；超过当日上限返回 false */
  countAi(day: string, limit: number): Promise<boolean>;
}

export interface Config {
  appToken: string;
  anthropicKey?: string;
  model?: string;
  allowedOrigin?: string;
  aiDailyLimit?: number;
  store?: Store;
  /** 测试时可注入 fetch */
  fetch?: typeof fetch;
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });

export function corsHeaders(cfg: Config, req: Request): Record<string, string> {
  const origin = req.headers.get('Origin') ?? '';
  const allowed = cfg.allowedOrigin ? cfg.allowedOrigin.split(',').map((s) => s.trim()).filter(Boolean) : [];
  const allow = allowed.length === 0 || allowed.includes(origin) ? origin || '*' : allowed[0];
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function authorized(cfg: Config, req: Request): boolean {
  const got = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const want = cfg.appToken ?? '';
  if (!want || got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= got.charCodeAt(i) ^ want.charCodeAt(i);
  return diff === 0;
}

async function claude(cfg: Config, system: string, messages: { role: 'user' | 'assistant'; content: string }[], maxTokens: number): Promise<string> {
  if (!cfg.anthropicKey) throw new HttpError(503, '后端没有配置 ANTHROPIC_API_KEY，AI 功能不可用');
  const res = await (cfg.fetch ?? fetch)('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': cfg.anthropicKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: cfg.model || 'claude-sonnet-5-5', max_tokens: maxTokens, system, messages }),
  });
  if (!res.ok) throw new HttpError(502, `模型接口错误 ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const body = (await res.json()) as { content: { type: string; text?: string }[] };
  return body.content.filter((c) => c.type === 'text').map((c) => c.text ?? '').join('');
}

async function countAi(cfg: Config) {
  if (!cfg.store) return;
  const limit = cfg.aiDailyLimit ?? 50;
  if (!(await cfg.store.countAi(todayKey(), limit))) throw new HttpError(429, `今天的 AI 调用次数已达上限（${limit}）`);
}

async function route(req: Request, cfg: Config): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname;

  if (path === '/api/health') return json({ ok: true, ai: !!cfg.anthropicKey, sync: !!cfg.store });
  if (!authorized(cfg, req)) return json({ error: 'unauthorized' }, 401);
  if (path === '/api/auth') return json({ ok: true });

  if (path === '/api/ai/grade' && req.method === 'POST') {
    const g = (await req.json()) as GradeRequest;
    if (!g?.answer || typeof g.answer !== 'string' || g.answer.length > 5000) throw new HttpError(400, '答案为空或过长');
    await countAi(cfg);
    const text = await claude(cfg, GRADE_SYSTEM, [{ role: 'user', content: gradePrompt(g) }], 2000);
    return json(normalizeGrade(extractJson<Partial<GradeResult>>(text), g.points));
  }

  if (path === '/api/ai/chat' && req.method === 'POST') {
    const c = (await req.json()) as ChatRequest;
    const messages = (c.messages ?? []).filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string').slice(-20);
    if (!messages.length || messages[0].role !== 'user') throw new HttpError(400, '对话需要以用户消息开始');
    await countAi(cfg);
    return json({ reply: await claude(cfg, chatSystem(c), messages, 600) });
  }

  const store = cfg.store;
  if (!store) throw new HttpError(503, '后端没有配置数据库，同步不可用');

  if (path === '/api/sync/push' && req.method === 'POST') {
    const body = (await req.json()) as { deviceId?: string; records?: SyncRecord[] };
    const records = (body.records ?? []).filter(validRecord).slice(0, 5000);
    const now = Date.now();
    const accepted = await store.push(String(body.deviceId ?? ''), records, now);
    return json({ serverTime: now, accepted });
  }

  if (path === '/api/sync/pull' && req.method === 'GET') {
    return json(await store.pull(Number(url.searchParams.get('since') ?? 0) || 0));
  }

  if (path === '/api/backup' && req.method === 'GET') {
    return json({ exportedAt: new Date().toISOString(), records: await store.all() });
  }

  return json({ error: 'not found' }, 404);
}

/** 处理一个 /api 请求（含 CORS 与错误处理） */
export async function handleApi(req: Request, cfg: Config): Promise<Response> {
  const headers = corsHeaders(cfg, req);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  let res: Response;
  try {
    res = await route(req, cfg);
  } catch (e) {
    res = json({ error: e instanceof Error ? e.message : 'error' }, e instanceof HttpError ? e.status : e instanceof SyntaxError ? 400 : 500);
  }
  for (const [k, v] of Object.entries(headers)) res.headers.set(k, v);
  return res;
}
