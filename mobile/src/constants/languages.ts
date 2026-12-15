import type { Lang } from '@/types';

/**
 * Each language is labelled in its own language — on the first-launch picker the user
 * can't necessarily read the current one.
 */
export const LANG_LABELS: Record<Lang, { native: string; english: string }> = {
  RU: { native: 'Русский', english: 'Russian' },
  KZ: { native: 'Қазақша', english: 'Kazakh' },
  JA: { native: '日本語', english: 'Japanese' },
  EN: { native: 'English', english: 'English' },
};
