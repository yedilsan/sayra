import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { IconButton } from '@/components/IconButton';
import { colors, type } from '@/theme';

interface ScreenHeaderProps {
  /** Small caption next to the back button (usually the parent screen's name). */
  backLabel?: string;
  title?: string;
  subtitle?: string;
  /** Rendered under the back row, e.g. a progress bar. */
  accessory?: ReactNode;
}

export function ScreenHeader({ backLabel, title, subtitle, accessory }: ScreenHeaderProps) {
  const { t } = useTranslation();

  return (
    <View style={styles.wrapper}>
      <View style={styles.navRow}>
        <IconButton icon="arrow-left" onPress={() => router.back()} accessibilityLabel={t('common.back')} />
        {backLabel ? (
          <Text style={styles.backLabel} numberOfLines={1}>
            {backLabel}
          </Text>
        ) : null}
      </View>
      {accessory}
      {title ? <Text style={styles.title}>{title}</Text> : null}
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 12,
    marginBottom: 20,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backLabel: {
    ...type.bodyStrong,
    color: colors.inkMuted,
    flex: 1,
  },
  title: {
    ...type.h1,
    color: colors.ink,
  },
  subtitle: {
    ...type.body,
    color: colors.inkMuted,
    marginTop: -6,
  },
});
