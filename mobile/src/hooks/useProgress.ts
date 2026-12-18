import { useQuery } from '@tanstack/react-query';
import { isAxiosError } from 'axios';

import * as progressApi from '@/api/progress';
import type { Lang } from '@/types';

export function useProgressSummary(childId: string | null) {
  return useQuery({
    queryKey: ['progress', childId, 'summary'],
    queryFn: () => progressApi.getSummary(childId as string),
    enabled: !!childId,
  });
}

export function useProgressSessions(childId: string | null) {
  return useQuery({
    queryKey: ['progress', childId, 'sessions'],
    queryFn: () => progressApi.getSessions(childId as string),
    enabled: !!childId,
  });
}

/** Each practised sound's place on its ladder (step and streak) in one language. */
export function useSoundLadders(childId: string | null, language: Lang) {
  return useQuery({
    queryKey: ['progress', childId, 'sound-ladder', language],
    queryFn: () => progressApi.getSoundLadders(childId as string, language),
    enabled: !!childId,
    // A server without the ladder yet answers 404: start at the first step at once.
    retry: (failures, error) => failures < 1 && !(isAxiosError(error) && error.response),
  });
}

/** The child's latest sound checks in one language, newest first. */
export function useSoundChecks(childId: string | null, language: Lang) {
  return useQuery({
    queryKey: ['progress', childId, 'sound-checks', language],
    queryFn: () => progressApi.getSoundChecks(childId as string, language),
    enabled: !!childId,
    retry: (failures, error) => failures < 1 && !(isAxiosError(error) && error.response),
  });
}

/** The child's "Today's lesson" history in one language, newest first. */
export function useDailyLessons(childId: string | null, language: Lang) {
  return useQuery({
    queryKey: ['progress', childId, 'daily-lessons', language],
    queryFn: () => progressApi.getDailyLessons(childId as string, language),
    enabled: !!childId,
    retry: (failures, error) => failures < 1 && !(isAxiosError(error) && error.response),
  });
}
