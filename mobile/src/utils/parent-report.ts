/**
 * The weekly report for a parent to read or send to a speech therapist: per sound, the
 * ladder step, how often it came out right this week and the week before, the usual swap,
 * and the last sound check; plus how many "Today's lessons" were done. Pure functions, no
 * React, so they can be tested with `node --test`.
 */
import type { DailyLesson, SoundCheck, SoundLadder } from '@/api/progress';
import type { SoundCheckResult } from '@/content/sound-check';
import type { SoundPractice, SoundStep } from '@/content/sound-practice';
import type { SoundProgress } from '@/types';
import type { MistakePattern } from '@/utils/sound-mistake';

const DAY_MS = 86_400_000;
/** The report covers the last 7 days, today included. */
export const REPORT_DAYS = 7;

export interface ReportSound {
  sound: string;
  label: string;
  /** Place on the ladder, from 0, or null when the ladder was not started. */
  step: number | null;
  steps: number;
  /** The step's name ("syllables", "start"…), or null when not started or mastered. */
  stepName: SoundStep | null;
  mastered: boolean;
  /** Last 7 days: tries and right tries (null with no data from the server). */
  thisWeek: { correct: number; attempts: number } | null;
  lastWeek: { correct: number; attempts: number } | null;
  mistake: MistakePattern | null;
  /** This sound in the last sound check. */
  check: SoundCheckResult | null;
}

export interface ParentReport {
  from: Date;
  to: Date;
  /** "Today's lessons" done in the 7 days. */
  lessons: number;
  /** Right tries / tries in those lessons. */
  lessonCorrect: number;
  lessonTotal: number;
  lastCheckAt: string | null;
  sounds: ReportSound[];
}

export interface ParentReportInput {
  practices: SoundPractice[];
  progress: SoundProgress[];
  ladders: SoundLadder[];
  checks: SoundCheck[];
  lessons: DailyLesson[];
  now: Date;
  /** The usual swap for a sound (from `mistakePattern`), passed in to keep this file pure. */
  mistakeOf: (progress: SoundProgress) => MistakePattern | null;
}

function startOfDay(date: Date): Date {
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  return day;
}

/**
 * Builds the report. Only sounds with something to say are listed (started on the ladder,
 * tried in the last two weeks, or in the last check), in the practice order.
 */
export function buildParentReport(input: ParentReportInput): ParentReport {
  const { practices, progress, ladders, checks, lessons, now, mistakeOf } = input;
  const from = new Date(startOfDay(now).getTime() - (REPORT_DAYS - 1) * DAY_MS);

  const weekLessons = lessons.filter((lesson) => {
    const at = new Date(lesson.createdAt).getTime();
    return at >= from.getTime() && at <= now.getTime();
  });
  const lastCheck = [...checks].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];

  const sounds: ReportSound[] = [];
  for (const practice of practices) {
    const ladder = ladders.find((entry) => entry.sound === practice.id);
    const entry = progress.find((item) => item.sound === practice.id);
    const check = lastCheck?.results.find((result) => result.sound === practice.id) ?? null;
    const tried = entry && entry.thisWeek.attempts + entry.lastWeek.attempts > 0;
    const started = ladder && (ladder.step > 0 || ladder.streak > 0);
    if (!tried && !started && !check) {
      continue;
    }
    const steps = practice.steps.length;
    const step = ladder ? ladder.step : null;
    const mastered = step !== null && step >= steps;
    sounds.push({
      sound: practice.id,
      label: practice.label,
      step,
      steps,
      stepName: step !== null && !mastered ? (practice.steps[step] ?? null) : null,
      mastered,
      thisWeek: entry ? entry.thisWeek : null,
      lastWeek: entry ? entry.lastWeek : null,
      mistake: entry ? mistakeOf(entry) : null,
      check,
    });
  }

  return {
    from,
    to: now,
    lessons: weekLessons.length,
    lessonCorrect: weekLessons.reduce((sum, lesson) => sum + lesson.correct, 0),
    lessonTotal: weekLessons.reduce((sum, lesson) => sum + lesson.total, 0),
    lastCheckAt: lastCheck?.createdAt ?? null,
    sounds,
  };
}

