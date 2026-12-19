import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { CategoryTile } from '@/components/CategoryTile';
import { ScreenHeader } from '@/components/ScreenHeader';
import { displayWord, getSoundPractices } from '@/content/sound-practice';
import { useSoundLadders } from '@/hooks/useProgress';
import { useAuthStore } from '@/store/auth-store';
import { useChildStore } from '@/store/child-store';
import { KID_COLOR_NAMES, colors, spacing, type } from '@/theme';

/**
 * "Sounds" practice, step 0: pick the sound to work on (r, sh, l… in each language). Each
 * tile shows where the child is on that sound's ladder.
 */
export default function PronunciationSoundsScreen() {
  const { t } = useTranslation();
  const lang = useAuthStore((state) => state.user?.language ?? 'EN');
  const sounds = getSoundPractices(lang);
  const activeChildId = useChildStore((state) => state.activeChildId);
  const ladders = useSoundLadders(activeChildId, lang);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <ScreenHeader backLabel={t('pronunciation.typeSounds')} />
      <Text style={styles.title}>{t('pronunciation.chooseSound')}</Text>
      <Text style={styles.hint}>{t('pronunciation.chooseSoundHint')}</Text>

      {sounds.map((sound, index) => {
        const examples = [
          sound.items.find((item) => item.step === 'syllables')?.word,
          sound.items.find((item) => item.step === 'start')?.word,
          sound.items.find((item) => item.step === 'end')?.word,
        ]
          .filter((word): word is string => Boolean(word))
          .map(displayWord);
        const ladder = ladders.data?.find((entry) => entry.sound === sound.id);
        const stepText = !ladders.isSuccess
          ? null
          : (ladder?.step ?? 0) >= sound.steps.length
            ? t('pronunciation.ladderMastered')
            : t('pronunciation.ladderStep', { step: (ladder?.step ?? 0) + 1, steps: sound.steps.length });
        return (
          <CategoryTile
            key={sound.id}
            title={sound.label}
            caption={stepText ? `${examples.join(' · ')}\n${stepText}` : examples.join(' · ')}
            icon="volume"
            color={KID_COLOR_NAMES[index % KID_COLOR_NAMES.length]}
            style={styles.tile}
            onPress={() => router.push(`/pronunciation/session?type=sounds&sound=${encodeURIComponent(sound.id)}`)}
          />
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.screenX,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xxl + 56,
    gap: 12,
  },
  title: {
    ...type.h1,
    color: colors.ink,
  },
  hint: {
    ...type.body,
    color: colors.inkMuted,
  },
  tile: {
    minHeight: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 16,
  },
});
