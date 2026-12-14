import { useEffect, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, DEFAULT_SETTINGS, type CardRecord, type LessonProgressRecord, type Settings } from '../data/db';
import { lessons, stages } from '../content';
import { lessonStates } from '../domain/progress';
import { setSpeechRate, setSpeechVoice } from '../shared/audio';
import { mastery, type Mastery } from '../domain/srs';
import { passedStages } from '../domain/exam';
import type { StageId } from '../content/schema';

export function useSettings(): Settings {
  const s = useLiveQuery(() => db.settings.get('main'), []);
  const settings = { ...DEFAULT_SETTINGS, ...s };
  useEffect(() => {
    setSpeechRate(settings.speechRate);
    setSpeechVoice(settings.speechVoice);
  }, [settings.speechRate, settings.speechVoice]);
  return settings;
}

export function useLessonProgress(): Map<string, LessonProgressRecord> {
  const list = useLiveQuery(() => db.lessonProgress.toArray(), []);
  return useMemo(() => new Map((list ?? []).map((p) => [p.lessonId, p])), [list]);
}

/** 已出关的阶段 */
export function usePassedGates(): Set<StageId> {
  const gates = useLiveQuery(() => db.gates.toArray(), []);
  const results = useLiveQuery(() => db.examResults.toArray(), []);
  return useMemo(
    () => passedStages(stages.map((s) => s.id), new Map((gates ?? []).map((g) => [g.stage, g])), results ?? []),
    [gates, results],
  );
}

export function useLessonStates() {
  const progress = useLessonProgress();
  const passed = usePassedGates();
  const { unlockAll } = useSettings();
  return useMemo(() => lessonStates(lessons, progress, unlockAll, passed), [progress, unlockAll, passed]);
}

/** 每个条目的掌握度 */
export function useMasteryMap(): Map<string, Mastery> {
  const cards = useLiveQuery(() => db.cards.toArray(), []);
  return useMemo(() => {
    const by = new Map<string, CardRecord[]>();
    for (const c of cards ?? []) {
      const arr = by.get(c.itemId) ?? [];
      arr.push(c);
      by.set(c.itemId, arr);
    }
    const out = new Map<string, Mastery>();
    for (const [id, arr] of by) out.set(id, mastery(arr));
    return out;
  }, [cards]);
}
