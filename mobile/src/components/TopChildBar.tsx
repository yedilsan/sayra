import { BlurView } from 'expo-blur';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AvatarCircle } from '@/components/AvatarCircle';
import { Icon } from '@/components/Icon';
import { colors, radii, shadows, type } from '@/theme';
import type { Child } from '@/types';

/** Height of the bar below the status-bar inset. */
export const TOP_CHILD_BAR_HEIGHT = 64;

interface TopChildBarProps {
  activeChild: Child | undefined;
  onPress: () => void;
}

/** Floating "who is practising" pill above every tab; tapping it opens the child switcher. */
export function TopChildBar({ activeChild, onPress }: TopChildBarProps) {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();

  return (
    <View style={[styles.wrapper, { height: insets.top + TOP_CHILD_BAR_HEIGHT, paddingTop: insets.top }]}>
      {Platform.OS === 'ios' ? (
        <BlurView tint="light" intensity={60} style={StyleSheet.absoluteFill} />
      ) : null}
      {activeChild ? (
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={t('childSwitch.title')}
          style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
        >
          <AvatarCircle
            id={activeChild.id}
            name={activeChild.name}
            photoUrl={activeChild.avatarUrl}
            size={32}
          />
          <Text style={styles.name} numberOfLines={1}>
            {activeChild.name}
          </Text>
          <Icon name="chevron-down" size={18} color={colors.inkMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    justifyContent: 'center',
    paddingHorizontal: 20,
    backgroundColor: Platform.select({ ios: 'rgba(244,247,250,0.7)', default: colors.bg }),
  },
  pill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: '70%',
    paddingLeft: 6,
    paddingRight: 14,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    ...shadows.card,
  },
  pressed: {
    opacity: 0.85,
  },
  name: {
    ...type.bodyStrong,
    color: colors.ink,
    flexShrink: 1,
  },
});
