/**
 * 后端的纯逻辑（不依赖 Cloudflare 运行时），前端测试也会直接引用。
 */

export interface SyncRecord {
  tbl: string;
  key: string;
  data: unknown;
  ts: number;
}

export interface StoredRecord extends SyncRecord {
  serverTs: number;
  device: string;
}

/** 允许同步的表 */
export const SYNC_TABLES = new Set([
  'cards',
  'lessonProgress',
  'reviewLogs',
  'attempts',
  'mistakes',
  'studyDays',
  'gates',
  'examResults',
  'writings',
  'passageProgress',
]);

export function validRecord(r: unknown): r is SyncRecord {
  const x = r as SyncRecord;
  return !!x && SYNC_TABLES.has(x.tbl) && typeof x.key === 'string' && x.key.length > 0 && x.key.length <= 200 && Number.isFinite(x.ts) && x.data !== undefined;
}

/** 后写者胜：时间戳相同或更新时覆盖 */
export function shouldReplace(existing: { ts: number } | undefined, incoming: { ts: number }): boolean {
  return !existing || incoming.ts >= existing.ts;
}

/** 内存版存储（测试与本地开发用），语义与 D1 实现一致 */
export class MemoryStore {
  rows = new Map<string, StoredRecord>();
  push(device: string, records: SyncRecord[], now: number): number {
    let n = 0;
    for (const r of records) {
      if (!validRecord(r)) continue;
      const k = `${r.tbl}\u0000${r.key}`;
      if (shouldReplace(this.rows.get(k), r)) {
        this.rows.set(k, { ...r, serverTs: now, device });
        n++;
      }
    }
    return n;
  }
  pull(since: number): SyncRecord[] {
    return [...this.rows.values()].filter((r) => r.serverTs > since).map(({ tbl, key, data, ts }) => ({ tbl, key, data, ts }));
  }
}

/** 从模型回复中取出第一个 JSON 对象 */
export function extractJson<T>(text: string): T {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('模型没有返回 JSON');
  return JSON.parse(body.slice(start, end + 1)) as T;
}

export interface GradeRequest {
  taskId: string;
  type: 51 | 52 | 53 | 54;
  instruction: string;
  material: string;
  chart?: { title: string; unit: string; data: { label: string; value: number }[] };
  minChars?: number;
  maxChars?: number;
  points: number;
  rubric: string[];
  model: string;
  answer: string;
}

export interface GradeResult {
  score: number;
  maxScore: number;
  content: string;
  structure: string;
  language: string;
  corrections: { original: string; revised: string; reason: string }[];
  summary: string;
}

export const GRADE_SYSTEM = `你是经验丰富的 TOPIK II 写作阅卷老师。请严格按照 TOPIK 官方评分维度（内容与任务完成、文章结构、语言运用）给考生答案打分。
要求：
- 只依据题目、评分要点和考生答案评分；范文只作参考，不要求与范文一致。
- 53、54 题必须使用书面语体（-ㄴ/는다），使用 -아요/어요 或 -습니다 应扣语言分；字数不足或超出按比例扣分。
- 51、52 题每个空 5 分，意思正确但文体或语法不当酌情扣分。
- 说明用简体中文，修改后的句子用韩语。
- 只输出一个 JSON 对象，不要输出其他内容。格式：
{"score": 整数, "maxScore": 满分, "content": "内容方面的评价", "structure": "结构方面的评价", "language": "语言方面的评价", "corrections": [{"original": "原句", "revised": "修改后", "reason": "原因"}], "summary": "总评与最重要的一条改进建议"}
corrections 最多 8 条，挑最重要的错误。`;

export function countChars(text: string): number {
  return [...text.replace(/\r?\n/g, '')].length;
}

export function gradePrompt(g: GradeRequest): string {
  const chart = g.chart ? `\n图表：${g.chart.title}（${g.chart.unit}）\n${g.chart.data.map((d) => `- ${d.label}: ${d.value}`).join('\n')}` : '';
  const limit = g.minChars ? `字数要求：${g.minChars}–${g.maxChars}（含空格）。考生答案字数：${countChars(g.answer)}。\n` : '';
  return `题号：${g.type}（满分 ${g.points} 分）
说明：${g.instruction}
题目材料：
${g.material}${chart}
${limit}评分要点：
${g.rubric.map((r) => `- ${r}`).join('\n')}
参考范文：
${g.model}

考生答案：
<answer>
${g.answer}
</answer>`;
}

/** 规范化模型给出的分数 */
export function normalizeGrade(raw: Partial<GradeResult>, points: number): GradeResult {
  const score = Math.max(0, Math.min(points, Math.round(Number(raw.score) || 0)));
  return {
    score,
    maxScore: points,
    content: String(raw.content ?? ''),
    structure: String(raw.structure ?? ''),
    language: String(raw.language ?? ''),
    corrections: Array.isArray(raw.corrections) ? raw.corrections.slice(0, 8).map((c) => ({ original: String(c.original ?? ''), revised: String(c.revised ?? ''), reason: String(c.reason ?? '') })) : [],
    summary: String(raw.summary ?? ''),
  };
}

export interface ChatRequest {
  messages: { role: 'user' | 'assistant'; content: string }[];
  stage: string;
  topic: string;
  words: string[];
  grammar: string[];
}

export function chatSystem(c: ChatRequest): string {
  return `你是一位友善、耐心的韩语会话老师，正在和一位中文母语的学习者做情景对话练习。
学习者当前阶段：${c.stage}。话题：${c.topic}。
规则：
- 用韩语回复，句子长度和难度匹配学习者阶段；尽量只用学习者学过的词汇和语法：
  词汇：${c.words.slice(0, 120).join('、')}
  语法：${c.grammar.slice(0, 40).join('、')}
- 每次回复 1–3 句，最后提一个问题让对话继续。
- 如果学习者的上一句有错误，先在回复开头用一行“【纠错】原句 → 正确句（简短中文说明）”指出，再继续对话；没有错误就不要写纠错行。
- 在回复末尾另起一行，用“【中文】”给出你这次韩语回复的中文翻译。`;
}

export function todayKey(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}
