/**
 * The usual mistake with a sound, in plain words for a parent: "In 7 of 10 tries «с»
 * sounded like «ш»", with a tip that fits that swap. Built from the per-sound summary the
 * backend sends (what was heard instead over the last two weeks). No diagnoses, only what
 * was heard. Pure functions, no React, so they can be tested with `node --test`.
 */
import type { SoundProgress } from '@/types';

/** Fewer tries than this say little about a habit, so nothing is shown. */
export const MIN_TRIES_FOR_PATTERN = 3;
/** The same swap has to come up at least this often… */
export const MIN_SAME_MISTAKE = 2;
/** …and in at least this share of the tries. */
export const MIN_MISTAKE_SHARE = 0.3;

/** What kind of sound came out instead, for choosing a tip. */
export type MistakeKind =
  | 'l'
  | 'y'
  | 'w'
  | 'sh'
  | 's'
  | 'th'
  | 'throat'
  | 't'
  | 'f'
  | 'ts'
  | 'k'
  | 'other'
  | 'dropped';

/** Sound families, so "r" and "р" share their tips. */
export type SoundFamily = 'r' | 'l' | 's' | 'sh' | 'ch' | 'th' | 'k' | 'other';

export interface MistakePattern {
  sound: string;
  /** The sound heard instead, as the engine wrote it (IPA), or null when it was left out. */
  heard: string | null;
  /** Tries with this mistake, over both weeks. */
  count: number;
  /** All tries with the sound, over both weeks. */
  total: number;
  kind: MistakeKind;
  family: SoundFamily;
  /** Name of the tip text under `profile.mistakeTips`. */
  tip: string;
}

const FAMILY: Record<string, SoundFamily> = {
  r: 'r',
  р: 'r',
  l: 'l',
  л: 'l',
  s: 's',
  с: 's',
  sh: 'sh',
  ш: 'sh',
  ч: 'ch',
  th: 'th',
  қ: 'k',
};

export function soundFamily(sound: string): SoundFamily {
  return FAMILY[sound] ?? 'other';
}

// Longest first, so "ts" wins over "t".
const KIND_OF_IPA: [string, MistakeKind][] = [
  ['ts', 'ts'],
  ['tɕ', 'ts'],
  ['tʃ', 'ts'],
  ['l', 'l'],
  ['ɫ', 'l'],
  ['ʎ', 'l'],
  ['j', 'y'],
  ['ʝ', 'y'],
  ['w', 'w'],
  ['ʋ', 'w'],
  ['v', 'w'],
  ['β', 'w'],
  ['ʃ', 'sh'],
  ['ʂ', 'sh'],
  ['ɕ', 'sh'],
  ['ʒ', 'sh'],
  ['ʐ', 'sh'],
  ['s', 's'],
  ['z', 's'],
  ['θ', 'th'],
  ['ð', 'th'],
  ['ʁ', 'throat'],
  ['ʀ', 'throat'],
  ['ɣ', 'throat'],
  ['χ', 'throat'],
  ['ɢ', 'throat'],
  ['t', 't'],
  ['d', 't'],
  ['f', 'f'],
  ['k', 'k'],
  ['c', 'k'],
  ['g', 'k'],
  ['ɡ', 'k'],
];

/** "ʂ" -> "sh", "lʲ" -> "l", "ʁ" -> "throat". Marks like ʲ and ː are ignored. */
export function mistakeKind(heard: string | null): MistakeKind {
  if (heard === null) return 'dropped';
  const bare = heard.normalize('NFD').replace(/[̀-ͯːˑˈˌʰʷʲˠˤ˞̩̯]/g, '');
  const hit = KIND_OF_IPA.find(([symbol]) => bare.startsWith(symbol));
  return hit ? hit[1] : 'other';
}

// Tips that fit a family and a kind of swap. Anything else gets the family's general tip.
const TIPS: Partial<Record<SoundFamily, Partial<Record<MistakeKind, string>>>> = {
  r: { l: 'rToL', y: 'rToL', w: 'rToW', throat: 'rThroat', dropped: 'dropped' },
  l: { w: 'lToW', y: 'lToY', dropped: 'dropped' },
  s: { sh: 'sToSh', th: 'sToTh', t: 'sToT', f: 'sToTh', dropped: 'dropped' },
  sh: { s: 'shToS', dropped: 'dropped' },
  ch: { ts: 'chToTs', t: 'chToTs', sh: 'chToSh', s: 'chToTs', dropped: 'dropped' },
  th: { f: 'thToF', s: 'thToF', t: 'thToF', dropped: 'dropped' },
  k: { k: 'kToK', dropped: 'dropped' },
};

export function mistakeTip(family: SoundFamily, kind: MistakeKind): string {
  return TIPS[family]?.[kind] ?? (kind === 'dropped' ? 'dropped' : 'general');
}

/**
 * The swap that keeps coming up with a sound, or null when there is not enough to go on
 * or no swap stands out. A sound left out counts as a swap of its own.
 */
export function mistakePattern(progress: SoundProgress): MistakePattern | null {
  const total = progress.thisWeek.attempts + progress.lastWeek.attempts;
  if (total < MIN_TRIES_FOR_PATTERN) return null;

  const options: { heard: string | null; count: number }[] = [
    ...(progress.heardInstead ?? []).map((slip) => ({ heard: slip.heard, count: slip.count })),
    { heard: null, count: progress.dropped ?? 0 },
  ];
  // Most common first; a heard sound wins a tie over "left out", since its tip says more.
  const best = options.reduce<{ heard: string | null; count: number } | null>(
    (top, option) =>
      top === null || option.count > top.count || (option.count === top.count && top.heard === null)
        ? option
        : top,
    null,
  );
  if (!best || best.count < MIN_SAME_MISTAKE || best.count < MIN_MISTAKE_SHARE * total) {
    return null;
  }

  const family = soundFamily(progress.sound);
  const kind = mistakeKind(best.heard);
  return {
    sound: progress.sound,
    heard: best.heard,
    count: Math.min(best.count, total),
    total,
    kind,
    family,
    tip: mistakeTip(family, kind),
  };
}
