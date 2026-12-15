import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radii, shadows } from '@/theme';

interface SpeechBubbleProps {
  children: ReactNode;
  /** Which corner points at the mascot. */
  tail?: 'topLeft' | 'topRight';
  tone?: 'sun' | 'white';
  style?: StyleProp<ViewStyle>;
}

/** Rounded bubble next to the mascot on kid screens. */
export function SpeechBubble({ children, tail = 'topLeft', tone = 'white', style }: SpeechBubbleProps) {
  return (
    <View
      style={[
        styles.bubble,
        tone === 'sun' ? styles.sun : styles.white,
        tail === 'topLeft' ? styles.tailLeft : styles.tailRight,
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: radii.tile,
  },
  white: {
    backgroundColor: colors.surface,
    ...shadows.card,
  },
  sun: {
    backgroundColor: colors.kid.sun.soft,
    borderRadius: radii.md,
  },
  tailLeft: {
    borderTopLeftRadius: 6,
  },
  tailRight: {
    borderTopRightRadius: 4,
  },
});
