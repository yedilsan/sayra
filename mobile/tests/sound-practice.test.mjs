// Run with `npm test` (Node 22.6 or newer: it runs the TypeScript file directly).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  displayWord,
  getSoundPractice,
  getSoundPractices,
  usesSoundSteps,
} from '../src/content/sound-practice.ts';

const LANGS = ['EN', 'RU', 'KZ', 'JA'];
const ORDER = ['syllables', 'start', 'middle', 'end'];

test('every app language has step-by-step sounds', () => {
  for (const lang of LANGS) {
    assert.ok(usesSoundSteps(lang), lang);
    assert.ok(getSoundPractices(lang).length >= 4, lang);
  }
});

test('each sound goes syllables, start, middle, end, in that order', () => {
  for (const lang of LANGS) {
    for (const sound of getSoundPractices(lang)) {
      const steps = sound.items.map((item) => item.step);
      const firstOf = ORDER.map((step) => steps.indexOf(step));
      assert.ok(firstOf.every((at) => at >= 0), `${lang} ${sound.id}: a step is missing`);
      assert.deepEqual([...firstOf].sort((a, b) => a - b), firstOf, `${lang} ${sound.id}`);
      assert.equal(new Set(sound.items.map((item) => item.word)).size, sound.items.length);
    }
  }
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
