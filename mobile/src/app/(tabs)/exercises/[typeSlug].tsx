import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { ErrorState } from '@/components/ErrorState';
import { ListCard } from '@/components/ListCard';
import { ScreenHeader } from '@/components/ScreenHeader';
import { getExerciseVisual } from '@/constants/exercise-visuals';
import { LISTEN_AND_POINT_SLUG } from '@/constants/exercises';
import { useExercisesByType, useExerciseTypes } from '@/hooks/useExercises';
import { useAuthStore } from '@/store/auth-store';
import { colors, kidColors, spacing } from '@/theme';
import { pickLocalized } from '@/utils/localized';

export default function ExerciseListScreen() {
  const { t } = useTranslation();
  const { typeSlug } = useLocalSearchParams<{ typeSlug: string }>();
  const lang = useAuthStore((state) => state.user?.language ?? 'EN');

  const typesQuery = useExerciseTypes();
  const exercisesQuery = useExercisesByType(typeSlug);

  const type = typesQuery.data?.find((item) => item.slug === typeSlug);
  const typeName = type ? pickLocalized(type, 'name', lang) : t('exercises.title');
  const isQuizType = typeSlug === LISTEN_AND_POINT_SLUG;
  const visual = getExerciseVisual(type ?? { id: typeSlug ?? '', slug: typeSlug ?? '' });

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <ScreenHeader
        backLabel={t('exercises.title')}
        title={typeName}
        subtitle={type ? pickLocalized(type, 'description', lang) : undefined}
      />

      {exercisesQuery.isPending ? (
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      ) : exercisesQuery.isError ? (
        <ErrorState onRetry={() => void exercisesQuery.refetch()} />
      ) : (
        <View style={styles.list}>
          {(exercisesQuery.data ?? []).map((exercise, index) => (
            <ListCard
              key={exercise.id}
              title={pickLocalized(exercise, 'title', lang)}
              subtitle={pickLocalized(exercise, 'description', lang)}
              icon={{ name: isQuizType ? 'play' : visual.icon, color: kidColors[visual.color].main }}
              onPress={() => {
                if (isQuizType) {
                  router.push(`/exercises/quiz?typeSlug=${typeSlug}&start=${index}`);
                } else {
                  router.push(`/exercises/detail/${exercise.id}?typeSlug=${typeSlug}`);
                }
              }}
            />
          ))}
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
  },
  loader: {
    marginTop: spacing.xl,
  },
  list: {
    gap: 12,
  },
});
