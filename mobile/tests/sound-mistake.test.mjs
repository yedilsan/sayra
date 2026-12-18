// Run with `npm test` (Node 22.6 or newer: it runs the TypeScript file directly).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  mistakeKind,
  mistakePattern,
  mistakeTip,
  soundFamily,
} from '../src/utils/sound-mistake.ts';

const progress = (sound, tries, heardInstead = [], dropped = 0, language = 'RU') => ({
  sound,
  language,
  thisWeek: { attempts: tries, correct: 0 },
  lastWeek: { attempts: 0, correct: 0 },
  heardInstead,
  dropped,
});

test('names the kind of sound heard instead, ignoring marks', () => {
  assert.equal(mistakeKind('ʂ'), 'sh');
  assert.equal(mistakeKind('ʃ'), 'sh');
  assert.equal(mistakeKind('lʲ'), 'l');
  assert.equal(mistakeKind('ɫ'), 'l');
  assert.equal(mistakeKind('j'), 'y');
  assert.equal(mistakeKind('w'), 'w');
  assert.equal(mistakeKind('ʁ'), 'throat');
  assert.equal(mistakeKind('θ'), 'th');
  assert.equal(mistakeKind('ts'), 'ts');
  assert.equal(mistakeKind('tʲ'), 't');
  assert.equal(mistakeKind('f'), 'f');
  assert.equal(mistakeKind('k'), 'k');
  assert.equal(mistakeKind('m'), 'other');
  assert.equal(mistakeKind(null), 'dropped');
});

test('sounds of every language share their family', () => {
  assert.equal(soundFamily('r'), 'r');
  assert.equal(soundFamily('р'), 'r');
  assert.equal(soundFamily('с'), 's');
  assert.equal(soundFamily('ш'), 'sh');
  assert.equal(soundFamily('ч'), 'ch');
  assert.equal(soundFamily('қ'), 'k');
  assert.equal(soundFamily('ら'), 'other');
});

test('picks a tip for the swap, else a general one', () => {
  assert.equal(mistakeTip('s', 'sh'), 'sToSh');
  assert.equal(mistakeTip('r', 'l'), 'rToL');
  assert.equal(mistakeTip('r', 'throat'), 'rThroat');
  assert.equal(mistakeTip('r', 'w'), 'rToW');
  assert.equal(mistakeTip('th', 'f'), 'thToF');
  assert.equal(mistakeTip('sh', 'th'), 'general');
  assert.equal(mistakeTip('other', 'dropped'), 'dropped');
});

test('finds the swap that keeps coming up', () => {
  const pattern = mistakePattern(progress('с', 10, [{ heard: 'ʂ', count: 7 }, { heard: 'θ', count: 1 }]));
  assert.deepEqual(pattern, {
    sound: 'с',
    heard: 'ʂ',
    count: 7,
    total: 10,
    kind: 'sh',
    family: 's',
    tip: 'sToSh',
  });
});

test('counts both weeks', () => {
  const entry = progress('r', 2, [{ heard: 'w', count: 3 }], 0, 'EN');
  entry.lastWeek = { attempts: 3, correct: 1 };
  const pattern = mistakePattern(entry);
  assert.equal(pattern.total, 5);
  assert.equal(pattern.count, 3);
  assert.equal(pattern.tip, 'rToW');
});

test('a sound left out is a pattern of its own', () => {
  const pattern = mistakePattern(progress('л', 6, [{ heard: 'j', count: 1 }], 4));
  assert.equal(pattern.heard, null);
  assert.equal(pattern.kind, 'dropped');
  assert.equal(pattern.tip, 'dropped');
  assert.equal(pattern.count, 4);
});

test('a heard sound wins a tie over a sound left out', () => {
  const pattern = mistakePattern(progress('л', 6, [{ heard: 'j', count: 3 }], 3));
  assert.equal(pattern.heard, 'j');
  assert.equal(pattern.tip, 'lToY');
});

test('shows nothing with too few tries or no clear swap', () => {
  // Only two tries.
  assert.equal(mistakePattern(progress('с', 2, [{ heard: 'ʂ', count: 2 }])), null);
  // The swap came up once.
  assert.equal(mistakePattern(progress('с', 4, [{ heard: 'ʂ', count: 1 }])), null);
  // Twice, but in only 2 of 10 tries.
  assert.equal(mistakePattern(progress('с', 10, [{ heard: 'ʂ', count: 2 }])), null);
  // Nothing went wrong.
  assert.equal(mistakePattern(progress('с', 10)), null);
  // An older backend sends no mistakes.
  assert.equal(
    mistakePattern({
      sound: 'r',
      language: 'EN',
      thisWeek: { attempts: 8, correct: 2 },
      lastWeek: { attempts: 0, correct: 0 },
    }),
    null,
  );
});
