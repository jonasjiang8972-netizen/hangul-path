/**
 * 可选：部署到 Cloudflare Workers + D1 的后端。
 * 本地使用请直接运行 server/（npm run server），不需要 Cloudflare。
 */
import { handleApi, type Store } from '../../backend/core';
import { validRecord, type SyncRecord } from '../../backend/logic';

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  all<T>(): Promise<{ results: T[] }>;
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

class D1Store implements Store {
  constructor(private db: D1Database) {}
  async push(device: string, records: SyncRecord[], now: number) {
    const ok = records.filter(validRecord);
    const stmt = this.db.prepare(
      `INSERT INTO records (tbl, key, data, ts, server_ts, device) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(tbl, key) DO UPDATE SET data = excluded.data, ts = excluded.ts, server_ts = excluded.server_ts, device = excluded.device
       WHERE excluded.ts >= records.ts`,
    );
    for (let i = 0; i < ok.length; i += 100) await this.db.batch(ok.slice(i, i + 100).map((r) => stmt.bind(r.tbl, r.key, JSON.stringify(r.data), r.ts, now, device)));
    return ok.length;
  }
  async pull(since: number) {
    const { results } = await this.db
      .prepare('SELECT tbl, key, data, ts, server_ts FROM records WHERE server_ts > ? ORDER BY server_ts LIMIT 20000')
      .bind(since)
      .all<{ tbl: string; key: string; data: string; ts: number; server_ts: number }>();
    return { serverTime: results.length ? results[results.length - 1].server_ts : since, records: results.map((r) => ({ tbl: r.tbl, key: r.key, data: JSON.parse(r.data), ts: r.ts })) };
  }
  async all() {
    const { results } = await this.db.prepare('SELECT tbl, key, data, ts FROM records').all<{ tbl: string; key: string; data: string; ts: number }>();
    return results.map((r) => ({ ...r, data: JSON.parse(r.data) }));
  }
  async countAi(day: string, limit: number) {
    const row = await this.db.prepare('SELECT count FROM usage WHERE day = ?').bind(day).first<{ count: number }>();
    if ((row?.count ?? 0) >= limit) return false;
    await this.db.prepare('INSERT INTO usage (day, count) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET count = count + 1').bind(day).run();
    return true;
  }
}

export default {
  fetch(req: Request, env: Env): Promise<Response> {
    return handleApi(req, {
      appToken: env.APP_TOKEN,
      anthropicKey: env.ANTHROPIC_API_KEY,
      model: env.MODEL,
      allowedOrigin: env.ALLOWED_ORIGIN,
      aiDailyLimit: Number(env.AI_DAILY_LIMIT ?? 50),
      store: env.DB ? new D1Store(env.DB) : undefined,
    });
  },
};
