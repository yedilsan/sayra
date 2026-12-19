import { useMemo } from 'react';

import { dayStreak, isSameDay, pickDailySound } from '@/content/daily-lesson';
import { getSoundPractices } from '@/content/sound-practice';
import { useDailyLessons, useSoundChecks, useSoundLadders } from '@/hooks/useProgress';
import { useChildStore } from '@/store/child-store';
import type { Lang } from '@/types';

/**
 * Today's lesson for the active child: which sound, where it is on its ladder, and the
 * streak of days. Works without a server too (first sound, first step, no streak).
 */
export function useDailyLesson(lang: Lang) {
  const activeChildId = useChildStore((state) => state.activeChildId);
  const ladders = useSoundLadders(activeChildId, lang);
  const checks = useSoundChecks(activeChildId, lang);
  const lessons = useDailyLessons(activeChildId, lang);

  const sounds = getSoundPractices(lang);
  const sound = useMemo(
    () =>
      pickDailySound(
        sounds,
        ladders.data ?? [],
        (checks.data?.[0]?.results ?? []).map(({ sound: id, level }) => ({ sound: id, level })),
      ),
    [sounds, ladders.data, checks.data],
  );

  const now = new Date();
  const dates = (lessons.data ?? []).map((lesson) => lesson.createdAt);
  return {
    sounds,
    sound,
    ladders: ladders.data ?? [],
    lessons: lessons.data ?? [],
    streak: dayStreak(dates, now),
    doneToday: dates.some((date) => isSameDay(date, now)),
    // The pick waits for the ladder and the last check, so it does not jump after a moment.
    isLoading: !!activeChildId && (ladders.isPending || checks.isPending),
  };
}
