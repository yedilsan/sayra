import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';

import { getPronunciationWords } from '@/api/pronunciation';
import {
  getPronunciationItems,
  type PronunciationItem,
  type PronunciationTypeId,
} from '@/content/pronunciation-word-bank';
import { buildRunItems, displayWord, getSoundPractice } from '@/content/sound-practice';
import { useAuthStore } from '@/store/auth-store';
import type { Lang } from '@/types';

/** Languages whose "words" practice takes random words from the AAC cards. */
const AAC_WORD_LANGS: Lang[] = ['EN', 'RU', 'KZ'];
export const WORDS_PER_SESSION = 5;

export function usesAacWords(type: PronunciationTypeId, lang: Lang): boolean {
  return type === 'words' && AAC_WORD_LANGS.includes(lang);
}

/**
 * The words for one practice session. English, Russian and Kazakh "words" come from the
 * AAC cards, 5 random ones each time the screen opens; everything else (sounds, picture,
 * Japanese) uses the built-in list. If the backend can't give words, the built-in list is used too.
 * "Sounds" with a chosen sound (`soundId`) gives one practice run on the child's step of
 * that sound's ladder (`stepIndex`): 6 tries of its syllables or words.
 */
export function usePronunciationItems(
  type: PronunciationTypeId,
  lang: Lang,
  soundId?: string,
  stepIndex = 0,
): { items: PronunciationItem[]; isLoading: boolean } {
  const fromAac = usesAacWords(type, lang);
  const accessToken = useAuthStore((state) => state.accessToken);
  // A new key on every visit to the screen, so each session gets new random words.
  const [sessionKey] = useState(() => Date.now());

  const query = useQuery({
    queryKey: ['pronunciation', 'words', lang, sessionKey],
    queryFn: () => getPronunciationWords(lang, WORDS_PER_SESSION),
    enabled: fromAac && !!accessToken,
    staleTime: Infinity,
    gcTime: 0,
    retry: 1,
  });

  const builtIn = useMemo(() => {
    const sound = type === 'sounds' ? getSoundPractice(lang, soundId) : undefined;
    if (sound) {
      return buildRunItems(sound, stepIndex).map((item) => ({
        word: displayWord(item.word),
        targetWord: item.word,
        step: item.step,
        targetSound: sound.id,
      }));
    }
    return getPronunciationItems(type, lang);
  }, [type, lang, soundId, stepIndex]);

  if (!fromAac) {
    return { items: builtIn, isLoading: false };
  }
  if (query.isPending && query.fetchStatus === 'fetching') {
    return { items: [], isLoading: true };
  }
  if (query.data && query.data.length > 0) {
    return { items: query.data.map((w) => ({ word: w.word })), isLoading: false };
  }
  return { items: builtIn, isLoading: false };
}
