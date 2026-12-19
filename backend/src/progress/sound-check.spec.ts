import { soundCheckLevel } from './sound-check';

describe('soundCheckLevel', () => {
  it.each([
    [4, 4, 'clear'],
    [3, 4, 'clear'],
    [2, 4, 'unstable'],
    [1, 4, 'unstable'],
    [0, 4, 'notYet'],
    [5, 4, 'clear'],
    [0, 0, 'notYet'],
  ])('%i of %i is %s', (correct, total, level) => {
    expect(soundCheckLevel(correct, total)).toBe(level);
  });
});
