import type { Lesson } from '../content/schema';
import type { LessonProgressRecord } from '../data/db';

export type LessonState = 'locked' | 'open' | 'in-progress' | 'done';

/** 课程按顺序解锁：前一课完成才开放下一课（设置里可以全部解锁） */
export function lessonStates(
  lessons: Lesson[],
  progress: Map<string, LessonProgressRecord>,
  unlockAll = false,
): Map<string, LessonState> {
  const out = new Map<string, LessonState>();
  let prevDone = true;
  for (const l of lessons) {
    const p = progress.get(l.id);
    let s: LessonState;
    if (p?.status === 'done') s = 'done';
    else if (p?.status === 'in-progress') s = 'in-progress';
    else s = prevDone || unlockAll ? 'open' : 'locked';
    out.set(l.id, s);
    prevDone = s === 'done';
  }
  return out;
}

export function nextLesson(lessons: Lesson[], states: Map<string, LessonState>): Lesson | undefined {
  return lessons.find((l) => states.get(l.id) === 'in-progress') ?? lessons.find((l) => states.get(l.id) === 'open');
}

export function stageProgress(lessons: Lesson[], states: Map<string, LessonState>) {
  const done = lessons.filter((l) => states.get(l.id) === 'done').length;
  return { done, total: lessons.length };
}
