import { applyLadderRun } from './sound-ladder';

const at = (step: number, streak = 0) => ({ step, streak });
const run = (step: number, correct: number, total = 6, steps = 5) => ({
  step,
  correct,
  total,
  steps,
});

describe('applyLadderRun', () => {
  it('moves up after two passing runs in a row (5 of 6)', () => {
    const first = applyLadderRun(at(0), run(0, 5));
    expect(first).toEqual({ step: 0, streak: 1, move: 'stay', passed: true });
    expect(applyLadderRun(first, run(0, 6))).toEqual({
      step: 1,
      streak: 0,
      move: 'up',
      passed: true,
    });
  });

  it('starts counting again after a run that did not pass', () => {
    expect(applyLadderRun(at(2, 1), run(2, 4))).toEqual({
      step: 2,
      streak: 0,
      move: 'stay',
      passed: false,
    });
  });

  it('moves one step back under half right, never below the first', () => {
    expect(applyLadderRun(at(3, 1), run(3, 2))).toMatchObject({
      step: 2,
      streak: 0,
      move: 'down',
    });
    expect(applyLadderRun(at(0), run(0, 0))).toMatchObject({
      step: 0,
      move: 'stay',
    });
  });

  it('marks the sound mastered past the last step and keeps it there', () => {
    expect(applyLadderRun(at(4, 1), run(4, 6))).toMatchObject({
      step: 5,
      move: 'up',
    });
    expect(applyLadderRun(at(5), run(5, 6))).toMatchObject({
      step: 5,
      move: 'stay',
    });
  });

  it('ignores a run on another step than the stored one', () => {
    expect(applyLadderRun(at(2, 1), run(0, 6))).toEqual({
      step: 2,
      streak: 1,
      move: 'stay',
      passed: false,
    });
  });
});
