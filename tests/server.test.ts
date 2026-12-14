import 'fake-indexeddb/auto';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AddressInfo } from 'node:net';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SqliteStore } from '../server/sqlite-store';
import { createApp } from '../server/index';
import { handleApi } from '../backend/core';
import { HangulDB, saveSettings } from '../src/data/db';
import { completeLesson } from '../src/data/repo';
import { syncNow } from '../src/data/sync';
import { ContentBundle } from '../src/content/schema';
import { loadRawContent } from '../scripts/load-content';

const TOKEN = 'test-token-123';

describe('本地 SQLite 存储', () => {
  it('后写者胜、按 server_ts 拉取、AI 次数上限', async () => {
    const s = new SqliteStore(':memory:');
    expect(await s.push('a', [{ tbl: 'cards', key: 'x', data: { v: 1 }, ts: 10 }], 100)).toBe(1);
    expect(await s.push('b', [{ tbl: 'cards', key: 'x', data: { v: 0 }, ts: 5 }], 200)).toBe(0); // 旧数据不覆盖
    expect(await s.push('b', [{ tbl: 'settings', key: 'main', data: {}, ts: 9 }], 200)).toBe(0); // 不允许的表
    const p = await s.pull(0);
    expect(p.records).toEqual([{ tbl: 'cards', key: 'x', data: { v: 1 }, ts: 10 }]);
    expect(p.serverTime).toBe(100);
    expect((await s.pull(100)).records).toEqual([]);
    expect(await s.countAi('2026-12-14', 2)).toBe(true);
    expect(await s.countAi('2026-12-14', 2)).toBe(true);
    expect(await s.countAi('2026-12-14', 2)).toBe(false);
    s.close();
  });
});

describe('API', () => {
  const store = new SqliteStore(':memory:');
  const cfg = { appToken: TOKEN, store };
  const req = (path: string, init: RequestInit = {}, token = TOKEN) =>
    handleApi(new Request(`http://local${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } }), cfg);

  it('health 不需要令牌，其余需要', async () => {
    const h = await handleApi(new Request('http://local/api/health'), cfg);
    expect(await h.json()).toEqual({ ok: true, ai: false, sync: true });
    expect((await req('/api/auth', {}, 'wrong')).status).toBe(401);
    expect((await req('/api/auth')).status).toBe(200);
  });

  it('未配置 AI Key 时 AI 接口返回 503', async () => {
    const r = await req('/api/ai/chat', { method: 'POST', body: JSON.stringify({ messages: [{ role: 'user', content: '안녕' }], stage: 'L1', topic: 't', words: [], grammar: [] }) });
    expect(r.status).toBe(503);
  });

  it('AI 批改调用模型并规范分数', async () => {
    const fake = vi.fn(async () => new Response(JSON.stringify({ content: [{ type: 'text', text: '{"score": 99, "summary": "好", "corrections": [{"original":"a","revised":"b","reason":"c"}]}' }] })));
    const r = await handleApi(
      new Request('http://local/api/ai/grade', {
        method: 'POST',
        headers: { Authorization: `Bearer ${TOKEN}` },
        body: JSON.stringify({ taskId: 'wt-54-01', type: 54, instruction: '', material: '', points: 50, rubric: [], model: '', answer: '테스트' }),
      }),
      { ...cfg, anthropicKey: 'k', fetch: fake as unknown as typeof fetch },
    );
    const g = await r.json();
    expect(g.score).toBe(50);
    expect(g.corrections).toHaveLength(1);
    expect(fake).toHaveBeenCalledOnce();
  });

  it('坏的 JSON 返回 400', async () => {
    expect((await req('/api/sync/push', { method: 'POST', body: '{' })).status).toBe(400);
  });
});

describe('本地一体化服务（HTTP）', () => {
  let base = '';
  let dir = '';
  let server: ReturnType<typeof createApp>;
  let store: SqliteStore;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'hp-'));
    const dist = join(dir, 'dist');
    mkdirSync(join(dist, 'assets'), { recursive: true });
    writeFileSync(join(dist, 'index.html'), '<!doctype html><title>hp</title>');
    writeFileSync(join(dist, 'assets', 'a.js'), 'console.log(1)');
    store = new SqliteStore(join(dir, 'db', 'test.db'));
    server = createApp({ appToken: TOKEN, store }, dist);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(() => {
    server.close();
    store.close();
    rmSync(dir, { recursive: true, force: true });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('提供静态文件与单页应用回退，拒绝路径穿越', async () => {
    expect((await fetch(`${base}/assets/a.js`)).headers.get('content-type')).toContain('javascript');
    expect(await (await fetch(`${base}/lesson/L1-01`)).text()).toContain('<title>hp</title>');
    const r = await fetch(`${base}/..%2f..%2fetc%2fpasswd`);
    expect([200, 403]).toContain(r.status);
    expect(await r.text()).not.toContain('root:');
  });

  it('两台设备通过本地服务与 SQLite 同步', async () => {
    const bundle = ContentBundle.parse(loadRawContent());
    const lesson = bundle.lessons.find((l) => l.id === 'L2-01')!;
    const its = [...lesson.items, ...lesson.grammar].map((id) => bundle.items.find((i) => i.id === id)!);
    const a = new HangulDB('srv-a');
    const b = new HangulDB('srv-b');
    for (const d of [a, b]) await saveSettings({ serverUrl: base, serverToken: TOKEN }, d);
    await completeLesson(lesson, its, 1, a);
    const n = await a.cards.count();
    expect(n).toBeGreaterThan(0);
    await syncNow(a);
    const r = await syncNow(b);
    expect(r.pulled).toBeGreaterThan(0);
    expect(await b.cards.count()).toBe(n);
    expect(store.stats().records).toBeGreaterThan(0);
  });
});
