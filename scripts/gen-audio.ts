/**
 * 为内容中的全部韩文生成音频（Google Cloud Text-to-Speech）。
 *
 * 用法：GOOGLE_TTS_API_KEY=xxx npm run gen-audio
 * 可选：TTS_VOICE=ko-KR-Neural2-A  TTS_VOICE_MALE=ko-KR-Neural2-C
 * 输出：public/audio/<sha1>.mp3 与 public/audio/manifest.json（key → 文件名）
 * 只为新增或变更的文本调用接口；没有 Key 时只打印统计并退出（前端会用浏览器语音合成兜底）。
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ContentBundle, type DialogueLine } from '../src/content/schema';
import { CONTENT_DIR, loadRawContent } from './load-content';

const OUT = join(CONTENT_DIR, '..', 'public', 'audio');
const VOICE_FEMALE = process.env.TTS_VOICE ?? 'ko-KR-Neural2-A';
const VOICE_MALE = process.env.TTS_VOICE_MALE ?? 'ko-KR-Neural2-C';

const bundle = ContentBundle.parse(loadRawContent());
// key -> { text, voice }
const entries = new Map<string, { text: string; voice: string }>();

function add(text: string, male = false) {
  if (!text) return;
  const key = male ? `m|${text}` : text;
  if (!entries.has(key)) entries.set(key, { text, voice: male ? VOICE_MALE : VOICE_FEMALE });
}

function addDialogue(lines?: DialogueLine[]) {
  if (!lines?.length) return;
  const speakers = [...new Set(lines.map((l) => l.speaker))];
  for (const line of lines) {
    const male = speakers.indexOf(line.speaker) % 2 === 1;
    add(line.ko, male);
  }
}

for (const item of bundle.items) {
  if (item.kind === 'hangul') add(item.sample);
  if (item.kind === 'word') {
    add(item.ko);
    if (item.example) add(item.example.ko);
  }
  if (item.kind === 'grammar') item.examples.forEach((e) => add(e.ko));
  if (item.kind === 'rule') item.examples.forEach((e) => add(e.written));
}
for (const l of bundle.lessons) {
  addDialogue(l.dialogue);
  l.text?.forEach((t) => add(t.ko));
}
for (const p of bundle.passages) {
  p.text?.forEach((t) => add(t.ko));
  addDialogue(p.script);
}
for (const e of bundle.exams) {
  e.listening.forEach((q) => addDialogue(q.script));
}

const fileFor = (voice: string, text: string) =>
  `${createHash('sha1').update(`${voice}|${text}`).digest('hex').slice(0, 16)}.mp3`;

mkdirSync(OUT, { recursive: true });
const manifestPath = join(OUT, 'manifest.json');
const manifest: Record<string, string> = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {};
const todo = [...entries.entries()].filter(([key]) => !manifest[key] || !existsSync(join(OUT, manifest[key])));

console.log(`共 ${entries.size} 条音频（女声 ${VOICE_FEMALE} / 男声 ${VOICE_MALE}），需要生成 ${todo.length} 条`);
const key = process.env.GOOGLE_TTS_API_KEY;
if (!key) {
  console.log('未设置 GOOGLE_TTS_API_KEY，跳过生成。');
  process.exit(0);
}

for (const [i, [manifestKey, { text, voice }]] of todo.entries()) {
  const res = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${key}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      input: { text },
      voice: { languageCode: 'ko-KR', name: voice },
      audioConfig: { audioEncoding: 'MP3', speakingRate: 0.95 },
    }),
  });
  if (!res.ok) {
    console.error(`生成失败（${res.status}）：${text}\n${await res.text()}`);
    process.exit(1);
  }
  const { audioContent } = (await res.json()) as { audioContent: string };
  const file = fileFor(voice, text);
  writeFileSync(join(OUT, file), Buffer.from(audioContent, 'base64'));
  manifest[manifestKey] = file;
  if ((i + 1) % 50 === 0) console.log(`  ${i + 1}/${todo.length}`);
}

// 删除已不在内容中的条目
for (const k of Object.keys(manifest)) if (!entries.has(k)) delete manifest[k];
writeFileSync(manifestPath, JSON.stringify(manifest, null, 0));
console.log('完成。');
