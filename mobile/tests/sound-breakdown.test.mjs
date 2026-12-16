// Run with `npm test` (Node 22.6 or newer: it runs the TypeScript file directly).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  buildSoundBreakdown,
  chunkTone,
  ipaLabel,
  phoneLabel,
  soundMistakes,
  spellSounds,
} from '../src/utils/sound-breakdown.ts';

const split = (word, phones) =>
  spellSounds(word, phones.split(' ')).map((c) => `${c.text}:${c.soundIndices.join('+')}`).join(' ');

test('splits words into letter groups, one per sound', () => {
  assert.equal(split('rabbit', 'R AE1 B AH0 T'), 'r:0 a:1 bb:2 i:3 t:4');
  assert.equal(split('sheep', 'SH IY1 P'), 'sh:0 ee:1 p:2');
  assert.equal(split('toothbrush', 'T UW1 TH B R AH2 SH'), 't:0 oo:1 th:2 b:3 r:4 u:5 sh:6');
  assert.equal(split('ra', 'R AA1'), 'r:0 a:1');
});

test('silent letters join the group before them, two-sound letters keep both', () => {
  assert.equal(split('cake', 'K EY1 K'), 'c:0 a:1 ke:2');
  assert.equal(split('knife', 'N AY1 F'), 'kn:0 i:1 fe:2');
  assert.equal(split('box', 'B AA1 K S'), 'b:0 o:1 x:2+3');
  assert.equal(split('queen', 'K W IY1 N'), 'qu:0+1 ee:2 n:3');
});

test('a space is its own group with no sound', () => {
  assert.equal(split('ice cream', 'AY1 S K R IY1 M'), 'i:0 ce:1  : c:2 r:3 ea:4 m:5');
});

test('gives up on a spelling that does not fit the sounds', () => {
  assert.equal(spellSounds('xyzzy', ['R', 'AE1', 'B', 'AH0', 'T']), null);
});

test('readable labels for engine sounds and heard IPA', () => {
  assert.equal(phoneLabel('AE1'), 'a');
  assert.equal(phoneLabel('SH'), 'sh');
  assert.equal(ipaLabel('w'), 'w');
  assert.equal(ipaLabel('tʃ'), 'ch');
  assert.equal(ipaLabel('ɹ'), 'r');
  assert.equal(ipaLabel('θ'), 'th');
  assert.equal(ipaLabel('iː'), 'ee');
  assert.equal(ipaLabel('ɑ˞'), 'ahr');
  assert.equal(ipaLabel('ʘ'), '/ʘ/');
});

const rabbitExpected = [
  { phone: 'R', ipa: 'ɹ' },
  { phone: 'AE1', ipa: 'æ' },
  { phone: 'B', ipa: 'b' },
  { phone: 'AH0', ipa: 'ə' },
  { phone: 'T', ipa: 't' },
];

test('practice sound: only the target is coloured, the rest stays neutral', () => {
  const feedback = {
    accuracy: 0,
    isCorrect: false,
    feedback: '',
    tips: 'Pull your tongue back.',
    engine: 'zipa',
    expected: rabbitExpected,
    heard: ['w', 'æ', 'b', 'ɪ', 't'],
    alignment: [
      { status: 'substituted', expected: 'R', expectedIpa: 'ɹ', heard: 'w', index: 0 },
      { status: 'correct', expected: 'AE1', expectedIpa: 'æ', heard: 'æ', index: 1 },
      { status: 'correct', expected: 'B', expectedIpa: 'b', heard: 'b', index: 2 },
      { status: 'substituted', expected: 'AH0', expectedIpa: 'ə', heard: 'ɪ', index: 3 },
      { status: 'correct', expected: 'T', expectedIpa: 't', heard: 't', index: 4 },
    ],
    target: { sound: 'r', ipa: 'ɹ', indices: [0], position: 'start', correct: 0, total: 1 },
  };
  const b = buildSoundBreakdown('rabbit', feedback);
  assert.ok(b);
  assert.equal(b.spelled, true);
  assert.equal(b.targetSound, 'r');
  assert.deepEqual(
    b.chunks.map((c) => chunkTone(c, b.sounds)),
    ['practice', 'neutral', 'neutral', 'neutral', 'neutral'],
  );
  // The unscored vowel change is not reported to the parent.
  const mistakes = soundMistakes(b);
  assert.equal(mistakes.length, 1);
  assert.equal(mistakes[0].label, 'r');
  assert.equal(mistakes[0].heardLabel, 'w');
  assert.deepEqual(b.heard, ['w', 'a', 'b', 'i', 't']);
});

test('whole word: every sound is coloured, missing and extra sounds are reported', () => {
  const feedback = {
    accuracy: 67,
    isCorrect: false,
    feedback: '',
    tips: '',
    engine: 'zipa',
    expected: [
      { phone: 'K', ipa: 'k' },
      { phone: 'AE1', ipa: 'æ' },
      { phone: 'T', ipa: 't' },
    ],
    heard: ['k', 'æ', 'ə'],
    alignment: [
      { status: 'correct', expected: 'K', expectedIpa: 'k', heard: 'k', index: 0 },
      { status: 'correct', expected: 'AE1', expectedIpa: 'æ', heard: 'æ', index: 1 },
      { status: 'inserted', expected: null, expectedIpa: null, heard: 'ə', index: null },
      { status: 'deleted', expected: 'T', expectedIpa: 't', heard: null, index: 2 },
    ],
    target: null,
  };
  const b = buildSoundBreakdown('cat', feedback);
  assert.ok(b);
  assert.deepEqual(
    b.chunks.map((c) => chunkTone(c, b.sounds)),
    ['clear', 'clear', 'practice'],
  );
  assert.deepEqual(soundMistakes(b).map((s) => [s.label, s.status, s.heardLabel]), [['t', 'deleted', null]]);
  assert.deepEqual(b.extra, ['u']);
});

test('falls back to sound labels when the spelling cannot be matched', () => {
  const b = buildSoundBreakdown('zzzzz', {
    accuracy: 100,
    isCorrect: true,
    feedback: '',
    tips: '',
    expected: rabbitExpected,
    heard: [],
    alignment: rabbitExpected.map((e, index) => ({
      status: 'correct', expected: e.phone, expectedIpa: e.ipa, heard: e.ipa, index,
    })),
  });
  assert.ok(b);
  assert.equal(b.spelled, false);
  assert.deepEqual(b.chunks.map((c) => c.text), ['r', 'a', 'b', 'u', 't']);
});

test('speech-to-text results (Russian, Kazakh, Japanese) have no per-sound view', () => {
  assert.equal(
    buildSoundBreakdown('мама', { accuracy: 90, isCorrect: true, feedback: 'Хорошо', tips: '', engine: 'whisper' }),
    null,
  );
  assert.equal(buildSoundBreakdown('cat', null), null);
});
