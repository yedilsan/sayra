// Run with `npm test` (Node 22.6 or newer: it runs the TypeScript file directly).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  buildSoundCheckItems,
  hasSoundNorms,
  normNote,
  soundCheckLevel,
  specialistHint,
  summarizeSoundCheck,
} from '../src/content/sound-check.ts';
import { getSoundPractice, getSoundPractices } from '../src/content/sound-practice.ts';

test('the check has 4 words for every sound of the language', () => {
  for (const lang of ['EN', 'RU', 'KZ', 'JA']) {
    const items = buildSoundCheckItems(getSoundPractices(lang));
    const sounds = getSoundPractices(lang);
    assert.equal(items.length, sounds.length * 4, lang);
    for (const sound of sounds) {
      const mine = items.filter((item) => item.targetSound === sound.id);
      assert.deepEqual(
        mine.map((item) => item.step),
        ['start', 'middle', 'end', 'start'],
        `${lang} ${sound.id}`,
      );
      for (const item of mine) {
        assert.ok(
          getSoundPractice(lang, sound.id).items.some((entry) => entry.word === item.word),
          `${lang} ${item.word} is a practice word of ${sound.id}`,
        );
      }
      assert.equal(new Set(mine.map((item) => item.word)).size, 4);
    }
  }
});

test('the check goes round the sounds instead of four of one in a row', () => {
  const items = buildSoundCheckItems(getSoundPractices('RU'));
  assert.deepEqual(
    items.slice(0, 5).map((item) => item.targetSound),
    ['р', 'л', 'с', 'ш', 'ч'],
  );
  assert.equal(items[0].word, 'ры\u0301ба');
});

test('levels: 3 of 4 is clear, some right is unstable, none is not yet', () => {
  assert.equal(soundCheckLevel(4, 4), 'clear');
  assert.equal(soundCheckLevel(3, 4), 'clear');
  assert.equal(soundCheckLevel(2, 4), 'unstable');
  assert.equal(soundCheckLevel(1, 4), 'unstable');
  assert.equal(soundCheckLevel(0, 4), 'notYet');
  assert.equal(soundCheckLevel(0, 0), 'notYet');
});

test('the summary counts each sound and treats a word without a try as not right', () => {
  const items = buildSoundCheckItems(getSoundPractices('EN'));
  const results = {};
  items.forEach((item, index) => {
    if (item.targetSound === 'r') results[index] = { isCorrect: true };
    if (item.targetSound === 's' && item.step === 'start') results[index] = { isCorrect: true };
    if (item.targetSound === 'th') results[index] = { isCorrect: false };
  });
  const summary = summarizeSoundCheck(items, results);
  assert.deepEqual(
    summary.map((entry) => [entry.sound, entry.correct, entry.total, entry.level]),
    [
      ['r', 4, 4, 'clear'],
      ['sh', 0, 4, 'notYet'],
      ['l', 0, 4, 'notYet'],
      ['s', 2, 4, 'unstable'],
      ['th', 0, 4, 'notYet'],
    ],
  );
});

test('age notes compare with the age table and stay quiet without one', () => {
  const r = { sound: 'р', correct: 1, total: 4, level: 'unstable' };
  assert.deepEqual(normNote('RU', r, 4), { kind: 'stillUsual', normAge: 6 });
  assert.deepEqual(normNote('RU', r, 6), { kind: 'usuallyClear', normAge: 6 });
  assert.equal(normNote('RU', { ...r, level: 'clear' }, 7), null);
  assert.equal(normNote('RU', r, undefined), null);
  // Kazakh and Japanese have no checked table yet.
  assert.equal(normNote('KZ', r, 7), null);
  assert.equal(hasSoundNorms('KZ'), false);
  assert.equal(hasSoundNorms('JA'), false);
  assert.equal(hasSoundNorms('EN'), true);
  assert.deepEqual(normNote('EN', { sound: 'th', correct: 0, total: 4, level: 'notYet' }, 5), {
    kind: 'stillUsual',
    normAge: 7,
  });
});

const check = (createdAt, results) => ({
  createdAt,
  results: results.map(([sound, correct]) => ({
    sound,
    correct,
    total: 4,
    level: soundCheckLevel(correct, 4),
  })),
});

test('suggests a specialist only when two checks a week apart agree', () => {
  const first = check('2026-12-01T10:00:00.000Z', [['р', 0], ['с', 1], ['л', 4]]);
  const second = check('2026-12-09T10:00:00.000Z', [['р', 1], ['с', 4], ['л', 0]]);
  // р is not clear in both, and most 6-year-olds say it; с got better; л only once.
  assert.deepEqual(specialistHint('RU', [second, first], 6), {
    sounds: ['р'],
    firstAt: first.createdAt,
    lastAt: second.createdAt,
  });
  // A 5-year-old: р is still usual, so no hint.
  assert.equal(specialistHint('RU', [first, second], 5), null);
});

test('no specialist hint without a week between checks, an age or an age table', () => {
  const first = check('2026-12-05T10:00:00.000Z', [['р', 0]]);
  const second = check('2026-12-09T10:00:00.000Z', [['р', 0]]);
  assert.equal(specialistHint('RU', [first, second], 7), null);
  assert.equal(specialistHint('RU', [second], 7), null);
  const weekLater = check('2026-12-12T10:00:00.000Z', [['р', 0]]);
  assert.equal(specialistHint('RU', [first, weekLater], undefined), null);
  // Kazakh has no checked age table yet.
  assert.equal(specialistHint('KZ', [first, weekLater], 7), null);
  // The newest check is compared with one a week or more before it.
  assert.deepEqual(specialistHint('RU', [first, second, weekLater], 7)?.sounds, ['р']);
});
