/**
 * Readable numbers for the "Sounds this week" card in the profile: the share of right
 * attempts per sound and how it moved since the week before. Pure functions, no React,
 * so they can be tested with `node --test`.
 */
import type { SoundProgress, SoundWeek } from '@/types';

/** Below this many attempts a change in percent says little, so it is not shown. */
export const MIN_ATTEMPTS_FOR_CHANGE = 3;

export type SoundTrend = 'up' | 'down' | 'same' | 'none';

export interface SoundProgressRow {
  sound: string;
  /** Share of right attempts in the last 7 days, 0–100, or null with no attempts. */
  percent: number | null;
  /** Share for the 7 days before, or null with no attempts. */
  lastPercent: number | null;
  correct: number;
  attempts: number;
  /** Percentage points since the week before (null when either week is too thin). */
  change: number | null;
  trend: SoundTrend;
  /** How the bar is coloured: good from 80%, ok from 50%, else practise. */
  level: 'good' | 'ok' | 'practise' | 'none';
}

export function weekPercent(week: SoundWeek): number | null {
  return week.attempts > 0 ? Math.round((100 * week.correct) / week.attempts) : null;
}

export function soundProgressRow(progress: SoundProgress): SoundProgressRow {
  const percent = weekPercent(progress.thisWeek);
  const lastPercent = weekPercent(progress.lastWeek);
  const comparable =
    percent !== null &&
    lastPercent !== null &&
    progress.thisWeek.attempts >= MIN_ATTEMPTS_FOR_CHANGE &&
    progress.lastWeek.attempts >= MIN_ATTEMPTS_FOR_CHANGE;
  const change = comparable ? percent - lastPercent : null;
  let trend: SoundTrend = 'none';
  if (change !== null) {
    trend = change >= 5 ? 'up' : change <= -5 ? 'down' : 'same';
  }
  let level: SoundProgressRow['level'] = 'none';
  if (percent !== null) {
    level = percent >= 80 ? 'good' : percent >= 50 ? 'ok' : 'practise';
  }
  return {
    sound: progress.sound,
    percent,
    lastPercent,
    correct: progress.thisWeek.correct,
    attempts: progress.thisWeek.attempts,
    change,
    trend,
    level,
  };
}

/** Rows for the card: sounds tried this week first (in practice order), then the rest. */
export function soundProgressRows(progress: SoundProgress[] | undefined): SoundProgressRow[] {
  const rows = (progress ?? []).map(soundProgressRow);
  return [
    ...rows.filter((row) => row.attempts > 0),
    ...rows.filter((row) => row.attempts === 0),
  ];
}
