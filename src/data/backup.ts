import { db, type HangulDB } from './db';

export const BACKUP_SCHEMA = 1;

export const TABLES = ['cards', 'reviewLogs', 'attempts', 'mistakes', 'lessonProgress', 'studyDays', 'settings', 'gates', 'examResults', 'writings', 'passageProgress'] as const;
type TableName = (typeof TABLES)[number];

export interface Backup {
  app: 'hangul-path';
  schema: number;
  exportedAt: string;
  tables: Record<TableName, unknown[]>;
}

export async function exportAll(database: HangulDB = db): Promise<Backup> {
  const tables = {} as Record<TableName, unknown[]>;
  for (const name of TABLES) tables[name] = await database.table(name).toArray();
  return { app: 'hangul-path', schema: BACKUP_SCHEMA, exportedAt: new Date().toISOString(), tables };
}

/** 用备份整体替换本地数据 */
export async function importAll(data: unknown, database: HangulDB = db): Promise<number> {
  const b = data as Partial<Backup>;
  if (!b || b.app !== 'hangul-path' || typeof b.tables !== 'object' || !b.tables) {
    throw new Error('不是韩语学习站的备份文件');
  }
  if ((b.schema ?? 0) > BACKUP_SCHEMA) throw new Error('备份来自更新的版本，请先更新应用');
  let rows = 0;
  await database.transaction('rw', TABLES.map((t) => database.table(t)), async () => {
    for (const name of TABLES) {
      const list = b.tables![name];
      // 同步用的服务器设置保留在本机，不被备份覆盖
      if (name === 'settings') {
        const local = await database.table('settings').get('main');
        await database.table('settings').clear();
        if (Array.isArray(list) && list.length) {
          const [s] = list as Record<string, unknown>[];
          await database.table('settings').put({ ...s, serverUrl: local?.serverUrl ?? '', serverToken: local?.serverToken ?? '', deviceId: local?.deviceId ?? '' });
          rows++;
        }
        continue;
      }
      await database.table(name).clear();
      if (Array.isArray(list) && list.length) {
        await database.table(name).bulkAdd(list);
        rows += list.length;
      }
    }
  });
  return rows;
}

export async function resetAll(database: HangulDB = db) {
  await database.transaction('rw', TABLES.map((t) => database.table(t)), async () => {
    for (const name of TABLES) await database.table(name).clear();
  });
}

export function downloadJson(data: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
