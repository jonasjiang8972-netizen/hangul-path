/**
 * 发音：优先播放构建时生成的音频（public/audio/manifest.json），
 * 没有时用浏览器自带的韩语语音合成兜底。speak 在播放结束时 resolve。
 */
let manifest: Record<string, string> | null | undefined;
let rate = 0.9;
let preferredVoiceURI = '';
let current: HTMLAudioElement | null = null;
let speakingText: string | null = null;
const listeners = new Set<(text: string | null) => void>();

function notifySpeaking(text: string | null) {
  speakingText = text;
  for (const fn of listeners) fn(text);
}

export function subscribeSpeaking(fn: (text: string | null) => void): () => void {
  listeners.add(fn);
  fn(speakingText);
  return () => listeners.delete(fn);
}

export function setSpeechRate(r: number) {
  rate = r;
}

export function setSpeechVoice(voiceURI: string) {
  preferredVoiceURI = voiceURI;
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

/** 评估浏览器韩语语音音色质量（越高越自然） */
export function rankKoreanVoice(v: Pick<SpeechSynthesisVoice, 'name' | 'lang' | 'localService'>): number {
  let score = v.lang.replace('_', '-').toLowerCase() === 'ko-kr' ? 10 : 0;
  if (/natural|neural|online/i.test(v.name)) score += 40;
  if (/enhanced|premium/i.test(v.name)) score += 35;
  if (/google/i.test(v.name)) score += 30;
  if (/yuna|sora|jimin|minjun|sunhi|injoon/i.test(v.name)) score += 15;
  if (!v.localService) score += 5;
  return score;
}

export function listKoreanVoices(): SpeechSynthesisVoice[] {
  if (typeof speechSynthesis === 'undefined') return [];
  return speechSynthesis
    .getVoices()
    .filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith('ko'))
    .sort((a, b) => rankKoreanVoice(b) - rankKoreanVoice(a));
}

export function canSpeak(): boolean {
  return typeof speechSynthesis !== 'undefined';
}

/** 每次新的播放请求都会让之前的播放（含对话序列）失效 */
let seq = 0;

export function stopSpeaking() {
  seq++;
  current?.pause();
  current = null;
  if (canSpeak()) speechSynthesis.cancel();
  notifySpeaking(null);
}

export function speechTimeoutMs(text: string, speed: number): number {
  return Math.round((2500 + text.length * 350) / Math.max(0.5, speed));
}

async function speakOne(text: string, speed: number, voice: number, my: number): Promise<void> {
  current?.pause();
  const map = await loadManifest();
  if (my !== seq) return;
  const file = voice % 2 === 1 ? (map?.[`m|${text}`] ?? map?.[text]) : map?.[text];
  notifySpeaking(text);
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
      if (my === seq && current === audio) current = null;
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
    const vs = listKoreanVoices();
    if (vs.length) {
      const picked = preferredVoiceURI ? vs.find((v) => v.voiceURI === preferredVoiceURI) : undefined;
      if (picked && voice % 2 === 0) u.voice = picked;
      else if (picked && vs.length > 1) {
        const alt = vs.filter((v) => v.voiceURI !== picked.voiceURI);
        u.voice = alt[(voice - 1) % alt.length] ?? picked;
      } else {
        u.voice = vs[voice % vs.length];
      }
    }
    if (voice % 2 === 1 && vs.length < 2) u.pitch = 0.78; // 只有一个音色时用音高区分说话人
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(finish, speechTimeoutMs(text, speed));
    u.onend = finish;
    u.onerror = finish;
    speechSynthesis.speak(u);
  });
}

/** 播放一句，结束时 resolve；voice 为说话人序号 */
export async function speak(text: string, speed = rate, voice = 0): Promise<void> {
  if (!text) return;
  const my = ++seq;
  await speakOne(text, speed, voice, my);
  if (my === seq) notifySpeaking(null);
}

/** 依次播放对话，不同说话人用不同音色；onLine 回调当前句序号，结束时为 -1 */
export async function speakLines(lines: { speaker: string; ko: string }[], onLine?: (i: number) => void, speed = rate) {
  const my = ++seq;
  const speakers = [...new Set(lines.map((l) => l.speaker))];
  for (const [i, line] of lines.entries()) {
    if (my !== seq) break;
    onLine?.(i);
    await speakOne(line.ko, speed, speakers.indexOf(line.speaker), my);
    if (my !== seq) break;
    await new Promise((r) => setTimeout(r, 350));
  }
  onLine?.(-1);
  if (my === seq) notifySpeaking(null);
}

if (typeof speechSynthesis !== 'undefined') {
  speechSynthesis.getVoices();
  speechSynthesis.addEventListener?.('voiceschanged', () => speechSynthesis.getVoices());
}
