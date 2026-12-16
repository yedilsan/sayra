import { Lang } from '@prisma/client';
import { ChildrenService } from '../children/children.service';
import { PrismaService } from '../prisma/prisma.service';
import { ProgressService } from './progress.service';

const NOW = new Date('2026-12-16T12:00:00Z');

describe('ProgressService.getSummary', () => {
  it('adds per-sound progress next to the existing stats', async () => {
    const lionRight = JSON.stringify({
      accuracy: 100,
      alignment: [
        { status: 'correct', expected: 'L' },
        { status: 'correct', expected: 'AY1' },
      ],
      target: null,
    });
    const findMany = jest
      .fn()
      // All attempts, for the average.
      .mockResolvedValueOnce([
        { aiFeedback: lionRight },
        { aiFeedback: JSON.stringify({ accuracy: 50 }) },
      ])
      // The last two weeks, for the sounds.
      .mockResolvedValueOnce([
        {
          aiFeedback: lionRight,
          targetLang: Lang.EN,
          createdAt: new Date('2026-12-15T12:00:00Z'),
        },
      ]);
    const prisma = {
      exerciseSession: {
        aggregate: jest.fn().mockResolvedValue({
          _count: { _all: 2 },
          _sum: { durationSeconds: 120 },
        }),
      },
      pronunciationSession: { findMany },
    } as unknown as PrismaService;
    const children = {
      findOwned: jest.fn().mockResolvedValue({}),
    } as unknown as ChildrenService;

    const summary = await new ProgressService(prisma, children).getSummary(
      'user-1',
      'child-1',
      NOW,
    );

    expect(findMany).toHaveBeenNthCalledWith(2, {
      where: {
        childId: 'child-1',
        createdAt: { gte: new Date('2026-12-02T12:00:00Z') },
      },
      select: { aiFeedback: true, targetLang: true, createdAt: true },
    });
    expect(summary).toEqual({
      exercisesCompleted: 2,
      totalPracticeSeconds: 120,
      pronunciationAttempts: 2,
      averagePronunciationAccuracy: 75,
      soundProgress: [
        {
          sound: 'l',
          language: Lang.EN,
          thisWeek: { attempts: 1, correct: 1 },
          lastWeek: { attempts: 0, correct: 0 },
        },
      ],
    });
  });
});
