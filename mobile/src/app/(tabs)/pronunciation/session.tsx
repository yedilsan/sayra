import { isAxiosError } from 'axios';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { analyzePronunciation } from '@/api/pronunciation';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Mascot } from '@/components/Mascot';
import { ProgressSegments } from '@/components/ProgressSegments';
import { RecordButton, type RecordPhase } from '@/components/RecordButton';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ParentDetails, WordSounds } from '@/components/SoundResult';
import { Stars } from '@/components/Stars';
import { type PronunciationTypeId } from '@/content/pronunciation-word-bank';
import { type SoundStep } from '@/content/sound-practice';
import { usePronunciationItems } from '@/hooks/usePronunciationItems';
import { useAuthStore } from '@/store/auth-store';
import { useChildStore } from '@/store/child-store';
import { colors, kidColors, radii, spacing, type } from '@/theme';
import type { PronunciationFeedback } from '@/types';
import {
  accuracyToStars,
  itemScore,
  summarizeSession,
  type ItemResult,
} from '@/utils/session-summary';
import { buildSoundBreakdown } from '@/utils/sound-breakdown';

export default function PronunciationSessionScreen() {
  const { t } = useTranslation();
  const { type, sound } = useLocalSearchParams<{ type: PronunciationTypeId; sound?: string }>();
  const lang = useAuthStore((state) => state.user?.language ?? 'EN');
  const activeChildId = useChildStore((state) => state.activeChildId);

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const isMounted = useRef(true);

  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<RecordPhase>('idle');
  const [feedback, setFeedback] = useState<PronunciationFeedback | null>(null);
  // What speech-to-text heard (RU/KZ/JA); ZIPA results carry their own sounds.
  const [transcript, setTranscript] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The last checked try of each word, by its place in the session; summed up at the end.
  const [results, setResults] = useState<Record<number, ItemResult>>({});
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    return () => {
      isMounted.current = false;
    };
  }, []);

  const typeId: PronunciationTypeId = type ?? 'sounds';
  const { items, isLoading: itemsLoading } = usePronunciationItems(typeId, lang, sound);
  const item = items.length > 0 ? items[index % items.length] : undefined;
  const isPictureType = typeId === 'picture';
  // Every session goes once through its words, then shows a summary.
  // A chosen sound ("Sounds") goes through its syllables and words in steps.
  const isSoundSteps = items.some((entry) => entry.step);
  const isLastItem = index >= items.length - 1;

  const stepLabels: Record<SoundStep, string> = {
    syllables: t('pronunciation.stepSyllables'),
    start: t('pronunciation.stepStart'),
    middle: t('pronunciation.stepMiddle'),
    end: t('pronunciation.stepEnd'),
  };

  const typeLabels: Record<PronunciationTypeId, string> = {
    sounds: t('pronunciation.typeSounds'),
    words: t('pronunciation.typeWords'),
    picture: t('pronunciation.typePicture'),
  };

  async function startRecording() {
    setError(null);
    const { granted } = await requestRecordingPermissionsAsync();
    if (!granted) {
      setError(t('pronunciation.permissionDenied'));
      return;
    }

    await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    setPhase('recording');
  }

  async function stopAndAnalyze() {
    setPhase('analyzing');
    try {
      await recorder.stop();
      const uri = recorder.uri;
      if (!uri || !activeChildId || !item) {
        throw new Error('Missing recording, active child or word');
      }

      const session = await analyzePronunciation({
        childId: activeChildId,
        targetWord: item.targetWord ?? item.word,
        language: lang,
        audioUri: uri,
        audioName: 'recording.m4a',
        audioMimeType: 'audio/m4a',
        targetSound: item.targetSound,
      });

      if (!isMounted.current) {
        return;
      }

      const parsed = session.aiFeedback
        ? (JSON.parse(session.aiFeedback) as PronunciationFeedback)
        : null;
      setFeedback(parsed);
      setTranscript(session.transcript);
      const isCorrect = parsed?.isCorrect ?? false;
      const accuracy = typeof parsed?.accuracy === 'number' ? parsed.accuracy : null;
      setResults((prev) => ({ ...prev, [index]: { isCorrect, accuracy } }));
      setPhase('result');
    } catch (err) {
      if (!isMounted.current) {
        return;
      }
      // The backend answers NO_SPEECH for a silent recording or a dead microphone.
      const code = isAxiosError<{ code?: string }>(err)
        ? err.response?.data?.code
        : undefined;
      // AI_KEY_MISSING: the server has no API key for this language's scoring.
      setError(
        t(
          code === 'NO_SPEECH'
            ? 'pronunciation.noSpeech'
            : code === 'AI_KEY_MISSING'
              ? 'pronunciation.notConfigured'
              : 'pronunciation.analyzeFailed',
        ),
      );
      setPhase('idle');
    }
  }

  function handleRecordPress() {
    if (!item) {
      return;
    }
    if (phase === 'idle') {
      void startRecording();
    } else if (phase === 'recording') {
      void stopAndAnalyze();
    }
  }

  function handleRetry() {
    setFeedback(null);
    setTranscript(null);
    setError(null);
    setPhase('idle');
  }

  function handleNext() {
    setFeedback(null);
    setTranscript(null);
    setError(null);
    setPhase('idle');
    if (isLastItem) {
      setFinished(true);
      return;
    }
    setIndex((prev) => prev + 1);
  }

  function handleRestart() {
    setIndex(0);
    setResults({});
    setFinished(false);
    setFeedback(null);
    setTranscript(null);
    setError(null);
    setPhase('idle');
  }

  const recordLabel =
    phase === 'recording'
      ? t('pronunciation.listening')
      : phase === 'analyzing'
        ? t('pronunciation.checking')
        : phase === 'result'
          ? t('pronunciation.done')
          : t('pronunciation.tapToRecord');

  const accuracy = typeof feedback?.accuracy === 'number' ? Math.round(feedback.accuracy) : null;
  const stars = accuracyToStars(accuracy, feedback?.isCorrect ?? false);
  const breakdown = useMemo(
    () => (item && feedback ? buildSoundBreakdown(item.word, feedback, lang) : null),
    [item, feedback, lang],
  );
  const showSounds = phase === 'result' && feedback !== null && item !== undefined;

  const headerLabel =
    isSoundSteps && item?.targetSound
      ? `${typeLabels[typeId]} · ${item.targetSound}`
      : typeLabels[typeId];

  if (finished) {
    const summary = summarizeSession(results, items.length);
    return (
      <ScrollView contentContainerStyle={styles.content}>
        <ScreenHeader backLabel={headerLabel} />
        <Card style={styles.promptCard}>
          <Mascot mood="cheer" size={96} />
          <Text style={styles.resultHeadline}>{t('pronunciation.soundDone')}</Text>
          <Stars earned={summary.stars} total={3} />
          <Text style={styles.summaryScore}>
            {t('pronunciation.summaryScore', { score: summary.score })}
          </Text>
          <Text style={styles.summaryText}>
            {isSoundSteps
              ? t('pronunciation.soundSummary', {
                  correct: summary.correct,
                  total: summary.total,
                  sound: item?.targetSound ?? '',
                })
              : t('pronunciation.wordsSummary', {
                  correct: summary.correct,
                  total: summary.total,
                })}
          </Text>
        </Card>
        <Card style={styles.summaryList}>
          {items.map((entry, entryIndex) => {
            const result = results[entryIndex];
            const score = result ? itemScore(result) : 0;
            const isClear = result?.isCorrect ?? false;
            return (
              <View
                key={`${entryIndex}-${entry.word}`}
                style={styles.summaryRow}
                accessible
                accessibilityLabel={t('pronunciation.summaryRow', { word: entry.word, score })}
              >
                <View
                  style={[styles.summaryDot, isClear ? styles.summaryDotClear : styles.summaryDotPractice]}
                />
                <Text style={styles.summaryWord} numberOfLines={1}>
                  {entry.word}
                </Text>
                <Text style={[styles.summaryPercent, isClear ? styles.percentClear : null]}>
                  {`${score}%`}
                </Text>
              </View>
            );
          })}
        </Card>
        <View style={styles.resultButtons}>
          <Button
            variant="secondary"
            label={t('pronunciation.again')}
            onPress={handleRestart}
            style={styles.flexButton}
          />
          <Button
            variant="kid"
            label={isSoundSteps ? t('pronunciation.otherSound') : t('pronunciation.finish')}
            onPress={() => router.back()}
            style={styles.flexButton}
          />
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <ScreenHeader
        backLabel={headerLabel}
        accessory={
          items.length > 0 ? <ProgressSegments total={items.length} done={index} /> : undefined
        }
      />

      <Card style={styles.promptCard}>
        {isSoundSteps && item?.step ? (
          <Text style={styles.stepLabel}>{stepLabels[item.step]}</Text>
        ) : null}
        <Text style={styles.promptLabel}>
          {isPictureType ? t('pronunciation.whatIsThis') : t('pronunciation.say')}
        </Text>
        {isPictureType ? (
          <View style={styles.pictureBox}>
            {item?.imageUrl ? (
              <Image source={{ uri: item.imageUrl }} style={styles.promptImage} contentFit="contain" />
            ) : null}
          </View>
        ) : null}
        {showSounds ? (
          // After a try the word turns into its sounds: green clear, orange to practise.
          <WordSounds word={item.word} breakdown={breakdown} isCorrect={feedback.isCorrect} />
        ) : isPictureType ? null : (
          <View style={styles.wordBox}>
            <Text style={styles.promptWord} adjustsFontSizeToFit numberOfLines={1}>
              {item?.word ?? (itemsLoading ? t('common.loading') : '')}
            </Text>
          </View>
        )}
      </Card>

      {phase === 'result' ? (
        <>
          <View style={styles.resultRow}>
            <Mascot mood={feedback?.isCorrect ? 'cheer' : 'happy'} size={76} />
            <View style={styles.resultText}>
              <Text style={styles.resultHeadline}>
                {feedback?.isCorrect ? t('pronunciation.resultGreat') : t('pronunciation.resultPractice')}
              </Text>
              <Stars earned={stars} total={3} />
            </View>
          </View>

          {feedback ? (
            <ParentDetails feedback={feedback} breakdown={breakdown} transcript={transcript} />
          ) : null}

          <View style={styles.resultButtons}>
            <Button
              variant="secondary"
              label={t('pronunciation.again')}
              onPress={handleRetry}
              style={styles.flexButton}
            />
            <Button
              variant="kid"
              label={isLastItem ? t('pronunciation.finish') : t('pronunciation.next')}
              onPress={handleNext}
              style={styles.flexButton}
            />
          </View>
        </>
      ) : (
        <View style={styles.recordArea}>
          <RecordButton phase={phase} onPress={handleRecordPress} />
          <Text style={styles.recordLabel}>{recordLabel}</Text>
          {error ? (
            <Text style={styles.error} accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.screenX,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xxl + 56,
    gap: spacing.md,
  },
  promptCard: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 20,
    borderRadius: radii.lg,
  },
  promptLabel: {
    ...type.bodyStrong,
    color: colors.inkMuted,
  },
  stepLabel: {
    ...type.caption,
    color: colors.primary,
    textTransform: 'uppercase',
  },
  summaryText: {
    ...type.body,
    color: colors.ink,
    textAlign: 'center',
  },
  summaryScore: {
    ...type.bodyStrong,
    color: colors.inkMuted,
  },
  summaryList: {
    gap: 10,
    borderRadius: radii.lg,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  summaryDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  summaryDotClear: {
    backgroundColor: kidColors.mint.main,
  },
  summaryDotPractice: {
    backgroundColor: colors.warning,
  },
  summaryWord: {
    ...type.bodyStrong,
    flex: 1,
    color: colors.ink,
  },
  summaryPercent: {
    ...type.bodyStrong,
    color: colors.inkMuted,
  },
  percentClear: {
    color: colors.success,
  },
  pictureBox: {
    width: 132,
    height: 132,
    borderRadius: radii.xl,
    backgroundColor: kidColors.sky.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  promptImage: {
    width: 104,
    height: 104,
  },
  wordBox: {
    alignSelf: 'stretch',
    minHeight: 96,
    borderRadius: radii.xl,
    backgroundColor: kidColors.sky.soft,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  promptWord: {
    ...type.display,
    fontSize: 40,
    lineHeight: 48,
    color: colors.ink,
    textAlign: 'center',
  },
  recordArea: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xl,
  },
  recordLabel: {
    ...type.bodyStrong,
    color: colors.inkMuted,
    textAlign: 'center',
  },
  error: {
    ...type.caption,
    color: colors.error,
    textAlign: 'center',
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  resultText: {
    flex: 1,
    gap: 6,
  },
  resultHeadline: {
    ...type.h2,
    color: colors.ink,
  },
  resultButtons: {
    flexDirection: 'row',
    gap: 12,
    marginTop: spacing.xs,
  },
  flexButton: {
    flex: 1,
    paddingHorizontal: 12,
  },
});
