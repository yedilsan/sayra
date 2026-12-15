import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { Mascot } from '@/components/Mascot';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SpeechBubble } from '@/components/SpeechBubble';
import { DEFAULT_EXERCISE_DURATION_SECONDS } from '@/constants/exercises';
import { useCompleteExercise, useExercisesByType, useExerciseTypes } from '@/hooks/useExercises';
import { useAuthStore } from '@/store/auth-store';
import { colors, radii, spacing, type } from '@/theme';
import { pickLocalized } from '@/utils/localized';

export default function ExerciseDetailScreen() {
  const { t } = useTranslation();
  const { id, typeSlug } = useLocalSearchParams<{ id: string; typeSlug?: string }>();
  const lang = useAuthStore((state) => state.user?.language ?? 'EN');

  const typesQuery = useExerciseTypes();
  const exercisesQuery = useExercisesByType(typeSlug);
  const completeExercise = useCompleteExercise();

  const exercise = exercisesQuery.data?.find((item) => item.id === id);
  const type = typesQuery.data?.find((item) => item.slug === typeSlug);
  const typeName = type ? pickLocalized(type, 'name', lang) : t('exercises.title');

  if (exercisesQuery.isPending) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (!exercise) {
    return (
      <ScrollView contentContainerStyle={styles.content}>
        <ScreenHeader backLabel={typeName} title={t('common.somethingWentWrong')} />
      </ScrollView>
    );
  }

  const instruction = pickLocalized(exercise, 'instruction', lang);
  const description = pickLocalized(exercise, 'description', lang);
  const isCompleted = completeExercise.isSuccess;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <ScreenHeader backLabel={typeName} title={pickLocalized(exercise, 'title', lang)} />

      {exercise.mediaUrl ? (
        <Image source={{ uri: exercise.mediaUrl }} style={styles.media} contentFit="cover" />
      ) : null}

      {instruction ? (
        <Card style={styles.card}>
          <View style={styles.cardLabelRow}>
            <Icon name="clock" size={18} color={colors.primary} />
            <Text style={styles.cardLabel}>{t('exercises.howToPractice')}</Text>
          </View>
          <Text style={styles.cardText}>{instruction}</Text>
        </Card>
      ) : null}

      {description && description !== instruction ? (
        <Text style={styles.description}>{description}</Text>
      ) : null}

      {isCompleted ? (
        <View style={styles.praiseRow}>
          <Mascot mood="cheer" size={76} />
          <SpeechBubble style={styles.praiseBubble}>
            <Text style={styles.praiseText}>{t('exercises.completed')}</Text>
          </SpeechBubble>
        </View>
      ) : null}

      <Button
        variant="kid"
        label={isCompleted ? t('exercises.completed') : t('exercises.markComplete')}
        icon={isCompleted ? <Icon name="check" size={22} color={colors.ink} /> : undefined}
        onPress={() =>
          completeExercise.mutate({
            exerciseId: exercise.id,
            durationSeconds: exercise.durationSeconds ?? DEFAULT_EXERCISE_DURATION_SECONDS,
          })
        }
        loading={completeExercise.isPending}
        disabled={isCompleted}
        style={styles.completeButton}
      />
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
  media: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: radii.lg,
    backgroundColor: colors.primarySoft,
  },
  card: {
    gap: 8,
  },
  cardLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cardLabel: {
    ...type.caption,
    color: colors.primary,
  },
  cardText: {
    ...type.body,
    color: colors.ink,
  },
  description: {
    ...type.body,
    color: colors.inkMuted,
  },
  praiseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  praiseBubble: {
    flex: 1,
  },
  praiseText: {
    ...type.h2,
    color: colors.success,
  },
  completeButton: {
    marginTop: 'auto',
  },
});
