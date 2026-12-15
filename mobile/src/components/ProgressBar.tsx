import { StyleSheet, View } from 'react-native';

import { colors } from '@/theme';

interface ProgressBarProps {
  /** 0…1 */
  value: number;
  height?: number;
  fillColor?: string;
  trackColor?: string;
}

export function ProgressBar({
  value,
  height = 10,
  fillColor = colors.kid.mint.main,
  trackColor = colors.line,
}: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(1, value));
  return (
    <View
      style={[styles.track, { height, borderRadius: height / 2, backgroundColor: trackColor }]}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
    >
      <View
        style={{
          width: `${clamped * 100}%`,
          height,
          borderRadius: height / 2,
          backgroundColor: fillColor,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    overflow: 'hidden',
  },
});
