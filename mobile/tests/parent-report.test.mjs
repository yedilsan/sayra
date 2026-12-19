// Run with `npm test` (Node 22.6 or newer: it runs the TypeScript file directly).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildParentReport, parentReportText, percent, reportSoundLines } from '../src/utils/parent-report.ts';
import { mistakePattern } from '../src/utils/sound-mistake.ts';

const NOW = new Date(2026, 11, 18, 18, 0);
const daysAgo = (days) => new Date(NOW.getTime() - days * 86_400_000).toISOString();

const practice = (id, steps) => ({ id, label: id, steps, items: [] });
const PRACTICES = [
  practice('р', ['syllables', 'reverse', 'start', 'middle', 'end']),
  practice('л', ['syllables', 'start', 'end']),
  practice('с', ['syllables', 'start']),
  practice('ш', ['syllables', 'start']),
];

// A tiny "t": the key and its values, so the tests read the structure, not a language.
const t = (key, values) =>
  values ? `${key}(${Object.entries(values).map(([k, v]) => `${k}=${v}`).join(',')})` : key;
const OPTIONS = {
  childName: 'Аня',
  childAge: 5,
  t,
  formatDate: (date) => `${date.getDate()}.${date.getMonth() + 1}`,
  heardLabel: (ipa) => (ipa === 'l' ? 'л' : ipa),
};

function input(overrides = {}) {
  return {
    practices: PRACTICES,
    progress: [],
    ladders: [],
    checks: [],
    lessons: [],
    now: NOW,
    mistakeOf: mistakePattern,
    ...overrides,
  };
}

test('covers the last 7 days and counts the lessons in them', () => {
  const report = buildParentReport(
    input({
      lessons: [
        { id: '1', language: 'RU', sound: 'р', correct: 9, total: 12, createdAt: daysAgo(0) },
        { id: '2', language: 'RU', sound: 'р', correct: 6, total: 12, createdAt: daysAgo(6) },
        { id: '3', language: 'RU', sound: 'р', correct: 12, total: 12, createdAt: daysAgo(8) },
      ],
    }),
  );
  assert.equal(report.from.getDate(), 12);
  assert.equal(report.lessons, 2);
  assert.equal(report.lessonCorrect, 15);
  assert.equal(report.lessonTotal, 24);
});

test('lists only sounds with something to say, in the practice order', () => {
  const report = buildParentReport(
    input({
      progress: [
        {
          sound: 'ш',
          language: 'RU',
          thisWeek: { attempts: 0, correct: 0 },
          lastWeek: { attempts: 4, correct: 3 },
          heardInstead: [],
          dropped: 0,
        },
        {
          sound: 'р',
          language: 'RU',
          thisWeek: { attempts: 10, correct: 4 },
          lastWeek: { attempts: 4, correct: 1 },
          heardInstead: [{ heard: 'l', count: 7 }],
          dropped: 0,
        },
      ],
      ladders: [
        { sound: 'р', step: 1, streak: 0 },
        { sound: 'с', step: 2, streak: 0 },
        // Never moved: nothing to say.
        { sound: 'л', step: 0, streak: 0 },
      ],
    }),
  );
  assert.deepEqual(
    report.sounds.map((sound) => sound.sound),
    ['р', 'с', 'ш'],
  );
  const r = report.sounds[0];
  assert.equal(r.stepName, 'reverse');
  assert.equal(r.mistake.heard, 'l');
  assert.equal(report.sounds[1].mastered, true);
  assert.equal(report.sounds[2].step, null);
});

test('takes the newest sound check', () => {
  const report = buildParentReport(
    input({
      checks: [
        { id: 'old', language: 'RU', createdAt: daysAgo(9), results: [{ sound: 'с', correct: 0, total: 4, level: 'notYet' }] },
        { id: 'new', language: 'RU', createdAt: daysAgo(2), results: [{ sound: 'с', correct: 2, total: 4, level: 'unstable' }] },
      ],
    }),
  );
  assert.equal(report.lastCheckAt, daysAgo(2));
  assert.equal(report.sounds[0].check.level, 'unstable');
});

test('says each fact about a sound on its own line', () => {
  const lines = reportSoundLines(
    {
      sound: 'р',
      label: 'р',
      step: 1,
      steps: 5,
      stepName: 'reverse',
      mastered: false,
      thisWeek: { attempts: 10, correct: 4 },
      lastWeek: { attempts: 4, correct: 1 },
      mistake: { sound: 'р', heard: 'l', count: 7, total: 14, kind: 'l', family: 'r', tip: 'rToL' },
      check: { sound: 'р', correct: 1, total: 4, level: 'unstable' },
    },
    OPTIONS,
  );
  assert.deepEqual(lines, [
    'report.step(step=2,steps=5,name=pronunciation.stepReverse)',
    'report.weekWithBefore(correct=4,total=10,percent=40,before=25)',
    'report.mistakeHeard(count=7,total=14,sound=р,heard=л)',
    'report.check(level=pronunciation.levelUnstable,correct=1,total=4)',
  ]);
});

test('a sound not tried this week shows last week, a mastered one says so', () => {
  const lines = reportSoundLines(
    {
      sound: 'с',
      label: 'с',
      step: 2,
      steps: 2,
      stepName: null,
      mastered: true,
      thisWeek: { attempts: 0, correct: 0 },
      lastWeek: { attempts: 5, correct: 5 },
      mistake: null,
      check: null,
    },
    OPTIONS,
  );
  assert.deepEqual(lines, ['report.stepMastered', 'report.weekNone(before=100)']);
});

test('the shared text has a title, the week, each sound and the note that it is no diagnosis', () => {
  const report = buildParentReport(
    input({ ladders: [{ sound: 'р', step: 1, streak: 1 }] }),
  );
  const text = parentReportText(report, OPTIONS);
  assert.deepEqual(text.split('\n'), [
    'report.textTitleAge(name=Аня,age=5)',
    'report.period(from=12.12,to=18.12)',
    '',
    'report.lessonsNone',
    '',
    'report.soundTitle(sound=р)',
    '• report.step(step=2,steps=5,name=pronunciation.stepReverse)',
    '',
    'report.disclaimer',
  ]);
});

test('an empty week says where to start', () => {
  const text = parentReportText(buildParentReport(input()), { ...OPTIONS, childAge: undefined });
  assert.ok(text.startsWith('report.textTitle(name=Аня)'));
  assert.ok(text.includes('report.empty'));
});

test('percent rounds and survives zero', () => {
  assert.equal(percent(2, 3), 67);
  assert.equal(percent(0, 0), 0);
});
