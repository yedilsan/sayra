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
 * Words are short and easy to picture for children 2–6 and each has the sound once.
 *
 * - English, Russian and Kazakh are scored by phone-service (ZIPA), only on the practice
 *   sound; every syllable and word must be in its lexicon or readable by its rules
 *   (phone-service/tests/test_sound_practice.py checks this file). Russian words that are
 *   not in the lexicon carry a stress mark (U+0301) so the rules can read them; it is not shown.
 * - Japanese has no ZIPA model yet: the whole word is scored by the cloud engine. Words end
 *   in a vowel, so "at the end" means the last syllable (さくら).
 * - Russian ж and з are left out for now: at the end of a word they sound like ш and с.
 */
const SOUND_PRACTICE: Partial<Record<Lang, SoundPractice[]>> = {
  EN: [
    practice('r', ['ra', 'ro', 'ru'], ['rabbit', 'rain'], 'carrot', 'car'),
    practice('sh', ['sha', 'sho', 'shu'], ['shoe', 'sheep'], 'fishing', 'fish'),
    practice('l', ['la', 'lo', 'lu'], ['lion', 'leaf'], 'balloon', 'ball'),
    practice('s', ['sa', 'so', 'su'], ['sun', 'sock'], 'pencil', 'bus'),
    practice('th', ['tha', 'tho', 'thu'], ['thumb', 'three'], 'toothbrush', 'teeth'),
  ],
  RU: [
    practice('р', ['ра', 'ро', 'ру'], ['ры\u0301ба', 'рука\u0301'], 'коро\u0301ва', 'топо\u0301р'),
    practice('л', ['ла', 'ло', 'лу'], ['ла\u0301мпа', 'ло\u0301дка'], 'молоко\u0301', 'стол'),
    practice('с', ['са', 'со', 'су'], ['сок', 'су\u0301мка'], 'оса\u0301', 'нос'),
    practice('ш', ['ша', 'шо', 'шу'], ['ша\u0301пка', 'шу\u0301ба'], 'ко\u0301шка', 'мышь'),
    practice('ч', ['ча', 'чу', 'чи'], ['ча\u0301йник', 'ча\u0301шка'], 'о\u0301чки', 'мяч'),
  ],
  KZ: [
    practice('р', ['ра', 'ро', 'ры'], ['ракета', 'радио'], 'арыстан', 'қар'),
    practice('с', ['са', 'сы', 'су'], ['сабын', 'сиыр'], 'қасық', 'тіс'),
    practice('ш', ['ша', 'шы', 'шу'], ['шар', 'шелек'], 'күшік', 'ағаш'),
    practice('л', ['ла', 'лы', 'лу'], ['лақ', 'лимон'], 'алма', 'қол'),
    practice('қ', ['қа', 'қы', 'қу'], ['қаз', 'қоян'], 'бақа', 'балық'),
  ],
  JA: [
    practice('ら', ['ら', 'り', 'る'], ['りんご', 'らいおん'], 'てれび', 'さくら'),
    practice('さ', ['さ', 'す', 'そ'], ['さかな', 'すいか'], 'うさぎ', 'いす'),
    practice('か', ['か', 'く', 'こ'], ['かさ', 'くま'], 'ひこうき', 'ねこ'),
    practice('し', ['しゃ', 'し', 'しょ'], ['しか', 'しろくま'], 'けしごむ', 'うし'),
  ],
};

/** The word as the child sees it: without the stress mark that only helps phone-service. */
export function displayWord(word: string): string {
  return word.replace(/\u0301/g, '');
}

/**
 * Languages scored sound by sound (ZIPA), so the profile can show each sound's progress.
 * Japanese goes through the same steps but is scored as whole words.
 */
export function hasSoundScoring(lang: Lang): boolean {
  return lang === 'EN' || lang === 'RU' || lang === 'KZ';
}

/** Languages where "Sounds" goes through syllables and words (all app languages now). */
export function usesSoundSteps(lang: Lang): boolean {
  return (SOUND_PRACTICE[lang]?.length ?? 0) > 0;
}

export function getSoundPractices(lang: Lang): SoundPractice[] {
  return SOUND_PRACTICE[lang] ?? [];
}

export function getSoundPractice(lang: Lang, soundId: string | undefined): SoundPractice | undefined {
  return getSoundPractices(lang).find((sound) => sound.id === soundId);
}
