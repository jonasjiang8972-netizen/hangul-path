import { romanize, standardizePronunciation } from 'es-hangul';

/** Unicode 中音节的排列顺序 */
export const CHOSEONG = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'] as const;
export const JUNGSEONG = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ'] as const;
export const JONGSEONG = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'] as const;

/** 拼合器里给初学者用的收音（单收音） */
export const COMMON_JONGSEONG = ['', 'ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'] as const;

const BASE = 0xac00;

/** 初声 + 中声 (+ 终声) → 音节 */
export function compose(cho: string, jung: string, jong = ''): string {
  const c = CHOSEONG.indexOf(cho as (typeof CHOSEONG)[number]);
  const v = JUNGSEONG.indexOf(jung as (typeof JUNGSEONG)[number]);
  const t = JONGSEONG.indexOf(jong as (typeof JONGSEONG)[number]);
  if (c < 0 || v < 0 || t < 0) throw new Error(`无法拼合：${cho} ${jung} ${jong}`);
  return String.fromCharCode(BASE + (c * 21 + v) * 28 + t);
}

/** 音节 → [初声, 中声, 终声]；非韩文音节返回 null */
export function decompose(syllable: string): [string, string, string] | null {
  const code = syllable.charCodeAt(0) - BASE;
  if (syllable.length !== 1 || code < 0 || code > 11171) return null;
  return [CHOSEONG[Math.floor(code / 588)], JUNGSEONG[Math.floor((code % 588) / 28)], JONGSEONG[code % 28]];
}

/** 标准发音（应用连音、鼻音化等规则）。失败时原样返回。 */
export function pronounce(text: string): string {
  try {
    return standardizePronunciation(text);
  } catch {
    return text;
  }
}

/** 罗马音（韩国国语罗马字表记法） */
export function toRoman(text: string): string {
  try {
    return romanize(text);
  } catch {
    return '';
  }
}

/** 拼写题比较：忽略空格、标点，统一 Unicode 形式 */
export function normalizeAnswer(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[\s.,!?~·…'"“”‘’()（）。，！？-]/g, '')
    .toLowerCase();
}

/** 逐字比对，返回每个字是否正确（用于显示拼写差异） */
export function diffChars(input: string, answer: string): { ch: string; ok: boolean }[] {
  const a = [...normalizeAnswer(answer)];
  const b = [...normalizeAnswer(input)];
  return a.map((ch, i) => ({ ch, ok: b[i] === ch }));
}

/** 编辑距离 */
export function levenshtein(a: string, b: string): number {
  const x = [...a];
  const y = [...b];
  let prev = Array.from({ length: y.length + 1 }, (_, i) => i);
  for (let i = 1; i <= x.length; i++) {
    const cur = [i];
    for (let j = 1; j <= y.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[y.length];
}

/** 跟读相似度 0–1（忽略空格标点） */
export function similarity(said: string, target: string): number {
  const a = normalizeAnswer(said);
  const b = normalizeAnswer(target);
  if (!b.length) return 0;
  return Math.max(0, 1 - levenshtein(a, b) / Math.max(a.length, b.length));
}

/** 音变容错的跟读相似度 0–1：同时比对拼写与标准连音/音变读音 */
export function pronunciationSimilarity(said: string, target: string): number {
  const saidForms = new Set([said, pronounce(said)]);
  const targetForms = new Set([target, pronounce(target)]);
  let best = 0;
  for (const s of saidForms) {
    for (const t of targetForms) {
      best = Math.max(best, similarity(s, t));
    }
  }
  return best;
}

/** 从多个识别候选中选出最贴近目标发音的结果，并返回逐字比对 */
export function pickBestRecognition(
  alternatives: string[],
  target: string,
): { heard: string; score: number; diff: { ch: string; ok: boolean }[] } {
  let bestHeard = alternatives[0] ?? '';
  let bestScore = -1;
  for (const alt of alternatives) {
    const sc = pronunciationSimilarity(alt, target);
    if (sc > bestScore) {
      bestScore = sc;
      bestHeard = alt;
    }
  }
  const spokenTarget = pronounce(target);
  const spokenHeard = pronounce(bestHeard);
  const useSpoken = similarity(spokenHeard, spokenTarget) >= similarity(bestHeard, target);
  const diff = diffChars(useSpoken ? spokenHeard : bestHeard, useSpoken ? spokenTarget : target);
  return { heard: bestHeard, score: Math.round(Math.max(0, bestScore) * 100), diff };
}
