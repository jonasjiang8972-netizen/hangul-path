import { db, getSettings, saveSettings, type HangulDB } from './db';
import { ensureDeviceId, pullRecords, pushRecords, type SyncRecord } from './server';

/**
 * 多设备同步：每张表如何生成同步键与时间戳。
 * - 状态类（卡片、进度、出关…）：后写者胜
 * - 日志类（复习日志、作答、模考、作文）：按键去重追加
 * - 学习日：各计数取最大值
 */
type Row = Record<string, unknown>;
interface TableSpec {
  key: (r: Row) => string;
  ts: (r: Row) => number;
  mode: 'lww' | 'append' | 'max';
}

export const SYNC_SPECS: Record<string, TableSpec> = {
  cards: { key: (r) => String(r.id), ts: (r) => Number(r.updatedAt), mode: 'lww' },
  lessonProgress: { key: (r) => String(r.lessonId), ts: (r) => Number(r.updatedAt), mode: 'lww' },
  gates: { key: (r) => String(r.stage), ts: (r) => Number(r.updatedAt), mode: 'lww' },
  passageProgress: { key: (r) => String(r.passageId), ts: (r) => Number(r.updatedAt), mode: 'lww' },
  mistakes: { key: (r) => String(r.itemId), ts: (r) => Number(r.lastWrongAt), mode: 'lww' },
  reviewLogs: { key: (r) => `${r.cardId}@${r.reviewedAt}`, ts: (r) => Number(r.reviewedAt), mode: 'append' },
  attempts: { key: (r) => `${r.itemId}@${r.createdAt}@${r.type}`, ts: (r) => Number(r.createdAt), mode: 'append' },
  examResults: { key: (r) => `${r.examId}@${r.takenAt}`, ts: (r) => Number(r.takenAt), mode: 'append' },
  writings: { key: (r) => `${r.taskId}@${r.createdAt}`, ts: (r) => Number(r.createdAt), mode: 'append' },
  studyDays: { key: (r) => String(r.date), ts: () => Date.now(), mode: 'max' },
};

const strip = (r: Row) => {
  const { id, ...rest } = r;
  return typeof id === 'number' ? rest : r;
};

/** 收集本机自 since（本机时间）以来变化的记录；学习日取最近 60 天全部 */
export async function collectChanges(since: number, database: HangulDB = db): Promise<SyncRecord[]> {
  const out: SyncRecord[] = [];
  const recent = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10);
  for (const [tbl, spec] of Object.entries(SYNC_SPECS)) {
    const rows = (await database.table(tbl).toArray()) as Row[];
    for (const r of rows) {
      if (spec.mode === 'max' ? String(r.date) < recent : spec.ts(r) <= since) continue;
      out.push({ tbl, key: spec.key(r), data: strip(r), ts: spec.ts(r) });
    }
  }
  return out;
}

/** 把拉取到的记录合并进本机 */
export async function applyRemote(records: SyncRecord[], database: HangulDB = db): Promise<number> {
  let changed = 0;
  const byTable = new Map<string, SyncRecord[]>();
  for (const r of records) if (SYNC_SPECS[r.tbl]) byTable.set(r.tbl, [...(byTable.get(r.tbl) ?? []), r]);
  for (const [tbl, list] of byTable) {
    const spec = SYNC_SPECS[tbl];
    const table = database.table(tbl);
    await database.transaction('rw', table, async () => {
      const local = (await table.toArray()) as Row[];
      const index = new Map(local.map((r) => [spec.key(r), r]));
      for (const rec of list) {
        const mine = index.get(rec.key);
        const data = rec.data as Row;
        if (spec.mode === 'append') {
          if (!mine) {
            await table.add(strip(data));
            changed++;
          }
        } else if (spec.mode === 'lww') {
          if (!mine || rec.ts > spec.ts(mine)) {
            await table.put(data);
            changed++;
          }
        } else {
          const merged: Row = { ...data };
          if (mine) for (const k of ['reviews', 'newItems', 'lessons', 'seconds']) merged[k] = Math.max(Number(mine[k] ?? 0), Number(data[k] ?? 0));
          await table.put(merged);
          changed++;
        }
      }
    });
  }
  return changed;
}

/** 推送本机变化，再拉取其他设备的变化 */
export async function syncNow(database: HangulDB = db): Promise<{ pushed: number; pulled: number }> {
  const s = await getSettings(database);
  const deviceId = await ensureDeviceId(database);
  const started = Date.now();
  const changes = await collectChanges(s.lastPushAt, database);
  if (changes.length) {
    for (let i = 0; i < changes.length; i += 2000) await pushRecords(deviceId, changes.slice(i, i + 2000), database);
  }
  const { serverTime, records } = await pullRecords(s.lastSyncAt, database);
  const pulled = await applyRemote(records, database);
  await saveSettings({ lastSyncAt: serverTime, lastPushAt: started }, database);
  return { pushed: changes.length, pulled };
}
