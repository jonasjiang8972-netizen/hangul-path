import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ContentBundle } from '../src/content/schema';

export const CONTENT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'content');

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function readDir(sub: string): unknown[] {
  const dir = join(CONTENT_DIR, sub);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .flatMap((f) => readJson(join(dir, f)) as unknown[]);
}

/** 在 Node 中读取全部内容（与浏览器端 src/content/index.ts 的组装方式一致） */
export function loadRawContent(): ContentBundle {
  return {
    stages: readJson(join(CONTENT_DIR, 'stages.json')),
    items: [
      ...(readJson(join(CONTENT_DIR, 'hangul.json')) as unknown[]),
      ...(readJson(join(CONTENT_DIR, 'rules.json')) as unknown[]),
      ...readDir('words'),
      ...readDir('grammar'),
    ],
    lessons: readDir('lessons'),
    passages: readDir('passages'),
    writing: existsSync(join(CONTENT_DIR, 'writing.json')) ? readJson(join(CONTENT_DIR, 'writing.json')) : [],
    exams: readDir('exams'),
  } as ContentBundle;
}
