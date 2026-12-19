import type { SoundCheckLevel } from '@/content/sound-check';
import type { SoundPractice } from '@/content/sound-practice';

/**
 * "Today's lesson": a short daily session the way a speech therapist sets homework. First a
 * warm-up for the tongue and lips chosen for the sound, then the sound on the child's own
 * ladder step, in two runs of 6 tries. Done every day, it builds a streak of days.
 */

/** Practice runs in one lesson: 2 runs of 6 tries, within the 10–15 tries a therapist sets. */
export const DAILY_ROUNDS = 2;

/** Warm-up exercises in one lesson. */
export const WARMUP_COUNT = 2;

/**
 * Articulation exercises (by their English title in the exercise list) that prepare the
 * tongue for each sound, as in speech therapists' warm-up sets: "Horse" and "Mushroom" lift
 * the tongue tip for r, "Fence" holds the smile for s, "Tube" rounds the lips for sh.
 */
const WARMUP_BY_SOUND: Record<string, string[]> = {
  r: ['Horse', 'Mushroom'],
  р: ['Horse', 'Mushroom'],
  ら: ['Horse', 'Clock'],
  l: ['Swing', 'Horse'],
  л: ['Swing', 'Horse'],
  s: ['Fence', 'Clock'],
  с: ['Fence', 'Clock'],
  さ: ['Fence', 'Clock'],
  sh: ['Tube', 'Swing'],
  ш: ['Tube', 'Swing'],
  ч: ['Tube', 'Swing'],
  し: ['Tube', 'Fence'],
  th: ['Snake', 'Fence'],
  қ: ['Clock', 'Balloon'],
  か: ['Clock', 'Balloon'],
};

/**
 * The warm-up for a sound, from the articulation exercises the app has. Exercises missing
 * from the list are skipped and the rest of the list fills in, so there is always a warm-up.
 */
export function pickWarmups<T extends { titleEn?: string | null }>(
  soundId: string,
  exercises: T[],
  count: number = WARMUP_COUNT,
): T[] {
  const wanted = WARMUP_BY_SOUND[soundId] ?? [];
  const chosen = wanted.flatMap((title) => {
    const found = exercises.find((exercise) => exercise.titleEn === title);
    return found ? [found] : [];
  });
  for (const exercise of exercises) {
    if (chosen.length >= count) {
      break;
    }
    if (!chosen.includes(exercise)) {
      chosen.push(exercise);
    }
  }
  return chosen.slice(0, count);
}

export interface LadderPlace {
  sound: string;
  step: number;
  streak: number;
}

export interface CheckedSound {
  sound: string;
  level: SoundCheckLevel;
}

/**
 * The sound for today's lesson:
 * 1. a sound the child has started on the ladder and not mastered yet, the furthest along
 *    first, so work goes on where it stopped;
 * 2. otherwise a sound the last check found not clear, "not steady yet" before "not yet",
 *    because a sound that sometimes comes out is the quickest to settle;
 * 3. otherwise the first sound not mastered, and if all are mastered, the first sound.
 */
export function pickDailySound(
  sounds: SoundPractice[],
  ladders: LadderPlace[],
  lastCheck: CheckedSound[],
): SoundPractice | undefined {
  const placeOf = (sound: SoundPractice) => ladders.find((entry) => entry.sound === sound.id);
  const isMastered = (sound: SoundPractice) => (placeOf(sound)?.step ?? 0) >= sound.steps.length;

  const started = sounds
    .filter((sound) => {
      const place = placeOf(sound);
      return !!place && (place.step > 0 || place.streak > 0) && !isMastered(sound);
    })
    .sort((a, b) => (placeOf(b)?.step ?? 0) - (placeOf(a)?.step ?? 0));
  if (started[0]) {
    return started[0];
  }

  for (const level of ['unstable', 'notYet'] as const) {
    const found = sounds.find(
      (sound) =>
        !isMastered(sound) &&
        lastCheck.some((entry) => entry.sound === sound.id && entry.level === level),
    );
    if (found) {
      return found;
    }
  }

  return sounds.find((sound) => !isMastered(sound)) ?? sounds[0];
}

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

/** Whether a lesson was done on the same calendar day as `now`, in the phone's time zone. */
export function isSameDay(iso: string, now: Date): boolean {
  return dayKey(new Date(iso)) === dayKey(now);
}

/**
 * Days in a row with a lesson, counted in the phone's time zone. A streak that ended
 * yesterday still counts until today is over, so the child can keep it going today.
 */
export function dayStreak(lessonDates: string[], now: Date): number {
  const days = new Set(lessonDates.map((iso) => dayKey(new Date(iso))));
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!days.has(dayKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  let streak = 0;
  while (days.has(dayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/** Stars for the whole lesson from the share of right tries: 3 from 80 %, 2 from 50 %. */
export function lessonStars(correct: number, total: number): number {
  if (total <= 0) {
    return 1;
  }
  const share = correct / total;
  return share >= 0.8 ? 3 : share >= 0.5 ? 2 : 1;
}
