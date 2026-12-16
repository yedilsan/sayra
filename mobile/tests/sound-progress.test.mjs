// Run with `npm test` (Node 22.6 or newer: it runs the TypeScript file directly).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { soundProgressRow, soundProgressRows, weekPercent } from '../src/utils/sound-progress.ts';

const progress = (sound, thisWeek, lastWeek) => ({
  sound,
  language: 'EN',
  thisWeek: { correct: thisWeek[0], attempts: thisWeek[1] },
  lastWeek: { correct: lastWeek[0], attempts: lastWeek[1] },
});

test('percent of right attempts, none without attempts', () => {
  assert.equal(weekPercent({ correct: 2, attempts: 3 }), 67);
  assert.equal(weekPercent({ correct: 0, attempts: 0 }), null);
});

test('change against last week needs enough attempts in both weeks', () => {
  const up = soundProgressRow(progress('r', [8, 10], [5, 10]));
  assert.equal(up.percent, 80);
  assert.equal(up.change, 30);
  assert.equal(up.trend, 'up');
  assert.equal(up.level, 'good');

  const down = soundProgressRow(progress('sh', [3, 10], [6, 10]));
  assert.equal(down.trend, 'down');
  assert.equal(down.change, -30);
  assert.equal(down.level, 'practise');

  const same = soundProgressRow(progress('l', [6, 10], [3, 5]));
  assert.equal(same.trend, 'same');
  assert.equal(same.level, 'ok');

  const thin = soundProgressRow(progress('s', [1, 2], [3, 4]));
  assert.equal(thin.change, null);
  assert.equal(thin.trend, 'none');
  assert.equal(thin.lastPercent, 75);
});

test('sounds not tried this week go last', () => {
  const rows = soundProgressRows([
    progress('r', [0, 0], [1, 2]),
    progress('l', [1, 1], [0, 0]),
  ]);
  assert.deepEqual(rows.map((row) => row.sound), ['l', 'r']);
  assert.equal(rows[1].percent, null);
  assert.equal(rows[1].level, 'none');
  assert.deepEqual(soundProgressRows(undefined), []);
});
