import { useEffect, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, DEFAULT_SETTINGS, type CardRecord, type LessonProgressRecord, type Settings } from '../data/db';
import { lessons } from '../content';
import { lessonStates } from '../domain/progress';
import { setSpeechRate } from '../shared/audio';
import { mastery, type Mastery } from '../domain/srs';

export function useSettings(): Settings {
  const s = useLiveQuery(() => db.settings.get('main'), []);
  const settings = { ...DEFAULT_SETTINGS, ...s };
  useEffect(() => setSpeechRate(settings.speechRate), [settings.speechRate]);
  return settings;
}

export function useLessonProgress(): Map<string, LessonProgressRecord> {
  const list = useLiveQuery(() => db.lessonProgress.toArray(), []);
  return useMemo(() => new Map((list ?? []).map((p) => [p.lessonId, p])), [list]);
}

export function useLessonStates() {
  const progress = useLessonProgress();
  const { unlockAll } = useSettings();
  return useMemo(() => lessonStates(lessons, progress, unlockAll), [progress, unlockAll]);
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
