/**
 * The ladder rule of "Sounds" practice, as speech therapists move a child through one
 * sound: a practice run passes with 5 of 6 right; two passing runs in a row move the
 * child one step up; a run under half right moves one step back. Reaching step `steps`
 * (one past the last) means the sound is mastered.
 */
export const PASS_SHARE = 5 / 6;
export const FAIL_SHARE = 0.5;
export const RUNS_TO_MOVE_UP = 2;

export interface LadderState {
  step: number;
  streak: number;
}

export type LadderMove = 'up' | 'down' | 'stay';

export interface LadderRun {
  /** The step the run was on; a run on another step than the stored one changes nothing. */
  step: number;
  correct: number;
  total: number;
  /** How many steps this sound has in the child's language. */
  steps: number;
}

export function applyLadderRun(
  state: LadderState,
  run: LadderRun,
): LadderState & { move: LadderMove; passed: boolean } {
  const steps = Math.max(1, run.steps);
  const current = Math.min(Math.max(0, state.step), steps);
  if (run.step !== current || run.total <= 0) {
    return { step: current, streak: state.streak, move: 'stay', passed: false };
  }
  const share = Math.min(run.correct, run.total) / run.total;

  if (share >= PASS_SHARE) {
    if (current >= steps) {
      // Practising a mastered sound again keeps it mastered.
      return { step: current, streak: 0, move: 'stay', passed: true };
    }
    const streak = state.streak + 1;
    if (streak >= RUNS_TO_MOVE_UP) {
      return { step: current + 1, streak: 0, move: 'up', passed: true };
    }
    return { step: current, streak, move: 'stay', passed: true };
  }
  if (share < FAIL_SHARE && current > 0) {
    return { step: current - 1, streak: 0, move: 'down', passed: false };
  }
  return { step: current, streak: 0, move: 'stay', passed: false };
}
