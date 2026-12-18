/**
 * Scores for one pronunciation practice session: stars for a single try and the summary
 * shown after the last word. Pure functions, no React, so they can be tested with
 * `node --test`.
 */

/** The last checked try of one word in a session. */
export interface ItemResult {
  isCorrect: boolean;
  /** 0–100 from the server, or null when the check gives no number. */
  accuracy: number | null;
}

export interface SessionSummary {
  /** Words in the session. */
  total: number;
  /** Words that were said clearly. */
  correct: number;
  /** Average score over all words, 0–100. A word without a number counts 100 if clear, else 0. */
  score: number;
  stars: number;
}

/** 3 stars for a clean attempt, fewer as accuracy drops, none when little of the word was heard. */
export function accuracyToStars(accuracy: number | null, isCorrect: boolean): number {
  if (accuracy === null) {
    return isCorrect ? 3 : 1;
  }
  if (accuracy >= 85) {
    return 3;
  }
  if (accuracy >= 60) {
    return 2;
  }
  if (accuracy >= 30) {
    return 1;
  }
  // Under a third of the sounds right: most likely another word, or nothing.
  return 0;
}

/** A word's score, 0–100. */
export function itemScore(result: ItemResult): number {
  if (typeof result.accuracy === 'number' && Number.isFinite(result.accuracy)) {
    return Math.round(Math.min(100, Math.max(0, result.accuracy)));
  }
  return result.isCorrect ? 100 : 0;
}

/**
 * Sums up a session. `results` holds the last try of each word, by its place in the
 * session; a word with no try (none should be left at the end) counts as 0.
 */
export function summarizeSession(results: Record<number, ItemResult>, total: number): SessionSummary {
  if (total <= 0) {
    return { total: 0, correct: 0, score: 0, stars: 1 };
  }
  let correct = 0;
  let scoreSum = 0;
  for (let index = 0; index < total; index += 1) {
    const result = results[index];
    if (!result) {
      continue;
    }
    if (result.isCorrect) {
      correct += 1;
    }
    scoreSum += itemScore(result);
  }
  const score = Math.round(scoreSum / total);
  return { total, correct, score, stars: accuracyToStars(score, false) };
}
