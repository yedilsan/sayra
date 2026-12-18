// Run with `npm test` (Node 22.6 or newer: it runs the TypeScript file directly).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { accuracyToStars, itemScore, summarizeSession } from '../src/utils/session-summary.ts';

test('stars for one try', () => {
  assert.equal(accuracyToStars(90, false), 3);
  assert.equal(accuracyToStars(85, false), 3);
  assert.equal(accuracyToStars(70, true), 2);
  assert.equal(accuracyToStars(40, true), 1);
  assert.equal(accuracyToStars(30, false), 1);
  assert.equal(accuracyToStars(20, false), 0); // another word: no star
  assert.equal(accuracyToStars(null, true), 3);
  assert.equal(accuracyToStars(null, false), 1);
});

test('a word scores its accuracy, or 100/0 without a number', () => {
  assert.equal(itemScore({ isCorrect: false, accuracy: 72.4 }), 72);
  assert.equal(itemScore({ isCorrect: true, accuracy: 130 }), 100);
  assert.equal(itemScore({ isCorrect: true, accuracy: null }), 100);
  assert.equal(itemScore({ isCorrect: false, accuracy: null }), 0);
});

test('sums up a session of five words', () => {
  const results = {
    0: { isCorrect: true, accuracy: 95 },
    1: { isCorrect: true, accuracy: 90 },
    2: { isCorrect: false, accuracy: 40 },
    3: { isCorrect: true, accuracy: null },
    4: { isCorrect: false, accuracy: 55 },
  };
  assert.deepEqual(summarizeSession(results, 5), { total: 5, correct: 3, score: 76, stars: 2 });
});

test('a word without a try counts as 0, an empty session gives one star', () => {
  assert.deepEqual(summarizeSession({ 0: { isCorrect: true, accuracy: 100 } }, 2), {
    total: 2,
    correct: 1,
    score: 50,
    stars: 1,
  });
  assert.deepEqual(summarizeSession({}, 0), { total: 0, correct: 0, score: 0, stars: 1 });
});
