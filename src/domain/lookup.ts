import type { WordItem } from '../content/schema';
import { compose, decompose } from './hangul';

/** 常见助词与词尾（长的在前），用于把“词 + 助词”还原成词 */
const PARTICLES = [
  '에서는', '에게서', '으로는', '이라고', '이에요', '입니다', '에서', '에게', '한테', '으로', '부터', '까지', '처럼', '보다', '마다', '이나', '라고', '예요',
  '은', '는', '이', '가', '을', '를', '에', '의', '도', '로', '와', '과', '만', '나', '요',
].sort((a, b) => b.length - a.length);

/** 单音节词干后允许接的词尾开头，避免“이용할”被误认成“입다”这类情况 */
const ENDING_START = new Set(['으', '우', '워', '와', '아', '어', '았', '었', '고', '는', '니', '면', '지', '세', '시', '겠', '기', '요', '은', '을', '게']);

const CONTRACT: Record<string, string> = { ㅗ: 'ㅘ', ㅜ: 'ㅝ', ㅣ: 'ㅕ', ㅡ: 'ㅓ' };

/** 动词词干 + 아/어 的缩约形开头（보 → 봐，마시 → 마셔，하 → 해），用于匹配活用形 */
function contracted(stem: string): string[] {
  if (stem.endsWith('하')) return [stem.slice(0, -1) + '해'];
  const last = stem.at(-1)!;
  const parts = decompose(last);
  if (!parts || parts[2]) return [];
  const v = CONTRACT[parts[1]];
  if (!v) return [];
  try {
    return [stem.slice(0, -1) + compose(parts[0], v)];
  } catch {
    return [];
  }
}

export interface LookupHit {
  word: WordItem;
  exact: boolean;
}

export class Dictionary {
  private exact = new Map<string, WordItem>();
  private prefixes: { key: string; word: WordItem }[] = [];

  constructor(words: WordItem[]) {
    for (const w of words) {
      this.exact.set(w.ko, w);
      if (w.ko.endsWith('다') && (w.pos === '动' || w.pos === '形')) {
        const stem = w.ko.slice(0, -1);
        this.prefixes.push({ key: stem, word: w });
        for (const c of contracted(stem)) this.prefixes.push({ key: c, word: w });
        // ㅂ 不规则（多为形容词）：덥다 → 더워，춥다 → 추운；입다 等动词是规则变化
        const p = decompose(stem.at(-1)!);
        if (p && p[2] === 'ㅂ' && w.pos === '形') this.prefixes.push({ key: stem.slice(0, -1) + compose(p[0], p[1]), word: w });
      }
    }
    this.prefixes.sort((a, b) => b.key.length - a.key.length);
  }

  lookup(raw: string): LookupHit | null {
    const t = raw.replace(/[^가-힣]/g, '');
    if (!t) return null;
    const hit = this.exact.get(t);
    if (hit) return { word: hit, exact: true };
    for (const p of PARTICLES) {
      if (t.length > p.length && t.endsWith(p)) {
        const w = this.exact.get(t.slice(0, -p.length));
        if (w) return { word: w, exact: true };
      }
    }
    for (const { key, word } of this.prefixes) {
      if (!t.startsWith(key)) continue;
      const rest = t.slice(key.length);
      if (key.length >= 2 || rest === '' || ENDING_START.has(rest[0])) return { word, exact: false };
    }
    // 名词 + 하다 / 名词 + 이다 等
    for (let n = t.length - 1; n >= 2; n--) {
      const w = this.exact.get(t.slice(0, n));
      if (w && w.pos === '名') return { word: w, exact: false };
    }
    return null;
  }
}

/** 把一句话切成可点击的词（保留空格与标点） */
export function tokenize(text: string): { text: string; word: boolean }[] {
  return text.split(/(\s+|[.,!?'"“”‘’()·…:;\[\]-])/).filter(Boolean).map((t) => ({ text: t, word: /[가-힣]/.test(t) }));
}
