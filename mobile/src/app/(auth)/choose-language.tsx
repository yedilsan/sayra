import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { ListCard } from '@/components/ListCard';
import { Mascot } from '@/components/Mascot';
import { LANG_LABELS } from '@/constants/languages';
import { setAppLanguage, SUPPORTED_LANGS } from '@/i18n';
import { useLanguageStore } from '@/store/language-store';
import { colors, kidColors, KID_COLOR_NAMES, radii, spacing, type } from '@/theme';
import type { Lang } from '@/types';

export default function ChooseLanguageScreen() {
  const insets = useSafeAreaInsets();
  const setPreferredLang = useLanguageStore((state) => state.setPreferredLang);

  function handleChoose(lang: Lang) {
    setPreferredLang(lang);
    setAppLanguage(lang);
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl },
      ]}
    >
      <View style={styles.hero}>
        <Mascot mood="happy" size={104} />
        <Text style={styles.title}>Say Ra</Text>
        <View style={styles.subtitleRow}>
          <Icon name="globe" size={18} color={colors.inkMuted} />
          <Text style={styles.subtitle}>Choose your language · Выберите язык</Text>
        </View>
      </View>

      <View style={styles.list}>
        {SUPPORTED_LANGS.map((lang, index) => {
          const tint = kidColors[KID_COLOR_NAMES[index % KID_COLOR_NAMES.length]];
          return (
            <ListCard
              key={lang}
              title={LANG_LABELS[lang].native}
              subtitle={LANG_LABELS[lang].english}
              leading={
                <View style={[styles.badge, { backgroundColor: tint.soft }]}>
                  <Text style={styles.badgeText}>{lang}</Text>
                </View>
              }
              onPress={() => handleChoose(lang)}
            />
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.screenX,
    gap: spacing.xl,
  },
  hero: {
    alignItems: 'center',
    gap: 8,
  },
  title: {
    ...type.display,
    color: colors.primaryDark,
  },
  subtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  subtitle: {
    ...type.body,
    color: colors.inkMuted,
  },
  list: {
    gap: 12,
  },
  badge: {
    width: 48,
    height: 48,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    ...type.h3,
    color: colors.ink,
  },
});
