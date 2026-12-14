import type { ExamQuestion, MockExam, StageId } from '../content/schema';
import type { ExamResultRecord, GateRecord } from '../data/db';

/** 单个部分按 100 分换算 */
export function sectionScore(questions: ExamQuestion[], answers: Record<string, number>, prefix: string): number {
  if (!questions.length) return 0;
  const right = questions.filter((q) => answers[`${prefix}/${q.id}`] === q.answer).length;
  return Math.round((right / questions.length) * 100);
}

export function examMax(level: MockExam['level']): number {
  return level === 'TOPIK I' ? 200 : 300;
}

/** 按 TOPIK 官方等级线预测等级；未达到最低线返回 0 */
export function predictLevel(level: MockExam['level'], total: number): number {
  if (level === 'TOPIK I') return total >= 140 ? 2 : total >= 80 ? 1 : 0;
  if (total >= 230) return 6;
  if (total >= 190) return 5;
  if (total >= 150) return 4;
  if (total >= 120) return 3;
  return 0;
}

export function scoreExam(exam: MockExam, answers: Record<string, number>, writing: number | null) {
  const listening = sectionScore(exam.listening, answers, 'l');
  const reading = sectionScore(exam.reading, answers, 'r');
  const total = listening + reading + (exam.level === 'TOPIK II' ? (writing ?? 0) : 0);
  return { listening, reading, writing: exam.level === 'TOPIK II' ? writing : null, total, level: predictLevel(exam.level, total) };
}

export type GateRule =
  | { kind: 'quiz'; passRate: number; label: string }
  | { kind: 'exam'; level: MockExam['level']; min: number; consecutive: number; label: string };

export const GATES: Record<StageId, GateRule> = {
  L0: { kind: 'quiz', passRate: 0.9, label: '字母听写与认读 ≥ 90%' },
  L1: { kind: 'quiz', passRate: 0.8, label: 'L1 综合测验 ≥ 80%' },
  L2: { kind: 'exam', level: 'TOPIK I', min: 80, consecutive: 1, label: 'TOPIK I 模考 ≥ 80 分（1 级线）' },
  L3: { kind: 'exam', level: 'TOPIK I', min: 140, consecutive: 1, label: 'TOPIK I 模考 ≥ 140 分（2 级线）' },
  L4: { kind: 'exam', level: 'TOPIK II', min: 120, consecutive: 1, label: 'TOPIK II 模考 ≥ 120 分（3 级线）' },
  L5: { kind: 'exam', level: 'TOPIK II', min: 150, consecutive: 1, label: 'TOPIK II 模考 ≥ 150 分（4 级线）' },
  L6: { kind: 'exam', level: 'TOPIK II', min: 190, consecutive: 1, label: 'TOPIK II 模考 ≥ 190 分（5 级线）' },
  L7: { kind: 'exam', level: 'TOPIK II', min: 230, consecutive: 3, label: 'TOPIK II 模考连续 3 次 ≥ 230 分（6 级线）' },
};

/** 某阶段是否已出关 */
export function gatePassed(stage: StageId, gates: Map<string, GateRecord>, results: ExamResultRecord[]): boolean {
  const rule = GATES[stage];
  if (rule.kind === 'quiz') return gates.has(stage);
  const ofLevel = results.filter((r) => r.level === rule.level).sort((a, b) => a.takenAt - b.takenAt);
  if (rule.consecutive <= 1) return ofLevel.some((r) => r.total >= rule.min);
  for (let i = 0; i + rule.consecutive <= ofLevel.length; i++) {
    if (ofLevel.slice(i, i + rule.consecutive).every((r) => r.total >= rule.min)) return true;
  }
  return false;
}

export function passedStages(stages: StageId[], gates: Map<string, GateRecord>, results: ExamResultRecord[]): Set<StageId> {
  return new Set(stages.filter((s) => gatePassed(s, gates, results)));
}
