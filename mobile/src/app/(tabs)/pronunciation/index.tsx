import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { CategoryTile } from '@/components/CategoryTile';
import type { IconName } from '@/components/Icon';
import { Mascot } from '@/components/Mascot';
import { SpeechBubble } from '@/components/SpeechBubble';
import { PRONUNCIATION_TYPE_IDS, type PronunciationTypeId } from '@/content/pronunciation-word-bank';
import { colors, spacing, type, type KidColorName } from '@/theme';

const TYPE_VISUALS: Record<PronunciationTypeId, { icon: IconName; color: KidColorName }> = {
  sounds: { icon: 'volume', color: 'coral' },
  words: { icon: 'message', color: 'sky' },
  picture: { icon: 'smile', color: 'mint' },
};

export default function PronunciationTypesScreen() {
  const { t } = useTranslation();

  const labels: Record<PronunciationTypeId, { label: string; description: string }> = {
    sounds: { label: t('pronunciation.typeSounds'), description: t('pronunciation.typeSoundsDesc') },
    words: { label: t('pronunciation.typeWords'), description: t('pronunciation.typeWordsDesc') },
    picture: { label: t('pronunciation.typePicture'), description: t('pronunciation.typePictureDesc') },
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.hero}>
        <View style={styles.heroText}>
          <Text style={styles.title}>{t('pronunciation.title')}</Text>
          <SpeechBubble tone="sun" tail="topRight">
            <Text style={styles.bubbleText}>{t('pronunciation.subtitle')}</Text>
          </SpeechBubble>
        </View>
        <Mascot mood="talking" size={92} />
      </View>

      <View style={styles.list}>
        {PRONUNCIATION_TYPE_IDS.map((typeId) => (
          <CategoryTile
            key={typeId}
            title={labels[typeId].label}
            caption={labels[typeId].description}
            icon={TYPE_VISUALS[typeId].icon}
            color={TYPE_VISUALS[typeId].color}
            style={styles.tile}
            onPress={() => router.push(`/pronunciation/session?type=${typeId}`)}
          />
        ))}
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
  list: {
    gap: 12,
  },
  tile: {
    minHeight: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 16,
  },
});
