import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { colors, radii, shadows, type } from '@/theme';

interface ListCardIcon {
  name: IconName;
  /** Solid colour of the icon circle; the icon is white on it. */
  color: string;
}

interface ListCardProps {
  title: string;
  subtitle?: string;
  icon?: ListCardIcon;
  /** Custom leading element (e.g. an avatar) instead of `icon`. */
  leading?: ReactNode;
  trailingText?: string;
  trailing?: ReactNode;
  showChevron?: boolean;
  onPress: () => void;
}

export function ListCard({
  title,
  subtitle,
  icon,
  leading,
  trailingText,
  trailing,
  showChevron = true,
  onPress,
}: ListCardProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      {leading}
      {icon ? (
        <View style={[styles.iconCircle, { backgroundColor: icon.color }]}>
          <Icon name={icon.name} size={24} color={colors.white} />
        </View>
      ) : null}

      <View style={styles.textStack}>
        <Text style={styles.title} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.subtitle} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      {trailingText ? <Text style={styles.trailingText}>{trailingText}</Text> : null}
      {trailing}
      {showChevron ? <Icon name="chevron-right" size={20} color={colors.inkFaint} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.tile,
    padding: 16,
    gap: 14,
    ...shadows.card,
  },
  pressed: {
    opacity: 0.9,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textStack: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...type.h3,
    color: colors.ink,
  },
  subtitle: {
    ...type.caption,
    color: colors.inkMuted,
  },
  trailingText: {
    ...type.caption,
    color: colors.inkFaint,
  },
});
