import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Mascot } from '@/components/Mascot';
import { ProgressSegments } from '@/components/ProgressSegments';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SpeechBubble } from '@/components/SpeechBubble';
import { Stars } from '@/components/Stars';
import { DEFAULT_EXERCISE_DURATION_SECONDS } from '@/constants/exercises';
import { useCompleteExercise, useExercisesByType, useExerciseTypes } from '@/hooks/useExercises';
import { useAuthStore } from '@/store/auth-store';
import { colors, kidColors, radii, shadows, spacing, type } from '@/theme';
import { pickLocalized } from '@/utils/localized';

const FEEDBACK_DELAY_MS = 1300;

type Feedback = 'correct' | 'incorrect' | null;

export default function ListenAndPointQuizScreen() {
  const { t } = useTranslation();
  const { typeSlug, start } = useLocalSearchParams<{ typeSlug: string; start?: string }>();
  const lang = useAuthStore((state) => state.user?.language ?? 'EN');

  const typesQuery = useExerciseTypes();
  const exercisesQuery = useExercisesByType(typeSlug);
  const completeExercise = useCompleteExercise();

  const questions = exercisesQuery.data ?? [];
  const startIndex = Number(start ?? 0) || 0;

  const [round, setRound] = useState(startIndex);
  const [feedback, setFeedback] = useState<Feedback>(null);
  /** The option the child just tapped, so its card can show right / wrong. */
  const [picked, setPicked] = useState<string | null>(null);
  const [missedThisRound, setMissedThisRound] = useState(false);
  const [firstTryCorrect, setFirstTryCorrect] = useState(0);
  const [isComplete, setIsComplete] = useState(false);

  // Mirrors the prototype's `_analyzeTimer` cleanup so a pending advance never
  // fires after the screen unmounts.
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    return () => {
      if (advanceTimer.current) {
        clearTimeout(advanceTimer.current);
      }
    };
  }, []);

  const type = typesQuery.data?.find((item) => item.slug === typeSlug);
  const typeName = type ? pickLocalized(type, 'name', lang) : t('exercises.title');
  const question = questions[round];

  function restart() {
    if (advanceTimer.current) {
      clearTimeout(advanceTimer.current);
    }
    setRound(0);
    setFeedback(null);
    setPicked(null);
    setMissedThisRound(false);
    setFirstTryCorrect(0);
    setIsComplete(false);
  }

  function handleAnswer(optionKey: string, isCorrect: boolean) {
    if (feedback || !question) {
      return;
    }
    setPicked(optionKey);

    if (!isCorrect) {
      setFeedback('incorrect');
      setMissedThisRound(true);
      advanceTimer.current = setTimeout(() => {
        setFeedback(null);
        setPicked(null);
      }, FEEDBACK_DELAY_MS);
      return;
    }

    setFeedback('correct');
    if (!missedThisRound) {
      setFirstTryCorrect((prev) => prev + 1);
    }
    completeExercise.mutate({
      exerciseId: question.id,
      durationSeconds: question.durationSeconds ?? DEFAULT_EXERCISE_DURATION_SECONDS,
    });

    advanceTimer.current = setTimeout(() => {
      setFeedback(null);
      setPicked(null);
      setMissedThisRound(false);
      if (round >= questions.length - 1) {
        setIsComplete(true);
      } else {
        setRound((prev) => prev + 1);
      }
    }, FEEDBACK_DELAY_MS);
  }

  if (exercisesQuery.isPending) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (isComplete) {
    const stars = questions.length > 0 ? Math.round((firstTryCorrect / questions.length) * 3) : 0;
    return (
      <ScrollView contentContainerStyle={styles.completeContent}>
        <Mascot mood="cheer" size={120} />
        <Text style={styles.completeTitle}>{t('exercises.quizCompleteTitle')}</Text>
        <Stars earned={stars} total={3} size={36} />
        <Text style={styles.completeScore}>
          {t('exercises.quizCompleteScore', { correct: firstTryCorrect, total: questions.length })}
        </Text>
        <View style={styles.completeButtons}>
          <Button variant="kid" label={t('exercises.tryAgain')} onPress={restart} />
          <Button
            label={t('exercises.backToExercises')}
            variant="secondary"
            onPress={() => router.back()}
          />
        </View>
      </ScrollView>
    );
  }

  if (!question) {
    return (
      <ScrollView contentContainerStyle={styles.content}>
        <ScreenHeader backLabel={typeName} title={t('common.somethingWentWrong')} />
      </ScrollView>
    );
  }

  const options = question.optionImages ?? [];

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <ScreenHeader
        backLabel={typeName}
        accessory={
          <View style={styles.progress}>
            <ProgressSegments
              total={questions.length}
              done={round + (feedback === 'correct' ? 1 : 0)}
              height={8}
              fillColor={kidColors.mint.main}
            />
            <Text style={styles.progressLabel}>
              {t('exercises.quizProgress', { current: round + 1, total: questions.length })}
            </Text>
          </View>
        }
      />

      <View style={styles.prompt}>
        <Mascot mood="talking" size={84} />
        <SpeechBubble style={styles.promptBubble}>
          <Text style={styles.promptLabel}>{t('exercises.pointToThe')}</Text>
          <Text style={styles.promptWord}>{pickLocalized(question, 'instruction', lang)}</Text>
        </SpeechBubble>
      </View>

      <View style={styles.optionsGrid}>
        {options.map((option) => {
          const isPicked = picked === option.imageUrl;
          const showCorrect = isPicked && feedback === 'correct';
          const showWrong = isPicked && feedback === 'incorrect';
          return (
            <Pressable
              key={option.imageUrl}
              onPress={() => handleAnswer(option.imageUrl, option.isCorrect)}
              disabled={!!feedback}
              accessibilityRole="button"
              accessibilityLabel={pickLocalized(option, 'label', lang)}
              style={({ pressed }) => [
                styles.optionCard,
                showCorrect && styles.optionCorrect,
                showWrong && styles.optionWrong,
                pressed && styles.optionPressed,
              ]}
            >
              <Image source={{ uri: option.imageUrl }} style={styles.optionImage} contentFit="contain" />
              <Text style={styles.optionLabel} numberOfLines={1}>
                {pickLocalized(option, 'label', lang)}
              </Text>
              {showCorrect ? (
                <View style={styles.checkBadge}>
                  <Icon name="check" size={20} color={colors.white} strokeWidth={3} />
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>

      {feedback ? (
        <View
          style={[styles.feedback, feedback === 'correct' ? styles.feedbackCorrect : styles.feedbackIncorrect]}
          accessibilityLiveRegion="polite"
        >
          <Icon
            name={feedback === 'correct' ? 'star-fill' : 'refresh'}
            size={28}
            color={feedback === 'correct' ? kidColors.sun.main : colors.ink}
          />
          <Text
            style={[
              styles.feedbackText,
              feedback === 'correct' ? styles.feedbackTextCorrect : styles.feedbackTextIncorrect,
            ]}
          >
            {feedback === 'correct' ? t('exercises.correctShort') : t('exercises.incorrect')}
          </Text>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.screenX,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xxl + 56,
    gap: spacing.md,
  },
  progress: {
    gap: 6,
  },
  progressLabel: {
    ...type.caption,
    color: colors.inkMuted,
  },
  prompt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  promptBubble: {
    flex: 1,
  },
  promptLabel: {
    ...type.bodyStrong,
    color: colors.inkMuted,
  },
  promptWord: {
    ...type.h1,
    color: colors.ink,
    textTransform: 'uppercase',
  },
  optionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  optionCard: {
    flexBasis: '47%',
    flexGrow: 1,
    aspectRatio: 1,
    backgroundColor: colors.surface,
    borderRadius: 28,
    borderWidth: 1.5,
    borderColor: colors.line,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    ...shadows.card,
  },
  optionCorrect: {
    backgroundColor: kidColors.mint.soft,
    borderWidth: 4,
    borderColor: kidColors.mint.main,
  },
  optionWrong: {
    backgroundColor: kidColors.coral.soft,
    borderWidth: 4,
    borderColor: kidColors.coral.main,
  },
  optionPressed: {
    transform: [{ scale: 0.97 }],
  },
  optionImage: {
    width: '70%',
    aspectRatio: 1,
  },
  optionLabel: {
    ...type.kidLabel,
    color: colors.ink,
  },
  checkBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: kidColors.mint.main,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedback: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  feedbackCorrect: {
    backgroundColor: kidColors.mint.soft,
  },
  feedbackIncorrect: {
    backgroundColor: kidColors.coral.soft,
  },
  feedbackText: {
    ...type.h2,
  },
  feedbackTextCorrect: {
    color: colors.success,
  },
  feedbackTextIncorrect: {
    color: colors.ink,
  },
  completeContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.screenX,
    paddingVertical: spacing.xl,
    gap: spacing.sm,
  },
  completeTitle: {
    ...type.h1,
    color: colors.ink,
    textAlign: 'center',
  },
  completeScore: {
    ...type.body,
    color: colors.inkMuted,
    textAlign: 'center',
  },
  completeButtons: {
    alignSelf: 'stretch',
    gap: 12,
    marginTop: spacing.md,
  },
});
