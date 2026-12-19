import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { specialistHint } from '@/content/sound-check';
import { getSoundPractice } from '@/content/sound-practice';
import { useChildren } from '@/hooks/useChildren';
import { useSoundChecks } from '@/hooks/useProgress';
import { useChildStore } from '@/store/child-store';
import { colors, radii, type } from '@/theme';
import type { Lang } from '@/types';

/**
 * A soft "it may be worth seeing a speech therapist" for the active child, when two sound
 * checks a week apart both found a sound not clear that most children of this age already
 * say clearly. Shows nothing otherwise. Never a diagnosis.
 */
export function SpecialistHintCard({ lang }: { lang: Lang }) {
  const { t } = useTranslation();
  const activeChildId = useChildStore((state) => state.activeChildId);
  const children = useChildren();
  const child = children.data?.find((entry) => entry.id === activeChildId);
  const checks = useSoundChecks(activeChildId, lang);

  const hint = specialistHint(lang, checks.data ?? [], child?.age);
  if (!hint) {
    return null;
  }
  const sounds = hint.sounds
    .map((sound) => t('specialist.sound', { sound: getSoundPractice(lang, sound)?.label ?? sound }))
    .join(', ');

  return (
    <View style={styles.card} accessibilityRole="summary">
      <View style={styles.header}>
        <Icon name="stethoscope" size={22} color={colors.primary} />
        <Text style={styles.title}>{t('specialist.title')}</Text>
      </View>
      <Text style={styles.body}>{t('specialist.body', { sounds })}</Text>
      <Text style={styles.note}>{t('specialist.note')}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/therapists')}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <Text style={styles.buttonText}>{t('specialist.find')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 8,
    padding: 16,
    borderRadius: radii.lg,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    ...type.h3,
    color: colors.ink,
    flexShrink: 1,
  },
  body: {
    ...type.body,
    color: colors.ink,
  },
  note: {
    ...type.caption,
    color: colors.inkMuted,
  },
  button: {
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: colors.primary,
  },
  pressed: {
    opacity: 0.8,
  },
  buttonText: {
    ...type.bodyStrong,
    color: colors.white,
  },
});
