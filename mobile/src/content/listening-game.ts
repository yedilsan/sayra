import type { Lang } from '@/types';

/**
 * "Listen and pick": a game for hearing sounds apart, the way speech therapists train it
 * before (and alongside) saying them. The adult covers their mouth and says one word of a
 * pair that differs by one sound ("крыса" or "крыша"); the child taps the picture they heard.
 * No recordings: the parent's voice is the sound. Pure data and functions, no React, so they
 * can be tested with `node --test`.
 */

/** Words in one game. */
export const LISTEN_ROUND = 8;

export interface ListenWord {
  word: string;
  /** Picture for children who don't read yet. */
  emoji: string;
}

export interface ListenPair {
  /** The two sounds told apart, as shown to the parent ("р – л"). */
  contrast: string;
  words: [ListenWord, ListenWord];
}

const w = (word: string, emoji: string): ListenWord => ({ word, emoji });
const pair = (contrast: string, a: ListenWord, b: ListenWord): ListenPair => ({
  contrast,
  words: [a, b],
});

/** Pairs of real, picturable words that differ by one sound (minimal pairs). */
const PAIRS: Record<Lang, ListenPair[]> = {
  RU: [
    pair('р – л', w('рак', '🦞'), w('лак', '💅')),
    pair('р – л', w('рис', '🍚'), w('лис', '🦊')),
    pair('р – л', w('рожки', '🦌'), w('ложки', '🥄')),
    pair('с – ш', w('миска', '🥣'), w('мишка', '🧸')),
    pair('с – ш', w('крыса', '🐀'), w('крыша', '🏠')),
    pair('с – ш', w('усы', '🥸'), w('уши', '👂')),
    pair('с – з', w('коса', '💇'), w('коза', '🐐')),
    pair('с – з', w('суп', '🍲'), w('зуб', '🦷')),
    pair('ш – ж', w('шар', '🎈'), w('жар', '🔥')),
  ],
  EN: [
    pair('r – l', w('rock', '🪨'), w('lock', '🔒')),
    pair('r – l', w('rake', '🧹'), w('lake', '🏞️')),
    pair('r – l', w('right', '👉'), w('light', '💡')),
    pair('s – sh', w('sip', '🥤'), w('ship', '🚢')),
    pair('s – sh', w('sock', '🧦'), w('shock', '⚡')),
    pair('s – sh', w('sea', '🌊'), w('she', '👧')),
    pair('s – th', w('mouse', '🐭'), w('mouth', '👄')),
    pair('s – th', w('sink', '🚰'), w('think', '💭')),
    pair('f – th', w('fin', '🦈'), w('thin', '🥢')),
  ],
  KZ: [
    pair('с – з', w('қас', '🤨'), w('қаз', '🪿')),
    pair('с – з', w('тас', '🪨'), w('таз', '🪣')),
    pair('қ – к', w('қол', '✋'), w('көл', '🏞️')),
    pair('а – о', w('ат', '🐴'), w('от', '🔥')),
    pair('р – л', w('бар', '✅'), w('бал', '🍯')),
  ],
  JA: [
    pair('さ – た', w('さい', '🦏'), w('たい', '🐟')),
    pair('か – さ', w('かめ', '🐢'), w('さめ', '🦈')),
    pair('か – た', w('かに', '🦀'), w('たに', '🏞️')),
    pair('す – つ', w('なす', '🍆'), w('なつ', '☀️')),
  ],
};

export function listenPairs(lang: Lang): ListenPair[] {
  return PAIRS[lang] ?? [];
}

export interface ListenTrial {
  pair: ListenPair;
  /** Which word of the pair the adult says (0 or 1). */
  answer: 0 | 1;
  /** Whether the pair's pictures swap places on screen, so the answer is not always left. */
  swapped: boolean;
}

/**
 * One game: `count` words, going round the pairs in a shuffled order so every pair comes up
 * before any comes twice, with the word and its side picked at random.
 */
export function buildListenRound(
  lang: Lang,
  count = LISTEN_ROUND,
  random: () => number = Math.random,
): ListenTrial[] {
  const pairs = listenPairs(lang);
  if (pairs.length === 0) {
    return [];
  }
  const trials: ListenTrial[] = [];
  let order: ListenPair[] = [];
  while (trials.length < count) {
    if (order.length === 0) {
      order = shuffle(pairs, random);
      // Don't start a new pass with the pair that just came.
      const last = trials[trials.length - 1]?.pair;
      if (last && order.length > 1 && order[0] === last) {
        order.push(order.shift() as ListenPair);
      }
    }
    const next = order.shift() as ListenPair;
    trials.push({
      pair: next,
      answer: random() < 0.5 ? 0 : 1,
      swapped: random() < 0.5,
    });
  }
  return trials;
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface ListenContrastResult {
  contrast: string;
  correct: number;
  total: number;
}

/**
 * How the game went for each pair of sounds, in the order they first came up. The ones the
 * child mixed up most are the sounds to listen to again.
 */
export function summarizeListen(
  trials: ListenTrial[],
  picks: (0 | 1 | null)[],
): ListenContrastResult[] {
  const byContrast = new Map<string, ListenContrastResult>();
  trials.forEach((trial, index) => {
    const pick = picks[index];
    if (pick === null || pick === undefined) {
      return;
    }
    const entry = byContrast.get(trial.pair.contrast) ?? {
      contrast: trial.pair.contrast,
      correct: 0,
      total: 0,
    };
    entry.total += 1;
    if (pick === trial.answer) {
      entry.correct += 1;
    }
    byContrast.set(trial.pair.contrast, entry);
  });
  return [...byContrast.values()];
}

/** Stars for a game: 3 for 7 of 8 or better, 2 for at least 5 of 8, else 1. */
export function listenStars(correct: number, total: number): number {
  if (total === 0) {
    return 0;
  }
  const share = correct / total;
  return share >= 0.85 ? 3 : share >= 0.6 ? 2 : 1;
}
