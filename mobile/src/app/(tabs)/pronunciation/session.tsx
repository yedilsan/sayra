import { isAxiosError } from 'axios';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { analyzePronunciation } from '@/api/pronunciation';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { Mascot } from '@/components/Mascot';
import { ProgressSegments } from '@/components/ProgressSegments';
import { RecordButton, type RecordPhase } from '@/components/RecordButton';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Stars } from '@/components/Stars';
import { type PronunciationTypeId } from '@/content/pronunciation-word-bank';
import { type SoundStep } from '@/content/sound-practice';
import { usePronunciationItems } from '@/hooks/usePronunciationItems';
import { useAuthStore } from '@/store/auth-store';
import { useChildStore } from '@/store/child-store';
import { colors, kidColors, radii, spacing, type } from '@/theme';
import type { PronunciationFeedback } from '@/types';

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
  const [error, setError] = useState<string | null>(null);
  // Step-by-step "Sounds": whether each item's target sound was said right (by index).
  const [results, setResults] = useState<Record<number, boolean>>({});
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
  // A chosen sound goes once through its syllables and words, then shows a summary.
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
        targetWord: item.word,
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
      setResults((prev) => ({ ...prev, [index]: parsed?.isCorrect ?? false }));
      setPhase('result');
    } catch (err) {
      if (!isMounted.current) {
        return;
      }
      // The backend answers NO_SPEECH for a silent recording or a dead microphone.
      const code = isAxiosError<{ code?: string }>(err)
        ? err.response?.data?.code
        : undefined;
      setError(
        t(code === 'NO_SPEECH' ? 'pronunciation.noSpeech' : 'pronunciation.analyzeFailed'),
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
    setError(null);
    setPhase('idle');
  }

  function handleNext() {
    setFeedback(null);
    setError(null);
    setPhase('idle');
    if (isSoundSteps && isLastItem) {
      setFinished(true);
      return;
    }
    setIndex((prev) => (prev + 1) % Math.max(items.length, 1));
  }

  function handleRestart() {
    setIndex(0);
    setResults({});
    setFinished(false);
    setFeedback(null);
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

  const headerLabel =
    isSoundSteps && item?.targetSound
      ? `${typeLabels[typeId]} · ${item.targetSound}`
      : typeLabels[typeId];

  if (finished) {
    const total = items.length;
    const correct = Object.values(results).filter(Boolean).length;
    return (
      <ScrollView contentContainerStyle={styles.content}>
        <ScreenHeader backLabel={headerLabel} />
        <Card style={styles.promptCard}>
          <Mascot mood="cheer" size={96} />
          <Text style={styles.resultHeadline}>{t('pronunciation.soundDone')}</Text>
          <Stars earned={accuracyToStars(total > 0 ? (100 * correct) / total : null, false)} total={3} />
          <Text style={styles.summaryText}>
            {t('pronunciation.soundSummary', { correct, total, sound: item?.targetSound ?? '' })}
          </Text>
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
            label={t('pronunciation.otherSound')}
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
          isSoundSteps ? <ProgressSegments total={items.length} done={index} /> : undefined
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
        ) : (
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
            {accuracy !== null ? (
              <View
                style={styles.scoreCircle}
                accessibilityLabel={t('pronunciation.accuracy', { accuracy })}
              >
                <Text style={styles.scoreText}>{accuracy}%</Text>
              </View>
            ) : null}
          </View>

          {feedback?.feedback || feedback?.tips ? (
            <View style={styles.parentBox}>
              <View style={styles.parentLabelRow}>
                <Icon name="stethoscope" size={18} color={colors.primary} />
                <Text style={styles.parentLabel}>{t('pronunciation.forParent')}</Text>
              </View>
              {feedback?.feedback ? <Text style={styles.parentText}>{feedback.feedback}</Text> : null}
              {feedback?.tips ? <Text style={styles.parentTips}>{feedback.tips}</Text> : null}
            </View>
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
              label={
                isSoundSteps && isLastItem ? t('pronunciation.finish') : t('pronunciation.next')
              }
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

/** 3 stars for a clean attempt, fewer as accuracy drops. */
function accuracyToStars(accuracy: number | null, isCorrect: boolean): number {
  if (accuracy === null) {
    return isCorrect ? 3 : 1;
  }
  if (accuracy >= 85) {
    return 3;
  }
  if (accuracy >= 60) {
    return 2;
  }
  return 1;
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
  scoreCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreText: {
    ...type.h3,
    color: colors.primaryDark,
  },
  parentBox: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: colors.line,
    padding: 16,
    gap: 6,
  },
  parentLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  parentLabel: {
    ...type.caption,
    color: colors.primary,
  },
  parentText: {
    ...type.body,
    color: colors.ink,
  },
  parentTips: {
    ...type.body,
    color: colors.inkMuted,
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
