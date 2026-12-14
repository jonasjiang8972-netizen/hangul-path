import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import type { Store } from '../backend/core';
import { validRecord, type SyncRecord } from '../backend/logic';

const SCHEMA = join(dirname(fileURLToPath(import.meta.url)), '..', 'backend', 'schema.sql');

/** 本地 SQLite 存储（Node 内置 node:sqlite，无需安装数据库） */
export class SqliteStore implements Store {
  readonly db: DatabaseSync;

  constructor(file: string) {
    if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
    this.db.exec(readFileSync(SCHEMA, 'utf8'));
  }

  async push(device: string, records: SyncRecord[], now: number): Promise<number> {
    const stmt = this.db.prepare(
      `INSERT INTO records (tbl, key, data, ts, server_ts, device) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(tbl, key) DO UPDATE SET data = excluded.data, ts = excluded.ts, server_ts = excluded.server_ts, device = excluded.device
       WHERE excluded.ts >= records.ts`,
    );
    let n = 0;
    this.db.exec('BEGIN');
    try {
      for (const r of records) {
        if (!validRecord(r)) continue;
        const res = stmt.run(r.tbl, r.key, JSON.stringify(r.data), r.ts, now, device);
        n += Number(res.changes);
      }
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
    return n;
  }

  async pull(since: number) {
    const rows = this.db
      .prepare('SELECT tbl, key, data, ts, server_ts FROM records WHERE server_ts > ? ORDER BY server_ts')
      .all(since) as { tbl: string; key: string; data: string; ts: number; server_ts: number }[];
    return {
      serverTime: rows.length ? rows[rows.length - 1].server_ts : since,
      records: rows.map((r) => ({ tbl: r.tbl, key: r.key, data: JSON.parse(r.data), ts: r.ts })),
    };
  }

  async all() {
    const rows = this.db.prepare('SELECT tbl, key, data, ts FROM records').all() as { tbl: string; key: string; data: string; ts: number }[];
    return rows.map((r) => ({ ...r, data: JSON.parse(r.data) }));
  }

  async countAi(day: string, limit: number): Promise<boolean> {
    const row = this.db.prepare('SELECT count FROM usage WHERE day = ?').get(day) as { count: number } | undefined;
    if ((row?.count ?? 0) >= limit) return false;
    this.db.prepare('INSERT INTO usage (day, count) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET count = count + 1').run(day);
    return true;
  }

  stats() {
    const row = this.db.prepare('SELECT COUNT(*) AS n, MAX(server_ts) AS last FROM records').get() as { n: number; last: number | null };
    return { records: row.n, lastSync: row.last };
  }

  close() {
    this.db.close();
  }
}
