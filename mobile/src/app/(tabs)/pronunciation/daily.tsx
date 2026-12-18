import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Mascot } from '@/components/Mascot';
import { ScreenHeader } from '@/components/ScreenHeader';
import { DAILY_ROUNDS, pickWarmups } from '@/content/daily-lesson';
import { TRIES_PER_RUN } from '@/content/sound-practice';
import { useDailyLesson } from '@/hooks/useDailyLesson';
import { useCompleteExercise, useExercisesByType } from '@/hooks/useExercises';
import { useAuthStore } from '@/store/auth-store';
import { colors, kidColors, radii, spacing, type } from '@/theme';
import { pickLocalized } from '@/utils/localized';

/**
 * "Today's lesson", before the practice: the sound for today (or the one in `?sound=`), a warm-up for the tongue and
 * lips chosen for that sound, then the practice runs on the child's ladder step (session
 * screen, `daily=1`).
 */
export default function DailyLessonScreen() {
  const { t } = useTranslation();
  const lang = useAuthStore((state) => state.user?.language ?? 'EN');
  const daily = useDailyLesson(lang);
  const exercises = useExercisesByType('articulation');
  const completeExercise = useCompleteExercise();

  // A sound can come with the link (the "Warm up" button under a usual mistake), and the
  // parent can pick another sound for today.
  const params = useLocalSearchParams<{ sound?: string }>();
  const [chosenSound, setChosenSound] = useState<string | null>(
    typeof params.sound === 'string' ? params.sound : null,
  );
  const [choosing, setChoosing] = useState(false);
  // null: the plan; a number: which warm-up exercise is on screen.
  const [warmupAt, setWarmupAt] = useState<number | null>(null);

  const sound = daily.sounds.find((entry) => entry.id === chosenSound) ?? daily.sound;
  const warmups = sound ? pickWarmups(sound.id, exercises.data ?? []) : [];
  const ladderStep = daily.ladders.find((entry) => entry.sound === sound?.id)?.step ?? 0;

  function startPractice() {
    if (!sound) {
      return;
    }
    // Replace, so "back" from the practice goes to the list, not to the warm-up.
    router.replace(
      `/pronunciation/session?type=sounds&sound=${encodeURIComponent(sound.id)}&daily=1`,
    );
  }

  function start() {
    if (warmups.length === 0) {
      startPractice();
      return;
    }
    setWarmupAt(0);
  }

  function finishWarmup(at: number) {
    const exercise = warmups[at];
    if (exercise) {
      // Counts toward the day's exercise goal too.
      completeExercise.mutate({
        exerciseId: exercise.id,
        durationSeconds: exercise.durationSeconds ?? 30,
      });
    }
    if (at + 1 < warmups.length) {
      setWarmupAt(at + 1);
    } else {
      startPractice();
    }
  }

  if (warmupAt !== null && warmups[warmupAt]) {
    const exercise = warmups[warmupAt];
    const instruction = pickLocalized(exercise, 'instruction', lang);
    return (
      <ScrollView contentContainerStyle={styles.content}>
        <ScreenHeader backLabel={t('pronunciation.dailyTitle')} />
        <Card style={styles.card}>
          <Text style={styles.caption}>
            {t('pronunciation.dailyWarmup', { n: warmupAt + 1, count: warmups.length })}
          </Text>
          <Text style={styles.headline}>{pickLocalized(exercise, 'title', lang)}</Text>
          {exercise.mediaUrl ? (
            <Image source={{ uri: exercise.mediaUrl }} style={styles.media} contentFit="cover" />
          ) : null}
          {instruction ? <Text style={styles.body}>{instruction}</Text> : null}
        </Card>
        <Button
          variant="kid"
          label={t('pronunciation.dailyWarmupDone')}
          onPress={() => finishWarmup(warmupAt)}
        />
      </ScrollView>
    );
  }

  const stepText = !sound
    ? null
    : ladderStep >= sound.steps.length
      ? t('pronunciation.ladderReview')
      : t('pronunciation.ladderStep', { step: ladderStep + 1, steps: sound.steps.length });

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <ScreenHeader backLabel={t('pronunciation.dailyTitle')} />
      <Card style={styles.card}>
        <Mascot mood="talking" size={88} />
        {daily.isLoading || !sound ? (
          <Text style={styles.body}>{t('common.loading')}</Text>
        ) : (
          <>
            <Text style={styles.headline}>
              {t('pronunciation.dailySoundToday', { sound: sound.label })}
            </Text>
            {stepText ? <Text style={styles.caption}>{stepText}</Text> : null}
            <View style={styles.plan}>
              <Text style={styles.body}>{t('pronunciation.dailyPlanWarmup')}</Text>
              <Text style={styles.body}>
                {t('pronunciation.dailyPlanPractice', {
                  rounds: DAILY_ROUNDS,
                  tries: TRIES_PER_RUN,
                })}
              </Text>
            </View>
            {daily.streak > 0 ? (
              <Text style={styles.streak}>
                {t('pronunciation.dailyStreak', { count: daily.streak })}
              </Text>
            ) : null}
            {daily.doneToday ? (
              <Text style={styles.caption}>{t('pronunciation.dailyDoneAlready')}</Text>
            ) : null}
          </>
        )}
      </Card>

      {choosing ? (
        <View style={styles.chips}>
          {daily.sounds.map((entry) => {
            const selected = entry.id === sound?.id;
            return (
              <Pressable
                key={entry.id}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => {
                  setChosenSound(entry.id);
                  setChoosing(false);
                }}
                style={[styles.chip, selected ? styles.chipSelected : null]}
              >
                <Text style={styles.chipText}>{entry.label}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <View style={styles.buttons}>
        <Button
          variant="secondary"
          label={t('pronunciation.dailyOtherSound')}
          onPress={() => setChoosing((open) => !open)}
          disabled={!sound}
          style={styles.flexButton}
        />
        <Button
          variant="kid"
          label={t('pronunciation.dailyStart')}
          onPress={start}
          disabled={!sound || daily.isLoading}
          style={styles.flexButton}
        />
      </View>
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
  card: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 20,
    borderRadius: radii.lg,
  },
  headline: {
    ...type.h2,
    color: colors.ink,
    textAlign: 'center',
  },
  caption: {
    ...type.caption,
    color: colors.inkMuted,
    textAlign: 'center',
  },
  body: {
    ...type.body,
    color: colors.ink,
  },
  streak: {
    ...type.bodyStrong,
    color: colors.primary,
  },
  plan: {
    alignSelf: 'stretch',
    gap: 6,
  },
  media: {
    width: 200,
    height: 140,
    borderRadius: radii.lg,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    minWidth: 52,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: radii.xl,
    backgroundColor: kidColors.sky.soft,
    alignItems: 'center',
  },
  chipSelected: {
    backgroundColor: kidColors.sun.main,
  },
  chipText: {
    ...type.bodyStrong,
    color: colors.ink,
  },
  buttons: {
    flexDirection: 'row',
    gap: 12,
  },
  flexButton: {
    flex: 1,
    paddingHorizontal: 12,
  },
});
