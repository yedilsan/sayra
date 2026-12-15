import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { colors, radii, shadows, type } from '@/theme';

export type ButtonVariant = 'primary' | 'secondary' | 'kid' | 'destructive';

interface ButtonProps {
  label: string;
  onPress: () => void;
  /**
   * `primary` — the main action on parent screens (turquoise).
   * `secondary` — a quieter action (white with a border).
   * `kid` — the big yellow "3D" button on child screens.
   * `destructive` — log out, delete.
   */
  variant?: ButtonVariant;
  icon?: ReactNode;
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
}

const LABEL_COLOR: Record<ButtonVariant, string> = {
  primary: colors.white,
  secondary: colors.primary,
  kid: colors.ink,
  destructive: colors.error,
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled = false,
  loading = false,
  style,
}: ButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        styles[variant],
        isDisabled && styles.disabled,
        pressed && !isDisabled && (variant === 'kid' ? styles.kidPressed : styles.pressed),
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={LABEL_COLOR[variant]} />
      ) : (
        <View style={styles.content}>
          {icon}
          <Text style={[styles.label, { color: LABEL_COLOR[variant] }]} numberOfLines={1}>
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    height: 56,
    paddingHorizontal: 24,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  primary: {
    backgroundColor: colors.primary,
    ...shadows.primaryButton,
  },
  secondary: {
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.line,
  },
  kid: {
    backgroundColor: colors.kid.sun.main,
    borderRadius: radii.pill,
    ...shadows.kidButton,
  },
  destructive: {
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.error,
  },
  disabled: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.85,
  },
  kidPressed: {
    transform: [{ translateY: 3 }],
    boxShadow: '0px 1px 0px #E09E0D',
  },
  label: {
    ...type.button,
  },
});
