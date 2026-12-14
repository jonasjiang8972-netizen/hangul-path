/**
 * 本地一体化服务：网站（dist/）+ API + 本地 SQLite 数据库，一个进程即可运行。
 *
 *   npm run build   # 先构建前端
 *   npm run server  # 启动，默认 http://127.0.0.1:8787
 *
 * 配置（环境变量或项目根目录的 .env 文件）：
 *   APP_TOKEN          访问令牌（必填，启用 API）
 *   ANTHROPIC_API_KEY  可选，启用 AI 写作批改与 AI 陪练
 *   PORT=8787  HOST=127.0.0.1  DB_FILE=./data/hangul-path.db
 *   MODEL  AI_DAILY_LIMIT=50  ALLOWED_ORIGIN
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleApi, type Config } from '../backend/core';
import { SqliteStore } from './sqlite-store';

const ROOT = resolve(fileURLToPath(import.meta.url), '..', '..');
if (existsSync(join(ROOT, '.env'))) process.loadEnvFile(join(ROOT, '.env'));

const PORT = Number(process.env.PORT ?? 8787);
const HOST = process.env.HOST ?? '127.0.0.1';
const DIST = join(ROOT, 'dist');
const DB_FILE = resolve(ROOT, process.env.DB_FILE ?? 'data/hangul-path.db');

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

export function createApp(cfg: Config, dist = DIST) {
  return createServer(async (req: IncomingMessage, res: ServerResponse) => {
    try {
      const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
      if (url.pathname.startsWith('/api/')) return await api(req, res, url, cfg);
      serveStatic(url.pathname, res, dist);
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }).end(String(e));
    }
  });
}

async function api(req: IncomingMessage, res: ServerResponse, url: URL, cfg: Config) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > 10 * 1024 * 1024) {
      res.writeHead(413).end();
      return;
    }
    chunks.push(c as Buffer);
  }
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
  const body = ['GET', 'HEAD', 'OPTIONS'].includes(req.method ?? 'GET') ? undefined : Buffer.concat(chunks);
  const out = await handleApi(new Request(url, { method: req.method, headers, body }), cfg);
  res.writeHead(out.status, Object.fromEntries(out.headers));
  res.end(Buffer.from(await out.arrayBuffer()));
}

function serveStatic(pathname: string, res: ServerResponse, dist: string) {
  if (!existsSync(dist)) {
    res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' }).end('还没有构建前端，请先运行 npm run build');
    return;
  }
  const safe = normalize(decodeURIComponent(pathname)).replace(/^([/\\])+/, '');
  let file = resolve(dist, safe);
  if (!file.startsWith(dist + sep) && file !== dist) {
    res.writeHead(403).end();
    return;
  }
  // 单页应用：找不到的路径回退到 index.html
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(dist, 'index.html');
  const ext = extname(file);
  const immutable = file.includes(`${sep}assets${sep}`);
  res.writeHead(200, {
    'Content-Type': MIME[ext] ?? 'application/octet-stream',
    'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  });
  createReadStream(file).pipe(res);
}

// 直接运行时启动
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const token = process.env.APP_TOKEN ?? '';
  const store = new SqliteStore(DB_FILE);
  const app = createApp({
    appToken: token,
    anthropicKey: process.env.ANTHROPIC_API_KEY,
    model: process.env.MODEL,
    allowedOrigin: process.env.ALLOWED_ORIGIN,
    aiDailyLimit: Number(process.env.AI_DAILY_LIMIT ?? 50),
    store,
  });
  app.listen(PORT, HOST, () => {
    const s = store.stats();
    console.log(`韩语学习站已启动：http://${HOST}:${PORT}`);
    console.log(`本地数据库：${DB_FILE}（${s.records} 条同步记录）`);
    console.log(`API：${token ? '已启用' : '未设置 APP_TOKEN，API 将拒绝所有请求'}；AI：${process.env.ANTHROPIC_API_KEY ? '已启用' : '未配置'}`);
  });
  const stop = () => {
    app.close();
    store.close();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
