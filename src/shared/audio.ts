/**
 * 发音：优先播放构建时生成的音频（public/audio/manifest.json），
 * 没有时用浏览器自带的韩语语音合成兜底。speak 在播放结束时 resolve。
 */
let manifest: Record<string, string> | null | undefined;
let rate = 0.9;
let current: HTMLAudioElement | null = null;

export function setSpeechRate(r: number) {
  rate = r;
}

async function loadManifest(): Promise<Record<string, string> | null> {
  if (manifest !== undefined) return manifest;
  try {
    const res = await fetch('/audio/manifest.json');
    manifest = res.ok ? ((await res.json()) as Record<string, string>) : null;
  } catch {
    manifest = null;
  }
  return manifest;
}

function koreanVoices(): SpeechSynthesisVoice[] {
  if (typeof speechSynthesis === 'undefined') return [];
  return speechSynthesis.getVoices().filter((v) => v.lang.replace('_', '-').startsWith('ko'));
}

export function canSpeak(): boolean {
  return typeof speechSynthesis !== 'undefined';
}

/** 每次新的播放请求都会让之前的播放（含对话序列）失效 */
let seq = 0;

export function stopSpeaking() {
  seq++;
  current?.pause();
  if (canSpeak()) speechSynthesis.cancel();
}

async function speakOne(text: string, speed: number, voice: number, my: number): Promise<void> {
  current?.pause();
  const file = (await loadManifest())?.[text];
  if (my !== seq) return;
  if (file) {
    const audio = new Audio(`/audio/${file}`);
    current = audio;
    audio.playbackRate = speed;
    try {
      await new Promise<void>((resolve, reject) => {
        audio.onended = () => resolve();
        audio.onpause = () => resolve();
        audio.onerror = () => reject(new Error('audio'));
        audio.play().catch(reject);
      });
      return;
    } catch {
      // 退回语音合成
    }
  }
  if (!canSpeak() || my !== seq) return;
  speechSynthesis.cancel();
  await new Promise<void>((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ko-KR';
    u.rate = speed;
    const vs = koreanVoices();
    if (vs.length) u.voice = vs[voice % vs.length];
    if (voice % 2 === 1 && vs.length < 2) u.pitch = 0.75; // 只有一个音色时用音高区分说话人
    u.onend = () => resolve();
    u.onerror = () => resolve();
    speechSynthesis.speak(u);
    setTimeout(resolve, 2000 + text.length * 300); // 个别浏览器不触发 onend
  });
}

/** 播放一句，结束时 resolve；voice 为说话人序号 */
export async function speak(text: string, speed = rate, voice = 0): Promise<void> {
  if (!text) return;
  const my = ++seq;
  await speakOne(text, speed, voice, my);
}

/** 依次播放对话，不同说话人用不同音色；onLine 回调当前句序号，结束时为 -1 */
export async function speakLines(lines: { speaker: string; ko: string }[], onLine?: (i: number) => void, speed = rate) {
  const my = ++seq;
  const speakers = [...new Set(lines.map((l) => l.speaker))];
  for (const [i, line] of lines.entries()) {
    if (my !== seq) break;
    onLine?.(i);
    await speakOne(line.ko, speed, speakers.indexOf(line.speaker), my);
    await new Promise((r) => setTimeout(r, 350));
  }
  onLine?.(-1);
}

if (typeof speechSynthesis !== 'undefined') {
  speechSynthesis.getVoices();
  speechSynthesis.addEventListener?.('voiceschanged', () => speechSynthesis.getVoices());
}