export function percent(correct: number, attempts: number): number {
  return attempts > 0 ? Math.round((100 * correct) / attempts) : 0;
}

/** Translation function, as i18next's `t`. */
export type Translate = (key: string, options?: Record<string, unknown>) => string;

export interface ReportTextOptions {
  childName: string;
  childAge?: number;
  t: Translate;
  formatDate: (date: Date) => string;
  /** Readable letters for a sound heard instead ("ʂ" -> "ш"). */
  heardLabel: (ipa: string) => string;
}

const STEP_KEY: Record<SoundStep, string> = {
  syllables: 'pronunciation.stepSyllables',
  reverse: 'pronunciation.stepReverse',
  start: 'pronunciation.stepStart',
  middle: 'pronunciation.stepMiddle',
  end: 'pronunciation.stepEnd',
};

const LEVEL_KEY: Record<SoundCheckResult['level'], string> = {
  clear: 'pronunciation.levelClear',
  unstable: 'pronunciation.levelUnstable',
  notYet: 'pronunciation.levelNotYet',
};

/** One line per fact about a sound, in the parent's language. */
export function reportSoundLines(
  sound: ReportSound,
  options: Pick<ReportTextOptions, 't' | 'heardLabel'>,
): string[] {
  const { t, heardLabel } = options;
  const lines: string[] = [];

  if (sound.mastered) {
    lines.push(t('report.stepMastered'));
  } else if (sound.step !== null && sound.stepName) {
    lines.push(
      t('report.step', {
        step: sound.step + 1,
        steps: sound.steps,
        name: t(STEP_KEY[sound.stepName]),
      }),
    );
  }

  const week = sound.thisWeek;
  const before = sound.lastWeek;
  if (week && week.attempts > 0) {
    lines.push(
      before && before.attempts > 0
        ? t('report.weekWithBefore', {
            correct: week.correct,
            total: week.attempts,
            percent: percent(week.correct, week.attempts),
            before: percent(before.correct, before.attempts),
          })
        : t('report.week', {
            correct: week.correct,
            total: week.attempts,
            percent: percent(week.correct, week.attempts),
          }),
    );
  } else if (before && before.attempts > 0) {
    lines.push(t('report.weekNone', { before: percent(before.correct, before.attempts) }));
  }

  if (sound.mistake) {
    const { count, total, heard } = sound.mistake;
    lines.push(
      heard === null
        ? t('report.mistakeDropped', { count, total, sound: sound.label })
        : t('report.mistakeHeard', { count, total, sound: sound.label, heard: heardLabel(heard) }),
    );
  }

  if (sound.check) {
    lines.push(
      t('report.check', {
        level: t(LEVEL_KEY[sound.check.level]),
        correct: sound.check.correct,
        total: sound.check.total,
      }),
    );
  }
  return lines;
}

/** The whole report as plain text, to share in a messenger or by mail. */
export function parentReportText(report: ParentReport, options: ReportTextOptions): string {
  const { t, formatDate, childName, childAge } = options;
  const parts: string[] = [];

  parts.push(
    childAge !== undefined
      ? t('report.textTitleAge', { name: childName, age: childAge })
      : t('report.textTitle', { name: childName }),
  );
  parts.push(t('report.period', { from: formatDate(report.from), to: formatDate(report.to) }));
  parts.push('');
  parts.push(
    report.lessons > 0
      ? t('report.lessons', {
          count: report.lessons,
          correct: report.lessonCorrect,
          total: report.lessonTotal,
        })
      : t('report.lessonsNone'),
  );
  if (report.lastCheckAt) {
    parts.push(t('report.lastCheck', { date: formatDate(new Date(report.lastCheckAt)) }));
  }

  if (report.sounds.length === 0) {
    parts.push('');
    parts.push(t('report.empty'));
  }
  for (const sound of report.sounds) {
    parts.push('');
    parts.push(t('report.soundTitle', { sound: sound.label }));
    reportSoundLines(sound, options).forEach((line) => parts.push(`• ${line}`));
  }

  parts.push('');
  parts.push(t('report.disclaimer'));
  return parts.join('\n');
}
