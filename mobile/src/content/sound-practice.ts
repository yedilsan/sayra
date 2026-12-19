import type { Lang } from '@/types';

/**
 * The steps of one sound, in the order a speech therapist goes through them: open
 * syllables ("ра"), closed syllables ("ар", Russian and Kazakh), the sound at the start of
 * a word, in the middle, then at the end.
 */
export type SoundStep = 'syllables' | 'reverse' | 'start' | 'middle' | 'end';

export const SOUND_STEP_ORDER: SoundStep[] = ['syllables', 'reverse', 'start', 'middle', 'end'];

/** Tries in one practice run on a step; the ladder counts how many of them were right. */
export const TRIES_PER_RUN = 6;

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
  /** The ladder of this sound: its steps in order, each with 3 syllables or words. */
  steps: SoundStep[];
  items: SoundPracticeItem[];
}

type StepLists = Partial<Record<SoundStep, string[]>>;

function practice(id: string, lists: StepLists): SoundPractice {
  const steps = SOUND_STEP_ORDER.filter((step) => (lists[step]?.length ?? 0) > 0);
  return {
    id,
    label: id,
    steps,
    items: steps.flatMap((step) => (lists[step] ?? []).map((word) => ({ word, step }))),
  };
}

/**
 * Step-by-step practice for each sound, the way speech therapists check one. Each step has
 * three syllables or words, short and easy to picture for children 2–6, with the sound once.
 *
 * - English, Russian and Kazakh are scored by phone-service (ZIPA), only on the practice
 *   sound; every syllable and word must be in its lexicon or readable by its rules
 *   (phone-service/tests/test_sound_practice.py checks this file). Russian words that are
 *   not in the lexicon carry a stress mark (U+0301) so the rules can read them; it is not shown.
 * - Closed syllables ("ар", "ош") are only in Russian and Kazakh: in English most of them are
 *   real words ("or", "us"), and Japanese syllables always end in a vowel.
 * - Japanese has no ZIPA model yet: the whole word is scored by the cloud engine. Words end
 *   in a vowel, so "at the end" means the last syllable (さくら).
 * - Russian ж and з are left out for now: at the end of a word they sound like ш and с.
 */
