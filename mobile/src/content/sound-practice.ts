import type { Lang } from '@/types';

/** The three steps of one sound: syllables, then the sound at the start, then deeper in words. */
export type SoundStep = 'syllables' | 'start' | 'middle' | 'end';

export interface SoundPracticeItem {
  /** Sent to the backend as `targetWord` and shown to the child. */
  word: string;
  step: SoundStep;
}

export interface SoundPractice {
  /** Sent to the backend as `targetSound`; only this sound in each word is scored. */
  id: string;
  /** What the parent sees on the sound tile, e.g. "r" or "sh". */
  label: string;
  items: SoundPracticeItem[];
}

function practice(
  id: string,
  syllables: string[],
  start: string[],
  middle: string,
  end: string,
): SoundPractice {
  return {
    id,
    label: id,
    items: [
      ...syllables.map((word) => ({ word, step: 'syllables' as const })),
      ...start.map((word) => ({ word, step: 'start' as const })),
      { word: middle, step: 'middle' },
      { word: end, step: 'end' },
    ],
  };
}

/**
 * Step-by-step practice for each sound, the way speech therapists check one: syllables
 * ("ra", "ro", "ru"), the sound at the start of a word, then in the middle and at the end.
 * Words are short and easy to picture for children 2–6, each has the sound once, and all
 * of them (and the syllables) are in phone-service's English lexicon.
 */
const SOUND_PRACTICE: Partial<Record<Lang, SoundPractice[]>> = {
  EN: [
    practice('r', ['ra', 'ro', 'ru'], ['rabbit', 'rain'], 'carrot', 'car'),
    practice('sh', ['sha', 'sho', 'shu'], ['shoe', 'sheep'], 'fishing', 'fish'),
    practice('l', ['la', 'lo', 'lu'], ['lion', 'leaf'], 'balloon', 'ball'),
    practice('s', ['sa', 'so', 'su'], ['sun', 'sock'], 'pencil', 'bus'),
    practice('th', ['tha', 'tho', 'thu'], ['thumb', 'three'], 'toothbrush', 'teeth'),
  ],
};

/** Languages where "Sounds" goes through syllables and words; others keep single sounds. */
export function usesSoundSteps(lang: Lang): boolean {
  return (SOUND_PRACTICE[lang]?.length ?? 0) > 0;
}

export function getSoundPractices(lang: Lang): SoundPractice[] {
  return SOUND_PRACTICE[lang] ?? [];
}

export function getSoundPractice(lang: Lang, soundId: string | undefined): SoundPractice | undefined {
  return getSoundPractices(lang).find((sound) => sound.id === soundId);
}
