import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AvatarCircle } from '@/components/AvatarCircle';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { ErrorState } from '@/components/ErrorState';
import { Icon } from '@/components/Icon';
import { TextField } from '@/components/TextField';
import { useSpecialists } from '@/hooks/useSpecialists';
import { colors, spacing, type } from '@/theme';
import type { Specialist } from '@/types';

function matchesQuery(specialist: Specialist, query: string): boolean {
  const haystack = [specialist.name, specialist.city ?? '', ...specialist.specializations]
    .join(' ')
    .toLowerCase();
  return haystack.includes(query.toLowerCase());
}

export default function TherapistsScreen() {
  const { t } = useTranslation();
  const specialistsQuery = useSpecialists();

  const [query, setQuery] = useState('');
  const [specialty, setSpecialty] = useState<string | null>(null);

  const specialists = specialistsQuery.data ?? [];

  const specialties = useMemo(() => {
    const unique = new Set<string>();
    specialists.forEach((specialist) => {
      specialist.specializations.forEach((item) => unique.add(item));
    });
    return Array.from(unique).sort();
  }, [specialists]);

  const filtered = useMemo(
    () =>
      specialists.filter((specialist) => {
        const queryOk = !query.trim() || matchesQuery(specialist, query.trim());
        const specialtyOk = !specialty || specialist.specializations.includes(specialty);
        return queryOk && specialtyOk;
      }),
    [specialists, query, specialty],
  );

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <Text style={styles.title}>{t('therapists.title')}</Text>
        <Text style={styles.subtitle}>{t('therapists.subtitle')}</Text>
      </View>

      <TextField
        icon="search"
        value={query}
        onChangeText={setQuery}
        placeholder={t('therapists.searchPlaceholder')}
        autoCapitalize="none"
        accessibilityLabel={t('therapists.searchPlaceholder')}
      />

      {specialties.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
          style={styles.chipScroll}
        >
          <Chip
            label={t('therapists.allSpecialties')}
            selected={specialty === null}
            onPress={() => setSpecialty(null)}
          />
          {specialties.map((item) => {
            const active = specialty === item;
            return (
              <Chip
                key={item}
                label={item}
                selected={active}
                onPress={() => setSpecialty(active ? null : item)}
              />
            );
          })}
        </ScrollView>
      ) : null}

      {specialistsQuery.isPending ? (
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      ) : specialistsQuery.isError ? (
        <ErrorState onRetry={() => void specialistsQuery.refetch()} />
      ) : filtered.length === 0 ? (
        <Text style={styles.emptyText}>{t('therapists.noResults')}</Text>
      ) : (
        <View style={styles.list}>
          {filtered.map((specialist) => (
            <Card key={specialist.id} style={styles.card}>
              {specialist.photoUrl ? (
                <Image source={{ uri: specialist.photoUrl }} style={styles.photo} contentFit="cover" />
              ) : (
                <AvatarCircle id={specialist.id} name={specialist.name} size={56} />
              )}

              <View style={styles.cardText}>
                <Text style={styles.cardName}>{specialist.name}</Text>
                <Text style={styles.cardMeta} numberOfLines={2}>
                  {[specialist.specializations.join(', '), specialist.city]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
                {specialist.bio ? (
                  <Text style={styles.cardBio} numberOfLines={2}>
                    {specialist.bio}
                  </Text>
                ) : null}
                {specialist.phone ? (
                  <View style={styles.phoneRow}>
                    <Icon name="phone" size={16} color={colors.primary} />
                    <Text style={styles.cardPhone}>{specialist.phone}</Text>
                  </View>
                ) : null}
              </View>
            </Card>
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
    gap: spacing.md,
  },
  header: {
    gap: 4,
  },
  title: {
    ...type.h1,
    color: colors.ink,
  },
  subtitle: {
    ...type.body,
    color: colors.inkMuted,
  },
  chipScroll: {
    flexGrow: 0,
    marginHorizontal: -spacing.screenX,
  },
  chipRow: {
    gap: spacing.xs,
    paddingHorizontal: spacing.screenX,
    // Without this the chips stretch to the ScrollView's full cross-axis height.
    alignItems: 'center',
  },
  loader: {
    marginTop: spacing.xl,
  },
  emptyText: {
    ...type.body,
    color: colors.inkMuted,
    textAlign: 'center',
    marginTop: spacing.xl,
  },
  list: {
    gap: 12,
  },
  card: {
    flexDirection: 'row',
    gap: 14,
  },
  photo: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primarySoft,
  },
  cardText: {
    flex: 1,
    gap: 2,
  },
  cardName: {
    ...type.h3,
    color: colors.ink,
  },
  cardMeta: {
    ...type.caption,
    color: colors.inkMuted,
  },
  cardBio: {
    ...type.caption,
    color: colors.inkFaint,
    marginTop: 4,
  },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  cardPhone: {
    ...type.bodyStrong,
    color: colors.primary,
  },
});
