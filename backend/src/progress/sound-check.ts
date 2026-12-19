/**
 * Levels of a "sound check": the child says a few words for each sound (start, middle and
 * end of a word), and each sound gets a level from how many came out right.
 * - clear: at least 3 of 4 (75%)
 * - unstable: some right, but fewer than that
 * - notYet: none right
 * The mobile app shows the same levels (mobile/src/content/sound-check.ts).
 */
export type SoundCheckLevel = 'clear' | 'unstable' | 'notYet';

export const CLEAR_SHARE = 0.75;

export function soundCheckLevel(
  correct: number,
  total: number,
): SoundCheckLevel {
  if (total <= 0) {
    return 'notYet';
  }
  const share = Math.min(Math.max(0, correct), total) / total;
  if (share >= CLEAR_SHARE) {
    return 'clear';
  }
  return share > 0 ? 'unstable' : 'notYet';
}
