// Run with `npm test` (Node 22.6 or newer: it runs the TypeScript file directly).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { coachLine, trySlip } from '../src/utils/ra-coach.ts';
import { mistakeTip } from '../src/utils/sound-mistake.ts';

const base = {
  isCorrect: true,
  rightInRow: 1,
  missesInRow: 0,
  afterMiss: false,
  sound: 'р',
  slip: null,
  heardLabel: (ipa) => (ipa === 'l' ? 'л' : ipa),
  tip: null,
  turn: 0,
};

test('praises a right try and varies the line by turn', () => {
  assert.deepEqual(coachLine(base), { key: 'coach.praise0' });
  assert.deepEqual(coachLine({ ...base, turn: 5 }), { key: 'coach.praise1' });
});

test('counts a streak every third right try in a row', () => {
  assert.deepEqual(coachLine({ ...base, rightInRow: 3 }), {
    key: 'coach.streak',
    values: { count: 3 },
  });
  assert.equal(coachLine({ ...base, rightInRow: 4 }).key, 'coach.praise0');
  assert.equal(coachLine({ ...base, rightInRow: 6 }).key, 'coach.streak');
});

test('cheers when a try right after a miss comes out right', () => {
  assert.deepEqual(coachLine({ ...base, afterMiss: true }), { key: 'coach.fixed' });
});

test('says what came out instead, with a tip', () => {
  const line = coachLine({
    ...base,
    isCorrect: false,
    rightInRow: 0,
    missesInRow: 1,
    slip: { heard: 'l' },
    tip: 'rToL',
  });
  assert.deepEqual(line, {
    key: 'coach.heard',
    values: { sound: 'р', heard: 'л' },
    tipKey: 'coach.tips.rToL',
  });
});

test('says the sound was left out, with the general tip when none fits', () => {
  const line = coachLine({
    ...base,
    isCorrect: false,
    rightInRow: 0,
    missesInRow: 2,
    slip: { heard: null },
  });
  assert.deepEqual(line, {
    key: 'coach.dropped',
    values: { sound: 'р' },
    tipKey: 'coach.tips.general',
  });
});

test('asks to try again when the swap is unknown', () => {
  const miss = { ...base, isCorrect: false, rightInRow: 0, missesInRow: 1 };
  assert.deepEqual(coachLine(miss), { key: 'coach.tryAgain0' });
  assert.deepEqual(coachLine({ ...miss, sound: null, slip: { heard: 'l' }, turn: 4 }), {
    key: 'coach.tryAgain1',
  });
});

test('suggests a rest after three misses in a row', () => {
  const line = coachLine({
    ...base,
    isCorrect: false,
    rightInRow: 0,
    missesInRow: 3,
    slip: { heard: 'l' },
  });
  assert.deepEqual(line, { key: 'coach.rest' });
});

test('finds the swapped or missing practice sound in the try', () => {
  const feedback = (alignment, indices = [0]) => ({
    isCorrect: false,
    alignment,
    target: { sound: 'р', ipa: 'r', indices, position: 'start', correct: 0, total: 1 },
  });
  assert.deepEqual(
    trySlip(
      feedback([
        { status: 'substituted', expected: 'р', expectedIpa: 'r', heard: 'l', index: 0 },
        { status: 'match', expected: 'а', expectedIpa: 'a', heard: 'a', index: 1 },
      ]),
    ),
    { heard: 'l' },
  );
  assert.deepEqual(
    trySlip(feedback([{ status: 'deleted', expected: 'р', expectedIpa: 'r', heard: null, index: 0 }])),
    { heard: null },
  );
  // A slip on another sound of the word is not the practice sound's.
  assert.equal(
    trySlip(
      feedback([
        { status: 'match', expected: 'р', expectedIpa: 'r', heard: 'r', index: 0 },
        { status: 'substituted', expected: 'а', expectedIpa: 'a', heard: 'o', index: 1 },
      ]),
    ),
    null,
  );
  assert.equal(trySlip(null), null);
  assert.equal(trySlip({ isCorrect: false }), null);
});

test('every locale has every line and every tip Ra can say', () => {
  const tips = new Set();
  for (const family of ['r', 'l', 's', 'sh', 'ch', 'th', 'k', 'other']) {
    for (const kind of ['l', 'y', 'w', 'sh', 's', 'th', 'throat', 't', 'f', 'ts', 'k', 'other', 'dropped']) {
      tips.add(mistakeTip(family, kind));
    }
  }
  const lines = [
    'praise0', 'praise1', 'praise2', 'praise3', 'streak', 'fixed', 'heard', 'dropped',
    'tryAgain0', 'tryAgain1', 'tryAgain2', 'rest',
  ];
  for (const lang of ['en', 'ru', 'kz', 'ja']) {
    const coach = JSON.parse(
      readFileSync(new URL(`../src/i18n/locales/${lang}.json`, import.meta.url), 'utf8'),
    ).coach;
    for (const line of lines) {
      assert.ok(coach[line], `${lang} coach.${line}`);
    }
    for (const tip of tips) {
      assert.ok(coach.tips[tip], `${lang} coach.tips.${tip}`);
    }
  }
});
