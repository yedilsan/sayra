// Run with `npm test` (Node 22.6 or newer: it runs the TypeScript file directly).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  buildRunItems,
  displayWord,
  getSoundPractice,
  getSoundPractices,
  usesSoundSteps,
} from '../src/content/sound-practice.ts';

const LANGS = ['EN', 'RU', 'KZ', 'JA'];
const ORDER = ['syllables', 'reverse', 'start', 'middle', 'end'];

test('every app language has step-by-step sounds', () => {
  for (const lang of LANGS) {
    assert.ok(usesSoundSteps(lang), lang);
    assert.ok(getSoundPractices(lang).length >= 4, lang);
  }
});

test('each sound goes up its steps in order, with 3 items on each', () => {
  for (const lang of LANGS) {
    // Closed syllables ("ар") only in Russian and Kazakh.
    const expected = lang === 'RU' || lang === 'KZ' ? ORDER : ORDER.filter((step) => step !== 'reverse');
    for (const sound of getSoundPractices(lang)) {
      assert.deepEqual(sound.steps, expected, `${lang} ${sound.id}`);
      assert.deepEqual(
        sound.items.map((item) => item.step),
        expected.flatMap((step) => [step, step, step]),
        `${lang} ${sound.id}`,
      );
      assert.equal(new Set(sound.items.map((item) => item.word)).size, sound.items.length);
    }
  }
});

test('a practice run is 6 tries of one step', () => {
  const r = getSoundPractice('RU', 'р');
  assert.deepEqual(
    buildRunItems(r, 1).map((item) => item.word),
    ['ар', 'ор', 'ур', 'ар', 'ор', 'ур'],
  );
  assert.ok(buildRunItems(r, 3).every((item) => item.step === 'middle'));
  // A step out of range below starts at the first step.
  assert.equal(buildRunItems(r, -1)[0].step, 'syllables');
});

test('a mastered sound gets a review: two items from every step', () => {
  const r = getSoundPractice('EN', 'r');
  assert.deepEqual(
    buildRunItems(r, r.steps.length).map((item) => item.word),
    ['ra', 'ro', 'rabbit', 'rain', 'carrot', 'parrot', 'car', 'star'],
  );
});

test('the practice letter is in every Russian and Kazakh word the child sees', () => {
  // English spelling hides sounds ("pencil" for s) and Japanese ids name a kana row
  // (ら for ら, り, る), so they are not checked letter by letter.
  for (const lang of ['RU', 'KZ']) {
    for (const sound of getSoundPractices(lang)) {
      for (const item of sound.items) {
        assert.ok(displayWord(item.word).includes(sound.id), `${lang} ${item.word}`);
      }
    }
  }
});

test('the stress mark is only sent, never shown', () => {
  assert.equal(displayWord('ры\u0301ба'), 'рыба');
  assert.equal(displayWord('rabbit'), 'rabbit');
  const fish = getSoundPractice('RU', 'р').items.find((item) => item.step === 'start');
  assert.equal(fish.word, 'ры\u0301ба');
  assert.equal(displayWord(fish.word), 'рыба');
});

test('an unknown sound or a language without sounds gives nothing', () => {
  assert.equal(getSoundPractice('RU', 'r'), undefined);
  assert.equal(getSoundPractice('EN', undefined), undefined);
});
