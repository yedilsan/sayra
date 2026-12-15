import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet } from 'react-native';

import { Icon } from '@/components/Icon';
import { colors, shadows } from '@/theme';

interface FloatingAiButtonProps {
  onPress: () => void;
  bottom: number;
}

export function FloatingAiButton({ onPress, bottom }: FloatingAiButtonProps) {
  const { t } = useTranslation();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('ai.open')}
      style={({ pressed }) => [styles.button, { bottom }, pressed && styles.pressed]}
    >
      <Icon name="sparkle" size={26} color={colors.white} />
    </Pressable>
  );
}

const SIZE = 56;

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    right: 20,
    zIndex: 30,
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.raised,
  },
  pressed: {
    backgroundColor: colors.primaryDark,
  },
});
