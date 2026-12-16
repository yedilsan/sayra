import { BadRequestException, ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AdminService } from './admin.service';

function option(isCorrect: boolean, imageUrl = 'https://x.test/a.png') {
  return {
    imageUrl,
    isCorrect,
    labelRu: 'Кот',
    labelKz: 'Мысық',
    labelJa: 'ねこ',
    labelEn: 'Cat',
  };
}

function uniqueViolation() {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: 'test',
  });
}

function foreignKeyViolation() {
  return new Prisma.PrismaClientKnownRequestError(
    'Foreign key constraint violated',
    { code: 'P2003', clientVersion: 'test' },
  );
}

function setup() {
  const prisma = {
    exercise: {
      findUnique: jest.fn().mockResolvedValue({ id: 'ex-1' }),
      create: jest.fn().mockResolvedValue({ id: 'ex-1' }),
      update: jest.fn().mockResolvedValue({ id: 'ex-1' }),
    },
    exerciseType: {
      findUnique: jest.fn().mockResolvedValue({ id: 'type-1' }),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    user: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn() },
    child: { count: jest.fn() },
    exerciseSession: { count: jest.fn() },
  };
  const service = new AdminService(prisma as unknown as PrismaService);
  return { prisma, service };
}

describe('AdminService answer pictures', () => {
  it('saves a list with exactly one correct answer', async () => {
    const { prisma, service } = setup();
    const optionImages = [option(true), option(false, 'https://x.test/b.png')];

    await service.createExercise({
      typeId: 'type-1',
      titleRu: 'Где кот?',
      optionImages,
    });

    expect(prisma.exercise.create).toHaveBeenCalledWith({
      data: {
        typeId: 'type-1',
        titleRu: 'Где кот?',
        optionImages: optionImages.map((o) => ({ ...o })),
      },
    });
  });

  it('refuses a list with no correct answer or with two', async () => {
    const { prisma, service } = setup();

    await expect(
      service.updateExercise('ex-1', {
        optionImages: [option(false), option(false)],
      }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.updateExercise('ex-1', {
        optionImages: [option(true), option(true)],
      }),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.exercise.update).not.toHaveBeenCalled();
  });

  it('clears the list on null or an empty list, and leaves it alone when absent', async () => {
    const { prisma, service } = setup();

    await service.updateExercise('ex-1', { optionImages: null });
    await service.updateExercise('ex-1', { optionImages: [] });
    await service.updateExercise('ex-1', { titleEn: 'Where is the cat?' });

    expect(prisma.exercise.update).toHaveBeenNthCalledWith(1, {
      where: { id: 'ex-1' },
      data: { optionImages: Prisma.DbNull },
    });
    expect(prisma.exercise.update).toHaveBeenNthCalledWith(2, {
      where: { id: 'ex-1' },
      data: { optionImages: Prisma.DbNull },
    });
    expect(prisma.exercise.update).toHaveBeenNthCalledWith(3, {
      where: { id: 'ex-1' },
      data: { titleEn: 'Where is the cat?' },
    });
  });
});

describe('AdminService exercise types', () => {
  it('turns a duplicate slug into 409', async () => {
    const { prisma, service } = setup();
    prisma.exerciseType.create.mockRejectedValue(uniqueViolation());

    await expect(
      service.createExerciseType({ slug: 'breathing', icon: 'lungs' }),
    ).rejects.toThrow(ConflictException);
  });

  it('turns deleting a type that still has exercises into 409', async () => {
    const { prisma, service } = setup();
    prisma.exerciseType.delete.mockRejectedValue(foreignKeyViolation());

    await expect(service.removeExerciseType('type-1')).rejects.toThrow(
      'Cannot delete an exercise type that still has exercises',
    );
  });
});

describe('AdminService users', () => {
  it('never selects password or refresh token hashes', async () => {
    const { prisma, service } = setup();

    await service.findUsers();

    const [args] = prisma.user.findMany.mock.calls[0] as [
      { select: Record<string, unknown> },
    ];
    expect(args.select).not.toHaveProperty('passwordHash');
    expect(args.select).not.toHaveProperty('refreshTokenHash');
    expect(args.select).toMatchObject({ id: true, email: true, role: true });
  });

  it('counts exercise sessions from the last seven days', async () => {
    const { prisma, service } = setup();
    prisma.user.count.mockResolvedValue(12);
    prisma.child.count.mockResolvedValue(15);
    prisma.exerciseSession.count.mockResolvedValue(40);

    const stats = await service.getStats(new Date('2026-12-16T12:00:00Z'));

    expect(prisma.exerciseSession.count).toHaveBeenCalledWith({
      where: { completedAt: { gte: new Date('2026-12-09T12:00:00Z') } },
    });
    expect(stats).toEqual({
      users: 12,
      children: 15,
      exerciseSessionsLastWeek: 40,
    });
  });
});
