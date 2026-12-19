// Run with `npm test` (Node 22.6 or newer: it runs the TypeScript file directly).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  buildListenRound,
  LISTEN_ROUND,
  listenPairs,
  listenStars,
  summarizeListen,
} from '../src/content/listening-game.ts';

/** A repeatable stand-in for Math.random. */
function seeded(seed) {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

test('every language has pairs of two different words with a picture each', () => {
  for (const lang of ['EN', 'RU', 'KZ', 'JA']) {
    const pairs = listenPairs(lang);
    assert.ok(pairs.length >= 4, lang);
    const seen = new Set();
    for (const pair of pairs) {
      const [a, b] = pair.words;
      assert.notEqual(a.word, b.word);
      assert.ok(a.emoji && b.emoji, `${lang} ${a.word}`);
      assert.ok(pair.contrast.includes('–'));
      for (const word of [a.word, b.word]) {
        assert.ok(!seen.has(word), `${lang} ${word} twice`);
        seen.add(word);
      }
    }
  }
});

test('a game has 8 words and goes round every pair before repeating one', () => {
  const trials = buildListenRound('RU', LISTEN_ROUND, seeded(7));
  assert.equal(trials.length, 8);
  assert.equal(new Set(trials.map((trial) => trial.pair)).size, 8);

  const kz = buildListenRound('KZ', 8, seeded(3));
  const pairs = listenPairs('KZ');
  assert.equal(new Set(kz.slice(0, pairs.length).map((trial) => trial.pair)).size, pairs.length);
  for (let i = 1; i < kz.length; i += 1) {
    assert.notEqual(kz[i].pair, kz[i - 1].pair, 'same pair twice in a row');
  }
});

test('the said word and its side vary', () => {
  const trials = buildListenRound('EN', 40, seeded(11));
  assert.ok(trials.some((trial) => trial.answer === 0) && trials.some((trial) => trial.answer === 1));
  assert.ok(trials.some((trial) => trial.swapped) && trials.some((trial) => !trial.swapped));
});

test('sums up each pair of sounds in the order they came', () => {
  const [rl, ss] = [listenPairs('RU')[0], listenPairs('RU')[3]];
  const trials = [
    { pair: rl, answer: 0, swapped: false },
    { pair: ss, answer: 1, swapped: true },
    { pair: rl, answer: 1, swapped: false },
  ];
  assert.deepEqual(summarizeListen(trials, [0, 0, 1]), [
    { contrast: 'р – л', correct: 2, total: 2 },
    { contrast: 'с – ш', correct: 0, total: 1 },
  ]);
  assert.deepEqual(summarizeListen(trials, [null]), []);
});

test('gives stars by the share picked right', () => {
  assert.equal(listenStars(8, 8), 3);
  assert.equal(listenStars(7, 8), 3);
  assert.equal(listenStars(5, 8), 2);
  assert.equal(listenStars(4, 8), 1);
  assert.equal(listenStars(0, 0), 0);
});
