/** TOPIK 写作字数：包含空格，不含换行 */
export function countChars(text: string): number {
  return [...text.replace(/\r?\n/g, '')].length;
}

/** 是否误用了口语体（-아요/어요、-습니다 在 53/54 题中应避免） */
export function colloquialEndings(text: string): string[] {
  const hits = text.match(/[가-힣]+(?:어요|아요|해요|예요|에요|습니다|ㅂ니다)(?=[.!?\s]|$)/g) ?? [];
  return [...new Set(hits)];
}

export const TASK_LABEL: Record<number, string> = {
  51: '51 题 · 实用文填空',
  52: '52 题 · 说明文填空',
  53: '53 题 · 图表说明文（200–300 字）',
  54: '54 题 · 论述文（600–700 字）',
};
