import { StyleSheet, View } from 'react-native';

import { colors } from '@/theme';

interface ProgressSegmentsProps {
  total: number;
  /** How many segments are filled. */
  done: number;
  height?: number;
  fillColor?: string;
}

/** Segmented step / question progress bar. */
export function ProgressSegments({
  total,
  done,
  height = 6,
  fillColor = colors.primary,
}: ProgressSegmentsProps) {
  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: total, now: done }}
    >
      {Array.from({ length: total }, (_, index) => (
        <View
          key={index}
          style={[
            styles.segment,
            { height, borderRadius: height / 2 },
            { backgroundColor: index < done ? fillColor : colors.line },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 4,
  },
  segment: {
    flex: 1,
  },
});
