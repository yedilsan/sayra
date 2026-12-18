import { Injectable } from '@nestjs/common';
import { Lang } from '@prisma/client';
import { ChildrenService } from '../children/children.service';
import { PrismaService } from '../prisma/prisma.service';
import type { DailyLessonDto } from './dto/daily-lesson.dto';
import type { SoundCheckDto } from './dto/sound-check.dto';
import type { SoundLadderRunDto } from './dto/sound-ladder-run.dto';
import { soundCheckLevel } from './sound-check';
import { applyLadderRun } from './sound-ladder';
import { computeSoundProgress, soundProgressSince } from './sound-progress';

const SESSIONS_LIMIT = 50;
const SOUND_CHECKS_LIMIT = 10;
/** How far back daily lessons are returned: long enough for any streak a family keeps. */
const DAILY_LESSON_DAYS = 400;
const DAILY_LESSON_FIELDS = {
  id: true,
  language: true,
  sound: true,
  correct: true,
  total: true,
  createdAt: true,
} as const;

@Injectable()
export class ProgressService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly childrenService: ChildrenService,
  ) {}

  async getSummary(userId: string, childId: string, now = new Date()) {
    await this.childrenService.findOwned(childId, userId);

    const [exerciseStats, pronunciationSessions, recentPronunciation] =
      await Promise.all([
        this.prisma.exerciseSession.aggregate({
          where: { childId },
          _count: { _all: true },
          _sum: { durationSeconds: true },
        }),
        this.prisma.pronunciationSession.findMany({
          where: { childId },
          select: { aiFeedback: true },
        }),
        this.prisma.pronunciationSession.findMany({
          where: { childId, createdAt: { gte: soundProgressSince(now) } },
          select: { aiFeedback: true, targetLang: true, createdAt: true },
        }),
      ]);

    const accuracies = pronunciationSessions
      .map((session) => this.parseAccuracy(session.aiFeedback))
      .filter((accuracy): accuracy is number => accuracy !== null);

    return {
      exercisesCompleted: exerciseStats._count._all,
      totalPracticeSeconds: exerciseStats._sum.durationSeconds ?? 0,
      pronunciationAttempts: pronunciationSessions.length,
      averagePronunciationAccuracy:
        accuracies.length > 0
          ? Math.round(
              accuracies.reduce((sum, value) => sum + value, 0) /
                accuracies.length,
            )
          : null,
      // Per sound (r, sh, l…): right attempts in the last 7 days and the 7 before.
      soundProgress: computeSoundProgress(recentPronunciation, now),
    };
  }

  async getSessions(userId: string, childId: string) {
    await this.childrenService.findOwned(childId, userId);

    const [exerciseSessions, pronunciationSessions] = await Promise.all([
      this.prisma.exerciseSession.findMany({
        where: { childId },
        include: { exercise: true },
        orderBy: { completedAt: 'desc' },
        take: SESSIONS_LIMIT,
      }),
      this.prisma.pronunciationSession.findMany({
        where: { childId },
        orderBy: { createdAt: 'desc' },
        take: SESSIONS_LIMIT,
      }),
    ]);

    const sessions = [
      ...exerciseSessions.map((session) => ({
        type: 'EXERCISE' as const,
        occurredAt: session.completedAt,
        ...session,
      })),
      ...pronunciationSessions.map((session) => ({
        type: 'PRONUNCIATION' as const,
        occurredAt: session.createdAt,
        ...session,
      })),
    ].sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime());

    return sessions.slice(0, SESSIONS_LIMIT);
  }

  private parseAccuracy(aiFeedback: string | null): number | null {
    if (!aiFeedback) {
      return null;
    }

    try {
      const parsed = JSON.parse(aiFeedback) as { accuracy?: number };
      return typeof parsed.accuracy === 'number' ? parsed.accuracy : null;
    } catch {
      return null;
    }
  }

  /** Where the child is on each sound's ladder in one language. */
  async getSoundLadders(userId: string, childId: string, language: Lang) {
    await this.childrenService.findOwned(childId, userId);
    return this.prisma.soundLadder.findMany({
      where: { childId, language },
      select: { sound: true, step: true, streak: true },
      orderBy: { sound: 'asc' },
    });
  }

  /** Records one finished practice run and moves the child up or down the ladder. */
  async recordSoundLadderRun(
    userId: string,
    childId: string,
    run: SoundLadderRunDto,
  ) {
    await this.childrenService.findOwned(childId, userId);
    const key = { childId, language: run.language, sound: run.sound };
    const stored = await this.prisma.soundLadder.findUnique({
      where: { childId_language_sound: key },
    });
    const next = applyLadderRun(stored ?? { step: 0, streak: 0 }, run);
    await this.prisma.soundLadder.upsert({
      where: { childId_language_sound: key },
      create: { ...key, step: next.step, streak: next.streak },
      update: { step: next.step, streak: next.streak },
    });
    return { sound: run.sound, ...next };
  }

  /** Saves one sound check; the server gives each sound its level. */
  async recordSoundCheck(
    userId: string,
    childId: string,
    check: SoundCheckDto,
  ) {
    await this.childrenService.findOwned(childId, userId);
    // One line per sound: a sound sent twice keeps its last counts.
    const bySound = new Map(check.results.map((entry) => [entry.sound, entry]));
    const results = [...bySound.values()].map(({ sound, correct, total }) => ({
      sound,
      correct: Math.min(correct, total),
      total,
      level: soundCheckLevel(correct, total),
    }));
    return this.prisma.soundCheck.create({
      data: { childId, language: check.language, results },
      select: { id: true, language: true, results: true, createdAt: true },
    });
  }

  /** The child's latest sound checks in one language, newest first. */
  async getSoundChecks(userId: string, childId: string, language: Lang) {
    await this.childrenService.findOwned(childId, userId);
    return this.prisma.soundCheck.findMany({
      where: { childId, language },
      select: { id: true, language: true, results: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: SOUND_CHECKS_LIMIT,
    });
  }

  /** Saves one finished "Today's lesson". */
  async recordDailyLesson(
    userId: string,
    childId: string,
    lesson: DailyLessonDto,
  ) {
    await this.childrenService.findOwned(childId, userId);
    return this.prisma.dailyLesson.create({
      data: {
        childId,
        language: lesson.language,
        sound: lesson.sound,
        correct: Math.min(lesson.correct, lesson.total),
        total: lesson.total,
      },
      select: DAILY_LESSON_FIELDS,
    });
  }

  /**
   * The child's lessons in one language over the last weeks, newest first: enough for the
   * app to count days in a row and to see whether today's lesson is done.
   */
  async getDailyLessons(userId: string, childId: string, language: Lang) {
    await this.childrenService.findOwned(childId, userId);
    const since = new Date(
      Date.now() - DAILY_LESSON_DAYS * 24 * 60 * 60 * 1000,
    );
    return this.prisma.dailyLesson.findMany({
      where: { childId, language, createdAt: { gte: since } },
      select: DAILY_LESSON_FIELDS,
      orderBy: { createdAt: 'desc' },
    });
  }
}
