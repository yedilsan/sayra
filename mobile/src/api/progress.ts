import { api } from './client';
import type { SoundCheckResult } from '@/content/sound-check';
import type { Lang, ProgressSession, ProgressSummary } from '@/types';

export async function getSummary(childId: string): Promise<ProgressSummary> {
  const { data } = await api.get<ProgressSummary>(`/progress/${childId}`);
  return data;
}

export async function getSessions(childId: string): Promise<ProgressSession[]> {
  const { data } = await api.get<ProgressSession[]>(`/progress/${childId}/sessions`);
  return data;
}

/** Where the child is on one sound's ladder: `step` past the last step means mastered. */
export interface SoundLadder {
  sound: string;
  step: number;
  streak: number;
}

export interface SoundLadderRun {
  language: Lang;
  sound: string;
  /** The step the run was on (its place in the sound's steps). */
  step: number;
  correct: number;
  total: number;
  /** How many steps the sound has in this language. */
  steps: number;
}

export interface SoundLadderResult extends SoundLadder {
  move: 'up' | 'down' | 'stay';
  passed: boolean;
}

export async function getSoundLadders(childId: string, language: Lang): Promise<SoundLadder[]> {
  const { data } = await api.get<SoundLadder[]>(`/progress/${childId}/sound-ladder`, {
    params: { language },
  });
  return data;
}

export async function recordSoundLadderRun(
  childId: string,
  run: SoundLadderRun,
): Promise<SoundLadderResult> {
  const { data } = await api.post<SoundLadderResult>(`/progress/${childId}/sound-ladder`, run);
  return data;
}

export interface SoundCheck {
  id: string;
  language: Lang;
  results: SoundCheckResult[];
  createdAt: string;
}

export async function getSoundChecks(childId: string, language: Lang): Promise<SoundCheck[]> {
  const { data } = await api.get<SoundCheck[]>(`/progress/${childId}/sound-checks`, {
    params: { language },
  });
  return data;
}

export async function recordSoundCheck(
  childId: string,
  language: Lang,
  results: Pick<SoundCheckResult, 'sound' | 'correct' | 'total'>[],
): Promise<SoundCheck> {
  const { data } = await api.post<SoundCheck>(`/progress/${childId}/sound-checks`, {
    language,
    results: results.map(({ sound, correct, total }) => ({ sound, correct, total })),
  });
  return data;
}

/** One finished "Today's lesson". */
export interface DailyLesson {
  id: string;
  language: Lang;
  sound: string;
  correct: number;
  total: number;
  createdAt: string;
}

/** The child's lessons in one language over the last weeks, newest first. */
export async function getDailyLessons(childId: string, language: Lang): Promise<DailyLesson[]> {
  const { data } = await api.get<DailyLesson[]>(`/progress/${childId}/daily-lessons`, {
    params: { language },
  });
  return data;
}

export async function recordDailyLesson(
  childId: string,
  lesson: { language: Lang; sound: string; correct: number; total: number },
): Promise<DailyLesson> {
  const { data } = await api.post<DailyLesson>(`/progress/${childId}/daily-lessons`, lesson);
  return data;
}
