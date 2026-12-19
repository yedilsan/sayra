import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { CategoryTile } from '@/components/CategoryTile';
import type { IconName } from '@/components/Icon';
import { Mascot } from '@/components/Mascot';
import { SpecialistHintCard } from '@/components/SpecialistHintCard';
import { SpeechBubble } from '@/components/SpeechBubble';
import { DAILY_ROUNDS } from '@/content/daily-lesson';
import { PRONUNCIATION_TYPE_IDS, type PronunciationTypeId } from '@/content/pronunciation-word-bank';
import { listenPairs } from '@/content/listening-game';
import { buildSoundCheckItems } from '@/content/sound-check';
import { getSoundPractices, TRIES_PER_RUN, usesSoundSteps } from '@/content/sound-practice';
import { useDailyLesson } from '@/hooks/useDailyLesson';
import { useSoundChecks } from '@/hooks/useProgress';
import { useAuthStore } from '@/store/auth-store';
import { useChildStore } from '@/store/child-store';
import { colors, spacing, type, type KidColorName } from '@/theme';

const TYPE_VISUALS: Record<PronunciationTypeId, { icon: IconName; color: KidColorName }> = {
  sounds: { icon: 'volume', color: 'coral' },
  words: { icon: 'message', color: 'sky' },
  picture: { icon: 'smile', color: 'mint' },
};

export default function PronunciationTypesScreen() {
  const { t } = useTranslation();
  const lang = useAuthStore((state) => state.user?.language ?? 'EN');
  const soundSteps = usesSoundSteps(lang);
  const activeChildId = useChildStore((state) => state.activeChildId);
  const checks = useSoundChecks(activeChildId, lang);
  const lastCheck = checks.data?.[0];
  const checkWords = buildSoundCheckItems(getSoundPractices(lang)).length;
  const daily = useDailyLesson(lang);

  function open(typeId: PronunciationTypeId) {
    // "Sounds" first asks which sound, then goes through syllables and words.
    if (typeId === 'sounds' && soundSteps) {
      router.push('/pronunciation/sounds');
      return;
    }
    router.push(`/pronunciation/session?type=${typeId}`);
  }

  const labels: Record<PronunciationTypeId, { label: string; description: string }> = {
    sounds: {
      label: t('pronunciation.typeSounds'),
      description: t(soundSteps ? 'pronunciation.typeSoundsStepsDesc' : 'pronunciation.typeSoundsDesc'),
    },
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
        <SpecialistHintCard lang={lang} />
        {soundSteps && daily.sound ? (
          // Today's lesson: one sound a day, with a warm-up, on the child's own step.
          <CategoryTile
            title={t('pronunciation.dailyTitle')}
            caption={
              daily.doneToday
                ? t('pronunciation.dailyDoneToday', { count: daily.streak })
                : [
                    t('pronunciation.dailyCaption', {
                      sound: daily.sound.label,
                      tries: DAILY_ROUNDS * TRIES_PER_RUN,
                    }),
                    daily.streak > 0 ? t('pronunciation.dailyStreak', { count: daily.streak }) : null,
                  ]
                    .filter(Boolean)
                    .join('\n')
            }
            icon={daily.doneToday ? 'check' : 'star'}
            color="lavender"
            style={styles.tile}
            onPress={() => router.push('/pronunciation/daily')}
          />
        ) : null}
        {checkWords > 0 ? (
          // The sound check comes first: it shows which sounds to practise.
          <CategoryTile
            title={t('pronunciation.typeCheck')}
            caption={
              lastCheck
                ? t('pronunciation.checkLastDone', {
                    date: new Date(lastCheck.createdAt).toLocaleDateString(),
                  })
                : t('pronunciation.typeCheckDesc', { count: checkWords })
            }
            icon="stethoscope"
            color="sun"
            style={styles.tile}
            onPress={() => router.push('/pronunciation/session?type=check')}
          />
        ) : null}
        {listenPairs(lang).length > 0 ? (
          // Telling sounds apart by ear comes before saying them.
          <CategoryTile
            title={t('listen.title')}
            caption={t('listen.tileCaption')}
            icon="headphones"
            color="mint"
            style={styles.tile}
            onPress={() => router.push('/pronunciation/listen')}
          />
        ) : null}
        {PRONUNCIATION_TYPE_IDS.map((typeId) => (
          <CategoryTile
            key={typeId}
            title={labels[typeId].label}
            caption={labels[typeId].description}
            icon={TYPE_VISUALS[typeId].icon}
            color={TYPE_VISUALS[typeId].color}
            style={styles.tile}
            onPress={() => open(typeId)}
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
