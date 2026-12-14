/**
 * 为内容中的全部韩文生成音频（Google Cloud Text-to-Speech）。
 *
 * 用法：GOOGLE_TTS_API_KEY=xxx npm run gen-audio
 * 输出：public/audio/<sha1>.mp3 与 public/audio/manifest.json（文本 → 文件名）
 * 只为新增或变更的文本调用接口；没有 Key 时只打印统计并退出（前端会用浏览器语音合成兜底）。
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ContentBundle } from '../src/content/schema';
import { CONTENT_DIR, loadRawContent } from './load-content';

const OUT = join(CONTENT_DIR, '..', 'public', 'audio');
const VOICE = process.env.TTS_VOICE ?? 'ko-KR-Neural2-A';

const bundle = ContentBundle.parse(loadRawContent());
const texts = new Set<string>();
for (const item of bundle.items) {
  if (item.kind === 'hangul') texts.add(item.sample);
  if (item.kind === 'word') {
    texts.add(item.ko);
    if (item.example) texts.add(item.example.ko);
  }
  if (item.kind === 'grammar') item.examples.forEach((e) => texts.add(e.ko));
  if (item.kind === 'rule') item.examples.forEach((e) => texts.add(e.written));
}
for (const l of bundle.lessons) l.dialogue?.forEach((d) => texts.add(d.ko));

const fileFor = (t: string) => `${createHash('sha1').update(`${VOICE}|${t}`).digest('hex').slice(0, 16)}.mp3`;

mkdirSync(OUT, { recursive: true });
const manifestPath = join(OUT, 'manifest.json');
const manifest: Record<string, string> = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {};
const todo = [...texts].filter((t) => !manifest[t] || !existsSync(join(OUT, manifest[t])));

console.log(`共 ${texts.size} 条韩文，需要生成 ${todo.length} 条（音色 ${VOICE}）`);
const key = process.env.GOOGLE_TTS_API_KEY;
if (!key) {
  console.log('未设置 GOOGLE_TTS_API_KEY，跳过生成。');
  process.exit(0);
}

for (const [i, text] of todo.entries()) {
  const res = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${key}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      input: { text },
      voice: { languageCode: 'ko-KR', name: VOICE },
      audioConfig: { audioEncoding: 'MP3', speakingRate: 0.95 },
    }),
  });
  if (!res.ok) {
    console.error(`生成失败（${res.status}）：${text}\n${await res.text()}`);
    process.exit(1);
  }
  const { audioContent } = (await res.json()) as { audioContent: string };
  const file = fileFor(text);
  writeFileSync(join(OUT, file), Buffer.from(audioContent, 'base64'));
  manifest[text] = file;
  if ((i + 1) % 50 === 0) console.log(`  ${i + 1}/${todo.length}`);
}

// 删除已不在内容中的条目
for (const t of Object.keys(manifest)) if (!texts.has(t)) delete manifest[t];
writeFileSync(manifestPath, JSON.stringify(manifest, null, 0));
console.log('完成。');
