// Run with `npm test` (Node 22.6 or newer: it runs the TypeScript file directly).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  dayStreak,
  isSameDay,
  lessonStars,
  pickDailySound,
  pickWarmups,
} from '../src/content/daily-lesson.ts';
import { getSoundPractices } from '../src/content/sound-practice.ts';

const exercises = ['Fence', 'Tube', 'Clock', 'Horse', 'Snake', 'Mushroom', 'Balloon', 'Swing'].map(
  (titleEn) => ({ id: titleEn.toLowerCase(), titleEn }),
);

test('every practice sound has its own warm-up of 2 exercises from the list', () => {
  for (const lang of ['EN', 'RU', 'KZ', 'JA']) {
    for (const sound of getSoundPractices(lang)) {
      const picked = pickWarmups(sound.id, exercises);
      assert.equal(picked.length, 2, `${lang} ${sound.id}`);
      assert.equal(new Set(picked).size, 2, `${lang} ${sound.id}`);
    }
  }
  assert.deepEqual(
    pickWarmups('р', exercises).map((entry) => entry.titleEn),
    ['Horse', 'Mushroom'],
  );
});

test('a warm-up missing from the list is filled from the rest', () => {
  const few = [{ titleEn: 'Mushroom' }, { titleEn: 'Fence' }];
  assert.deepEqual(
    pickWarmups('р', few).map((entry) => entry.titleEn),
    ['Mushroom', 'Fence'],
  );
  assert.deepEqual(pickWarmups('р', []), []);
});

test('today goes on with the sound the child has climbed furthest', () => {
  const ru = getSoundPractices('RU');
  const ladders = [
    { sound: 'с', step: 1, streak: 0 },
    { sound: 'р', step: 3, streak: 1 },
    { sound: 'ш', step: 5, streak: 0 }, // mastered
  ];
  assert.equal(pickDailySound(ru, ladders, [])?.id, 'р');
});

test('without a started sound, the check picks: not steady first, then not yet', () => {
  const ru = getSoundPractices('RU');
  assert.equal(
    pickDailySound(ru, [], [
      { sound: 'р', level: 'notYet' },
      { sound: 'ш', level: 'unstable' },
      { sound: 'с', level: 'clear' },
    ])?.id,
    'ш',
  );
  assert.equal(pickDailySound(ru, [], [{ sound: 'л', level: 'notYet' }])?.id, 'л');
});

test('with nothing to go on, the first sound not mastered', () => {
  const ru = getSoundPractices('RU');
  assert.equal(pickDailySound(ru, [], [])?.id, ru[0].id);
  const steps = ru[0].steps.length;
  assert.equal(pickDailySound(ru, [{ sound: ru[0].id, step: steps, streak: 0 }], [])?.id, ru[1].id);
  const allMastered = ru.map((sound) => ({ sound: sound.id, step: sound.steps.length, streak: 0 }));
  assert.equal(pickDailySound(ru, allMastered, [])?.id, ru[0].id);
});

test('days in a row count in local days and keep yesterday until today ends', () => {
  const now = new Date(2026, 11, 18, 20, 0);
  const at = (day, hour = 10) => new Date(2026, 11, day, hour).toISOString();
  assert.equal(dayStreak([], now), 0);
  assert.equal(dayStreak([at(18)], now), 1);
  assert.equal(dayStreak([at(18), at(18, 12), at(17), at(16)], now), 3);
  assert.equal(dayStreak([at(17), at(16)], now), 2);
  assert.equal(dayStreak([at(16), at(15)], now), 0);
  assert.equal(dayStreak([at(18), at(16)], now), 1);
  // Across a month: Nov 30, Dec 1.
  assert.equal(
    dayStreak([new Date(2026, 10, 30, 9).toISOString(), new Date(2026, 11, 1, 9).toISOString()], new Date(2026, 11, 1, 21)),
    2,
  );
  assert.equal(isSameDay(at(18, 1), now), true);
  assert.equal(isSameDay(at(17, 23), now), false);
});

test('lesson stars: 3 from 80 % right, 2 from half, otherwise 1', () => {
  assert.equal(lessonStars(12, 12), 3);
  assert.equal(lessonStars(10, 12), 3);
  assert.equal(lessonStars(9, 12), 2);
  assert.equal(lessonStars(6, 12), 2);
  assert.equal(lessonStars(5, 12), 1);
  assert.equal(lessonStars(0, 0), 1);
});
