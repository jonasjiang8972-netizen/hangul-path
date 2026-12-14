import type { WordItem } from '../content/schema';

/** 汉字词根索引：汉字 → 含有它的词 */
export function hanjaIndex(words: WordItem[]): Map<string, WordItem[]> {
  const idx = new Map<string, WordItem[]>();
  for (const w of words) {
    if (!w.hanja) continue;
    for (const ch of new Set([...w.hanja].filter((c) => /\p{Script=Han}/u.test(c)))) {
      idx.set(ch, [...(idx.get(ch) ?? []), w]);
    }
  }
  return idx;
}
