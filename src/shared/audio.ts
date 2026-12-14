/**
 * 发音：优先播放构建时生成的音频（public/audio/manifest.json），
 * 没有时用浏览器自带的韩语语音合成兜底。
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

function koreanVoice(): SpeechSynthesisVoice | undefined {
  if (typeof speechSynthesis === 'undefined') return undefined;
  const voices = speechSynthesis.getVoices();
  return voices.find((v) => v.lang === 'ko-KR') ?? voices.find((v) => v.lang.startsWith('ko'));
}

export function canSpeak(): boolean {
  return typeof speechSynthesis !== 'undefined';
}

export async function speak(text: string, speed = rate): Promise<void> {
  if (!text) return;
  current?.pause();
  const file = (await loadManifest())?.[text];
  if (file) {
    current = new Audio(`/audio/${file}`);
    current.playbackRate = speed;
    try {
      await current.play();
      return;
    } catch {
      // 播放失败时退回语音合成
    }
  }
  if (!canSpeak()) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'ko-KR';
  u.rate = speed;
  const voice = koreanVoice();
  if (voice) u.voice = voice;
  speechSynthesis.speak(u);
}

// 部分浏览器异步加载语音列表
if (typeof speechSynthesis !== 'undefined') {
  speechSynthesis.getVoices();
  speechSynthesis.addEventListener?.('voiceschanged', () => speechSynthesis.getVoices());
}
