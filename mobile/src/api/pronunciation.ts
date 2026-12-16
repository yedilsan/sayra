import { Platform } from 'react-native';

import { api } from './client';
import type { Lang, PronunciationSession } from '@/types';

export interface AnalyzePronunciationPayload {
  childId: string;
  targetWord: string;
  language: Lang;
  audioUri: string;
  audioName: string;
  audioMimeType: string;
  /** "Sounds" practice: score only this sound in the word (e.g. "r"). */
  targetSound?: string;
}

export async function analyzePronunciation({
  childId,
  targetWord,
  language,
  audioUri,
  audioName,
  audioMimeType,
  targetSound,
}: AnalyzePronunciationPayload): Promise<PronunciationSession> {
  const form = new FormData();
  form.append('childId', childId);
  form.append('targetWord', targetWord);
  form.append('language', language);
  if (targetSound) {
    form.append('targetSound', targetSound);
  }
  if (Platform.OS === 'web') {
    // In a browser the recorder gives a blob: URL (usually webm), and FormData needs the
    // real Blob; the browser also sets the multipart boundary itself.
    const blob = await (await fetch(audioUri)).blob();
    const ext = blob.type.includes('webm') ? 'webm' : blob.type.includes('ogg') ? 'ogg' : 'm4a';
    form.append('audio', blob, `recording.${ext}`);
    const { data } = await api.post<PronunciationSession>('/pronunciation/analyze', form);
    return data;
  }

  // React Native's FormData accepts this {uri, name, type} shape for file parts.
  form.append('audio', {
    uri: audioUri,
    name: audioName,
    type: audioMimeType,
  } as unknown as Blob);

  const { data } = await api.post<PronunciationSession>('/pronunciation/analyze', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

export interface PronunciationWord {
  word: string;
  imageUrl: string;
}

/** Random practice words picked by the backend from the AAC cards. */
export async function getPronunciationWords(
  language: Lang,
  count = 5,
): Promise<PronunciationWord[]> {
  const { data } = await api.get<PronunciationWord[]>('/pronunciation/words', {
    params: { language, count },
  });
  return data;
}