const SOUND_PRACTICE: Partial<Record<Lang, SoundPractice[]>> = {
  EN: [
    practice('r', {
      syllables: ['ra', 'ro', 'ru'],
      start: ['rabbit', 'rain', 'rose'],
      middle: ['carrot', 'parrot', 'zebra'],
      end: ['car', 'star', 'door'],
    }),
    practice('sh', {
      syllables: ['sha', 'sho', 'shu'],
      start: ['shoe', 'sheep', 'ship'],
      middle: ['fishing', 'cushion', 'washing'],
      end: ['fish', 'brush', 'dish'],
    }),
    practice('l', {
      syllables: ['la', 'lo', 'lu'],
      start: ['lion', 'leaf', 'lamp'],
      middle: ['balloon', 'jelly', 'yellow'],
      end: ['ball', 'bell', 'doll'],
    }),
    practice('s', {
      syllables: ['sa', 'so', 'su'],
      start: ['sun', 'sock', 'soap'],
      middle: ['pencil', 'basket', 'castle'],
      end: ['bus', 'house', 'dress'],
    }),
    practice('th', {
      syllables: ['tha', 'tho', 'thu'],
      start: ['thumb', 'three', 'thorn'],
      middle: ['toothbrush', 'birthday', 'bathtub'],
      end: ['teeth', 'mouth', 'bath'],
    }),
  ],
  RU: [
    practice('р', {
      syllables: ['ра', 'ро', 'ру'],
      reverse: ['ар', 'ор', 'ур'],
      start: ['ры\u0301ба', 'рука\u0301', 'рак'],
      middle: ['коро\u0301ва', 'воро\u0301на', 'гора\u0301'],
      end: ['топо\u0301р', 'кома\u0301р', 'сыр'],
    }),
    practice('л', {
      syllables: ['ла', 'ло', 'лу'],
      reverse: ['ал', 'ол', 'ул'],
      start: ['ла\u0301мпа', 'ло\u0301дка', 'лук'],
      middle: ['молоко\u0301', 'пила\u0301', 'бе\u0301лка'],
      end: ['стол', 'пена\u0301л', 'пол'],
    }),
    practice('с', {
      syllables: ['са', 'со', 'су'],
      reverse: ['ас', 'ос', 'ус'],
      start: ['сок', 'су\u0301мка', 'са\u0301ни'],
      middle: ['оса\u0301', 'коса\u0301', 'посу\u0301да'],
      end: ['нос', 'анана\u0301с', 'авто\u0301бус'],
    }),
    practice('ш', {
      syllables: ['ша', 'шо', 'шу'],
      reverse: ['аш', 'ош', 'уш'],
      start: ['ша\u0301пка', 'шу\u0301ба', 'шар'],
      middle: ['ко\u0301шка', 'ми\u0301шка', 'маши\u0301на'],
      end: ['мышь', 'малы\u0301ш', 'каранда\u0301ш'],
    }),
    practice('ч', {
      syllables: ['ча', 'чу', 'чи'],
      reverse: ['ач', 'оч', 'уч'],
      start: ['ча\u0301йник', 'ча\u0301шка', 'часы\u0301'],
      middle: ['очки\u0301', 'бо\u0301чка', 'ту\u0301чка'],
      end: ['мяч', 'ключ', 'врач'],
    }),
  ],
  KZ: [
    practice('р', {
      syllables: ['ра', 'ро', 'ры'],
      reverse: ['ар', 'ор', 'ыр'],
      start: ['ракета', 'радио', 'робот'],
      middle: ['арыстан', 'сары', 'қарындаш'],
      end: ['қар', 'жер', 'бір'],
    }),
    practice('с', {
      syllables: ['са', 'сы', 'су'],
      reverse: ['ас', 'ос', 'ыс'],
      start: ['сабын', 'сиыр', 'сағат'],
      middle: ['қасық', 'есік', 'мысық'],
      end: ['тіс', 'бас', 'құс'],
    }),
    practice('ш', {
      syllables: ['ша', 'шы', 'шу'],
      reverse: ['аш', 'ош', 'ыш'],
      start: ['шар', 'шелек', 'шам'],
      middle: ['күшік', 'қошқар', 'ешкі'],
      end: ['ағаш', 'кеш', 'күш'],
    }),
    practice('л', {
      syllables: ['ла', 'лы', 'лу'],
      reverse: ['ал', 'ол', 'ыл'],
      start: ['лақ', 'лимон', 'лашын'],
      middle: ['алма', 'балық', 'қалам'],
      end: ['қол', 'гүл', 'көл'],
    }),
    practice('қ', {
      syllables: ['қа', 'қы', 'қу'],
      reverse: ['ақ', 'оқ', 'ық'],
      start: ['қаз', 'қоян', 'қыз'],
      middle: ['бақа', 'сақал', 'тақта'],
      end: ['балық', 'тауық', 'аяқ'],
    }),
  ],
  JA: [
    practice('ら', {
      syllables: ['ら', 'り', 'る'],
      start: ['りんご', 'らいおん', 'らっぱ'],
      middle: ['てれび', 'からす', 'いるか'],
      end: ['さくら', 'とら', 'ほたる'],
    }),
    practice('さ', {
      syllables: ['さ', 'す', 'そ'],
      start: ['さかな', 'すいか', 'そら'],
      middle: ['うさぎ', 'おさら', 'ぱそこん'],
      end: ['いす', 'かさ', 'なす'],
    }),
    practice('か', {
      syllables: ['か', 'く', 'こ'],
      start: ['かさ', 'くま', 'こあら'],
      middle: ['まくら', 'いくら', 'おかし'],
      end: ['ねこ', 'たこ', 'すいか'],
    }),
    practice('し', {
      syllables: ['しゃ', 'し', 'しょ'],
      start: ['しか', 'しろくま', 'しまうま'],
      middle: ['けしごむ', 'あしか', 'はしご'],
      end: ['うし', 'ぼうし', 'むし'],
    }),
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

/** The syllables or words of one step of a sound. */
export function getStepItems(sound: SoundPractice, step: SoundStep): SoundPracticeItem[] {
  return sound.items.filter((item) => item.step === step);
}

/**
 * The tries of one practice run: the step's items over and over until there are
 * `TRIES_PER_RUN` of them ("ра, ро, ру, ра, ро, ру"). A mastered sound (`stepIndex` past
 * the last step) gets a review run: two items from each step, taken in turn.
 */
export function buildRunItems(sound: SoundPractice, stepIndex: number): SoundPracticeItem[] {
  const pool =
    stepIndex >= sound.steps.length
      ? sound.steps.flatMap((step) => getStepItems(sound, step).slice(0, 2))
      : getStepItems(sound, sound.steps[Math.max(0, stepIndex)] ?? sound.steps[0]);
  if (pool.length === 0) {
    return [];
  }
  if (stepIndex >= sound.steps.length) {
    return pool;
  }
  return Array.from({ length: TRIES_PER_RUN }, (_, i) => pool[i % pool.length]);
}
