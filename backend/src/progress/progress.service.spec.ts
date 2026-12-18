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
          heardInstead: [],
          dropped: 0,
        },
      ],
    });
  });
});

describe('ProgressService sound ladder', () => {
  function build(stored: { step: number; streak: number } | null) {
    const upsert = jest.fn().mockResolvedValue({});
    const prisma = {
      soundLadder: {
        findUnique: jest.fn().mockResolvedValue(stored),
        findMany: jest.fn().mockResolvedValue([]),
        upsert,
      },
    } as unknown as PrismaService;
    const findOwned = jest.fn().mockResolvedValue({ id: 'c1' });
    const children = { findOwned } as unknown as ChildrenService;
    return {
      service: new ProgressService(prisma, children),
      upsert,
      findOwned,
    };
  }

  it('saves the new step after a run', async () => {
    const { service, upsert, findOwned } = build({ step: 1, streak: 1 });
    const result = await service.recordSoundLadderRun('u1', 'c1', {
      language: Lang.RU,
      sound: 'р',
      step: 1,
      correct: 5,
      total: 6,
      steps: 5,
    });

    expect(findOwned).toHaveBeenCalledWith('c1', 'u1');
    expect(result).toEqual({
      sound: 'р',
      step: 2,
      streak: 0,
      move: 'up',
      passed: true,
    });
    expect(upsert).toHaveBeenCalledWith({
      where: {
        childId_language_sound: {
          childId: 'c1',
          language: Lang.RU,
          sound: 'р',
        },
      },
      create: {
        childId: 'c1',
        language: Lang.RU,
        sound: 'р',
        step: 2,
        streak: 0,
      },
      update: { step: 2, streak: 0 },
    });
  });

  it('starts a new sound at the first step', async () => {
    const { service } = build(null);
    const result = await service.recordSoundLadderRun('u1', 'c1', {
      language: Lang.KZ,
      sound: 'қ',
      step: 0,
      correct: 6,
      total: 6,
      steps: 5,
    });
    expect(result).toMatchObject({ step: 0, streak: 1, passed: true });
  });
});

describe('ProgressService sound check', () => {
  it('gives each sound its level and keeps one line per sound', async () => {
    const create = jest.fn().mockResolvedValue({ id: 'k1' });
    const prisma = { soundCheck: { create } } as unknown as PrismaService;
    const findOwned = jest.fn().mockResolvedValue({ id: 'c1' });
    const children = { findOwned } as unknown as ChildrenService;
    const service = new ProgressService(prisma, children);

    await service.recordSoundCheck('u1', 'c1', {
      language: Lang.RU,
      results: [
        { sound: 'р', correct: 0, total: 4 },
        { sound: 'с', correct: 4, total: 4 },
        { sound: 'ш', correct: 2, total: 4 },
        { sound: 'р', correct: 1, total: 4 },
      ],
    });

    expect(findOwned).toHaveBeenCalledWith('c1', 'u1');
    const [[args]] = create.mock.calls as [[{ data: unknown }]];
    expect(args.data).toEqual({
      childId: 'c1',
      language: Lang.RU,
      results: [
        { sound: 'р', correct: 1, total: 4, level: 'unstable' },
        { sound: 'с', correct: 4, total: 4, level: 'clear' },
        { sound: 'ш', correct: 2, total: 4, level: 'unstable' },
      ],
    });
  });
});

describe('ProgressService daily lessons', () => {
  function setup() {
    const create = jest.fn().mockResolvedValue({ id: 'd1' });
    const findMany = jest.fn().mockResolvedValue([]);
    const prisma = {
      dailyLesson: { create, findMany },
    } as unknown as PrismaService;
    const findOwned = jest.fn().mockResolvedValue({ id: 'c1' });
    const children = { findOwned } as unknown as ChildrenService;
    return {
      service: new ProgressService(prisma, children),
      create,
      findMany,
      findOwned,
    };
  }

  it('saves a lesson for an owned child, with right tries no more than all tries', async () => {
    const { service, create, findOwned } = setup();
    await service.recordDailyLesson('u1', 'c1', {
      language: Lang.RU,
      sound: 'р',
      correct: 14,
      total: 12,
    });
    expect(findOwned).toHaveBeenCalledWith('c1', 'u1');
    const [[args]] = create.mock.calls as [[{ data: unknown }]];
    expect(args.data).toEqual({
      childId: 'c1',
      language: Lang.RU,
      sound: 'р',
      correct: 12,
      total: 12,
    });
  });

  it('lists the lessons of one language, newest first, from the last weeks', async () => {
    const { service, findMany } = setup();
    await service.getDailyLessons('u1', 'c1', Lang.EN);
    const [[args]] = findMany.mock.calls as [
      [
        {
          where: { childId: string; language: Lang; createdAt: { gte: Date } };
          orderBy: unknown;
        },
      ],
    ];
    expect(args.where.childId).toBe('c1');
    expect(args.where.language).toBe(Lang.EN);
    const days =
      (Date.now() - args.where.createdAt.gte.getTime()) / (24 * 60 * 60 * 1000);
    expect(Math.round(days)).toBe(400);
    expect(args.orderBy).toEqual({ createdAt: 'desc' });
  });

  it("refuses another parent's child", async () => {
    const { service, findOwned, create } = setup();
    findOwned.mockRejectedValue(new Error('not found'));
    await expect(
      service.recordDailyLesson('u2', 'c1', {
        language: Lang.RU,
        sound: 'р',
        correct: 1,
        total: 12,
      }),
    ).rejects.toThrow('not found');
    expect(create).not.toHaveBeenCalled();
  });
});
