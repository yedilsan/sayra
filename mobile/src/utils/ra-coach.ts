/**
 * Ra as a coach: after each try the mascot says one short line to the child. Praise, a
 * cheer for fixing a sound, a streak, or after a miss what came out instead and one tip for
 * the tongue or lips. Ready phrases only (no AI, no keys). Pure functions, no React, so they
 * can be tested with `node --test`.
 */
import type { PronunciationFeedback } from '@/types';

/** Praise lines, taken in turn so the child does not hear the same one every time. */
export const PRAISE_LINES = 4;
/** "Try again" lines for a miss without a clear swap. */
export const TRY_AGAIN_LINES = 3;
/** Every this many right tries in a row, Ra counts the streak out loud. */
export const STREAK_STEP = 3;
/** After this many misses in a row, Ra suggests a short break for the tongue. */
export const REST_AFTER_MISSES = 3;

/** How the practice sound went wrong in one try. */
export interface TrySlip {
  /** What was heard instead (IPA), or null when the sound was left out. */
  heard: string | null;
}

export interface CoachInput {
  isCorrect: boolean;
  /** Right tries in a row, this one included (0 after a miss). */
  rightInRow: number;
  /** Misses in a row, this one included (0 after a right try). */
  missesInRow: number;
  /** The try before this one was a miss. */
  afterMiss: boolean;
  /** The practice sound's label ("р"), when only one sound is scored. */
  sound: string | null;
  /** How the practice sound went wrong, when only one sound is scored. */
  slip: TrySlip | null;
  /** Readable letters for the heard sound ("ʂ" -> "ш"). */
  heardLabel: (ipa: string) => string;
  /** Name of the tip for the slip (see `mistakeTip`), when there is a slip. */
  tip: string | null;
  /** Counts the tries, to vary the lines. */
  turn: number;
}

export interface CoachLine {
  /** i18n key of Ra's line. */
  key: string;
  values?: Record<string, string | number>;
  /** i18n key of a tip for the tongue or lips, said after the line. */
  tipKey?: string;
}

/** Ra's line after a try. */
export function coachLine(input: CoachInput): CoachLine {
  const { isCorrect, rightInRow, missesInRow, afterMiss, sound, slip, tip, turn } = input;
  if (isCorrect) {
    if (rightInRow >= STREAK_STEP && rightInRow % STREAK_STEP === 0) {
      return { key: 'coach.streak', values: { count: rightInRow } };
    }
    if (afterMiss) {
      return { key: 'coach.fixed' };
    }
    return { key: `coach.praise${turn % PRAISE_LINES}` };
  }

  if (missesInRow >= REST_AFTER_MISSES) {
    return { key: 'coach.rest' };
  }
  if (slip && sound) {
    const tipKey = `coach.tips.${tip ?? 'general'}`;
    return slip.heard === null
      ? { key: 'coach.dropped', values: { sound }, tipKey }
      : { key: 'coach.heard', values: { sound, heard: input.heardLabel(slip.heard) }, tipKey };
  }
  return { key: `coach.tryAgain${turn % TRY_AGAIN_LINES}` };
}

/**
 * How the practice sound went wrong in this try, from the engine's per-sound result: the
 * first place of the sound that was swapped or left out. Null when the sound was right, the
 * whole word was scored, or there is no per-sound data.
 */
export function trySlip(feedback: PronunciationFeedback | null): TrySlip | null {
  const indices = feedback?.target?.indices;
  if (!feedback?.alignment || !indices || indices.length === 0) {
    return null;
  }
  for (const item of feedback.alignment) {
    if (item.index === null || !indices.includes(item.index)) {
      continue;
    }
    if (item.status === 'deleted') {
      return { heard: null };
    }
    if (item.status === 'substituted' && item.heard) {
      return { heard: item.heard };
    }
  }
  return null;
}
