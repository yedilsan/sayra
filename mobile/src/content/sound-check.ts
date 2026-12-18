import type { SoundPractice, SoundStep } from '@/content/sound-practice';
import type { Lang } from '@/types';

/**
 * "Sound check": the first thing a speech therapist does. The child says 4 words for each
 * practice sound (two with the sound at the start, one in the middle, one at the end), and
 * each sound gets a level. Words come from the "Sounds" lists, so they are all scored by
 * the same engine, one sound per word.
 */
export type SoundCheckLevel = 'clear' | 'unstable' | 'notYet';

export interface SoundCheckItem {
  word: string;
  step: SoundStep;
  targetSound: string;
}

export interface SoundCheckResult {
  sound: string;
  correct: number;
  total: number;
  level: SoundCheckLevel;
}

/** At least this share right is "clear"; the backend uses the same rule (sound-check.ts). */
export const CLEAR_SHARE = 0.75;

/** Which words of a sound go into the check, in the order they are asked. */
const CHECK_PICKS: [SoundStep, number][] = [
  ['start', 0],
  ['middle', 0],
  ['end', 0],
  ['start', 1],
];

/**
 * The check's words, from a language's practice sounds (`getSoundPractices(lang)`). They go
 * round the sounds ("рыба, лампа, сок…") so the child does not say the same sound four times
 * in a row, which would make it easier than in real speech.
 */
export function buildSoundCheckItems(sounds: SoundPractice[]): SoundCheckItem[] {
  return CHECK_PICKS.flatMap(([step, at]) =>
    sounds.flatMap((sound) => {
      const item = sound.items.filter((entry) => entry.step === step)[at];
      return item ? [{ word: item.word, step, targetSound: sound.id }] : [];
    }),
  );
}

export function soundCheckLevel(correct: number, total: number): SoundCheckLevel {
  if (total <= 0) {
    return 'notYet';
  }
  const share = Math.min(Math.max(0, correct), total) / total;
  if (share >= CLEAR_SHARE) {
    return 'clear';
  }
  return share > 0 ? 'unstable' : 'notYet';
}

/** Each sound's count and level, in the order of the "Sounds" list. `results[i]` is item i. */
export function summarizeSoundCheck(
  items: { targetSound?: string }[],
  results: Record<number, { isCorrect: boolean } | undefined>,
): SoundCheckResult[] {
  const order: string[] = [];
  const counts = new Map<string, { correct: number; total: number }>();
  items.forEach(({ targetSound }, index) => {
    if (!targetSound) {
      return;
    }
    if (!counts.has(targetSound)) {
      order.push(targetSound);
      counts.set(targetSound, { correct: 0, total: 0 });
    }
    const count = counts.get(targetSound)!;
    count.total += 1;
    if (results[index]?.isCorrect) {
      count.correct += 1;
    }
  });
  return order.map((sound) => {
    const { correct, total } = counts.get(sound)!;
    return { sound, correct, total, level: soundCheckLevel(correct, total) };
  });
}

/**
 * By what age (in years) most children say each sound clearly. Russian: the age table that
 * Russian speech therapists use (с by 4, шипящие and л by 5, р by 6). English: McLeod & Crowe
 * (2018), consonant acquisition across 27 languages. Kazakh and Japanese have no checked
 * table yet, so they get no age notes.
 */
const SOUND_NORMS: Partial<Record<Lang, Record<string, number>>> = {
  RU: { с: 4, ш: 5, ч: 5, л: 5, р: 6 },
  EN: { s: 5, sh: 5, l: 5, r: 6, th: 7 },
};

export function hasSoundNorms(lang: Lang): boolean {
  return SOUND_NORMS[lang] !== undefined;
}

export type NormNote =
  /** Not clear yet, and still usual at this age. */
  | { kind: 'stillUsual'; normAge: number }
  /** Not clear, and most children of this age already say it clearly. */
  | { kind: 'usuallyClear'; normAge: number };

/**
 * A note on a sound that is not clear yet, compared with the age table. It is a hint for
 * the parent, never a verdict. No note for a clear sound, an unknown age or a language
 * without a table.
 */
export function normNote(
  lang: Lang,
  result: SoundCheckResult,
  childAge: number | undefined,
): NormNote | null {
  const normAge = SOUND_NORMS[lang]?.[result.sound];
  if (result.level === 'clear' || normAge === undefined || childAge === undefined) {
    return null;
  }
  return childAge < normAge ? { kind: 'stillUsual', normAge } : { kind: 'usuallyClear', normAge };
}

/** Two checks at least this many days apart have to agree before the app suggests a specialist. */
export const SPECIALIST_CHECK_GAP_DAYS = 7;

export interface SpecialistHint {
  /** Sounds that were not clear in both checks although most children of this age say them. */
  sounds: string[];
  /** When the earlier and the later check were done (ISO). */
  firstAt: string;
  lastAt: string;
}

/**
 * "It may be worth seeing a speech therapist": only when the newest check and a check at
 * least a week before it both found a sound not clear that most children of this age already
 * say clearly. A soft hint for the parent, never a verdict. Nothing for a language without an
 * age table (Kazakh, Japanese) or an unknown age.
 */
export function specialistHint(
  lang: Lang,
  checks: { createdAt: string; results: SoundCheckResult[] }[],
  childAge: number | undefined,
): SpecialistHint | null {
  if (!hasSoundNorms(lang) || childAge === undefined || checks.length < 2) {
    return null;
  }
  const sorted = [...checks].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const last = sorted[0];
  const gapMs = SPECIALIST_CHECK_GAP_DAYS * 86_400_000;
  const earlier = sorted.find(
    (check) => new Date(last.createdAt).getTime() - new Date(check.createdAt).getTime() >= gapMs,
  );
  if (!earlier) {
    return null;
  }
  const behind = (result: SoundCheckResult) =>
    normNote(lang, result, childAge)?.kind === 'usuallyClear';
  const sounds = last.results
    .filter(behind)
    .map((result) => result.sound)
    .filter((sound) =>
      earlier.results.some((result) => result.sound === sound && behind(result)),
    );
  return sounds.length > 0 ? { sounds, firstAt: earlier.createdAt, lastAt: last.createdAt } : null;
}
