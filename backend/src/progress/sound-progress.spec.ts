import { Lang } from '@prisma/client';
import {
  computeSoundProgress,
  soundProgressSince,
  soundResults,
} from './sound-progress';

const NOW = new Date('2026-12-16T12:00:00Z');
const DAY = 86_400_000;

function daysAgo(days: number): Date {
  return new Date(NOW.getTime() - days * DAY);
}

function phone(expected: string | null, status: string) {
  return { expected, status, expectedIpa: null, heard: null, index: 0 };
}

/** "rabbit" said as "wabbit": R wrong, the rest right. */
const rabbitWrongR = JSON.stringify({
  accuracy: 80,
  engine: 'zipa',
  alignment: [
    phone('R', 'substituted'),
    phone('AE1', 'correct'),
    phone('B', 'correct'),
    phone('AH0', 'correct'),
    phone('T', 'correct'),
  ],
  target: null,
});

/** "lion" all right. */
const lionRight = JSON.stringify({
  accuracy: 100,
  engine: 'zipa',
  alignment: [
    phone('L', 'correct'),
    phone('AY1', 'correct'),
    phone('AH0', 'correct'),
    phone('N', 'correct'),
  ],
  target: null,
});

function targeted(sound: string, correct: number, total = 1): string {
  return JSON.stringify({
    accuracy: (100 * correct) / total,
    engine: 'zipa',
    // The rest of the word is said loosely in "Sounds" practice and is not counted.
    alignment: [phone('L', 'substituted'), phone('R', 'correct')],
    target: {
      sound,
      ipa: 'ɹ',
      indices: [1],
      position: 'start',
      correct,
      total,
    },
  });
}

describe('soundResults', () => {
  it('counts every tracked sound of a whole word', () => {
    // A word with S, R twice (one place missed) and L, plus an extra sound.
    const feedback = JSON.stringify({
      alignment: [
        phone('S', 'correct'),
        phone('R', 'correct'),
        phone('R', 'deleted'),
        phone('L', 'correct'),
        phone(null, 'inserted'),
      ],
    });
    expect([...soundResults(feedback, Lang.EN)]).toEqual([
      ['s', true],
      ['r', false],
      ['l', true],
    ]);
  });

  it('counts only the practised sound when one sound was scored', () => {
    expect([...soundResults(targeted('r', 1), Lang.EN)]).toEqual([['r', true]]);
    expect([...soundResults(targeted('sh', 0), Lang.EN)]).toEqual([
      ['sh', false],
    ]);
  });

  it('reads Russian and Kazakh sounds by their letters and IPA phones', () => {
    // «рыба» practised on р, said right.
    expect([...soundResults(targeted('р', 1), Lang.RU)]).toEqual([['р', true]]);
    // Kazakh «қаз» on қ, said as к.
    expect([...soundResults(targeted('қ', 0), Lang.KZ)]).toEqual([
      ['қ', false],
    ]);
    // Whole word «шарик»: ш right, soft р (rʲ) counted as р and missed.
    const sharik = JSON.stringify({
      alignment: [
        phone('ʂ', 'correct'),
        phone('a', 'correct'),
        phone('rʲ', 'substituted'),
        phone('i', 'correct'),
        phone('k', 'correct'),
      ],
    });
    expect([...soundResults(sharik, Lang.RU)]).toEqual([
      ['ш', true],
      ['р', false],
    ]);
  });

  it('skips Whisper results, other languages and broken JSON', () => {
    const whisper = JSON.stringify({ accuracy: 70, isCorrect: false });
    expect(soundResults(whisper, Lang.EN).size).toBe(0);
    expect(soundResults(rabbitWrongR, Lang.RU).size).toBe(0);
    expect(soundResults('{not json', Lang.EN).size).toBe(0);
    expect(soundResults(null, Lang.EN).size).toBe(0);
  });
});

describe('computeSoundProgress', () => {
  it('splits attempts into the last 7 days and the 7 before', () => {
    const progress = computeSoundProgress(
      [
        {
          aiFeedback: rabbitWrongR,
          targetLang: Lang.EN,
          createdAt: daysAgo(1),
        },
        {
          aiFeedback: targeted('r', 1),
          targetLang: Lang.EN,
          createdAt: daysAgo(2),
        },
        {
          aiFeedback: targeted('r', 1),
          targetLang: Lang.EN,
          createdAt: daysAgo(3),
        },
        {
          aiFeedback: targeted('r', 0),
          targetLang: Lang.EN,
          createdAt: daysAgo(9),
        },
        { aiFeedback: lionRight, targetLang: Lang.EN, createdAt: daysAgo(10) },
        // Too old, and a RU Whisper attempt: both left out.
        {
          aiFeedback: targeted('r', 1),
          targetLang: Lang.EN,
          createdAt: daysAgo(15),
        },
        {
          aiFeedback: JSON.stringify({ accuracy: 90 }),
          targetLang: Lang.RU,
          createdAt: daysAgo(1),
        },
      ],
      NOW,
    );

    expect(progress).toEqual([
      {
        sound: 'r',
        language: Lang.EN,
        thisWeek: { attempts: 3, correct: 2 },
        lastWeek: { attempts: 1, correct: 0 },
      },
      {
        sound: 'l',
        language: Lang.EN,
        thisWeek: { attempts: 0, correct: 0 },
        lastWeek: { attempts: 1, correct: 1 },
      },
    ]);
  });

  it('returns nothing when no sound was tried', () => {
    expect(computeSoundProgress([], NOW)).toEqual([]);
  });

  it('reads two weeks back', () => {
    expect(soundProgressSince(NOW)).toEqual(daysAgo(14));
  });
});
