import { router } from 'expo-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/Card';
import { CategoryTile } from '@/components/CategoryTile';
import { ErrorState } from '@/components/ErrorState';
import { Mascot } from '@/components/Mascot';
import { ProgressBar } from '@/components/ProgressBar';
import { SpeechBubble } from '@/components/SpeechBubble';
import { Stars } from '@/components/Stars';
import { DAILY_GOAL, getExerciseVisual } from '@/constants/exercise-visuals';
import { useActiveChild } from '@/hooks/useActiveChild';
import { useExerciseTypes } from '@/hooks/useExercises';
import { useProgressSessions } from '@/hooks/useProgress';
import { useAuthStore } from '@/store/auth-store';
import { colors, spacing, type } from '@/theme';
import { pickLocalized } from '@/utils/localized';

function isToday(iso: string): boolean {
  const date = new Date(iso);
  const now = new Date();
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
}

export default function ExerciseTypesScreen() {
  const { t } = useTranslation();
  const lang = useAuthStore((state) => state.user?.language ?? 'EN');
  const typesQuery = useExerciseTypes();
  const activeChild = useActiveChild();
  const sessionsQuery = useProgressSessions(activeChild?.id ?? null);

  const doneToday = useMemo(
    () => (sessionsQuery.data ?? []).filter((session) => isToday(session.occurredAt)).length,
    [sessionsQuery.data],
  );
  const goalDone = Math.min(doneToday, DAILY_GOAL);

  const types = typesQuery.data ?? [];

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.hero}>
        <View style={styles.heroText}>
          <Text style={styles.title}>
            {activeChild ? t('exercises.greeting', { name: activeChild.name }) : t('exercises.title')}
          </Text>
          <SpeechBubble tone="sun" tail="topRight">
            <Text style={styles.bubbleText}>{t('exercises.subtitle')}</Text>
          </SpeechBubble>
        </View>
        <Mascot mood="talking" size={92} />
      </View>

      <Card style={styles.goalCard}>
        <View style={styles.goalHeader}>
          <Text style={styles.goalTitle}>{t('exercises.dailyGoal')}</Text>
          <Text style={styles.goalCount}>
            {t('exercises.dailyGoalCount', { done: goalDone, total: DAILY_GOAL })}
          </Text>
        </View>
        <ProgressBar value={goalDone / DAILY_GOAL} />
        <Stars earned={goalDone} total={DAILY_GOAL} />
      </Card>

      {typesQuery.isPending ? (
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      ) : typesQuery.isError ? (
        <ErrorState onRetry={() => void typesQuery.refetch()} />
      ) : (
        <View style={styles.grid}>
          {types.map((exerciseType, index) => {
            const visual = getExerciseVisual(exerciseType);
            // An odd last tile spans the full row, like the fifth tile in the design.
            const fullWidth = index === types.length - 1 && types.length % 2 === 1;
            return (
              <CategoryTile
                key={exerciseType.id}
                title={pickLocalized(exerciseType, 'name', lang)}
                caption={pickLocalized(exerciseType, 'description', lang)}
                icon={visual.icon}
                color={visual.color}
                style={fullWidth ? styles.tileFull : styles.tileHalf}
                onPress={() => router.push(`/exercises/${exerciseType.slug}`)}
              />
            );
          })}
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
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  heroText: {
    flex: 1,
    gap: 10,
  },
  title: {
    ...type.h1,
    color: colors.ink,
  },
  bubbleText: {
    ...type.bodyStrong,
    color: colors.ink,
  },
  goalCard: {
    gap: 12,
  },
  goalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  goalTitle: {
    ...type.h3,
    color: colors.ink,
  },
  goalCount: {
    ...type.caption,
    color: colors.inkMuted,
  },
  loader: {
    marginTop: spacing.xl,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  tileHalf: {
    flexBasis: '47%',
    flexGrow: 1,
  },
  tileFull: {
    flexBasis: '100%',
  },
});
