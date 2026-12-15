import { StyleSheet, Text, View } from 'react-native';

import { colors, type } from '@/theme';
import type { WeekdayBucket } from '@/utils/weekly-activity';

const MAX_BAR_HEIGHT = 96;
const MIN_BAR_HEIGHT = 8;

/** Practice sessions per day for the last week. Days with practice are solid turquoise. */
export function WeeklyBarChart({ buckets }: { buckets: WeekdayBucket[] }) {
  const max = Math.max(...buckets.map((bucket) => bucket.count), 1);

  return (
    <View style={styles.row}>
      {buckets.map((bucket) => {
        const height =
          bucket.count > 0
            ? Math.max(MIN_BAR_HEIGHT * 2, Math.round((bucket.count / max) * MAX_BAR_HEIGHT))
            : MIN_BAR_HEIGHT;
        const isToday = bucket.offset === buckets.length - 1;
        return (
          <View key={bucket.offset} style={styles.column}>
            <View
              style={[
                styles.bar,
                { height, backgroundColor: bucket.count > 0 ? colors.primary : colors.primarySoft },
              ]}
            />
            <Text style={[styles.label, isToday && styles.labelToday]}>{bucket.label}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: MAX_BAR_HEIGHT + 28,
  },
  column: {
    flex: 1,
    alignItems: 'center',
    gap: 8,
  },
  bar: {
    width: 28,
    borderRadius: 8,
  },
  label: {
    ...type.caption,
    color: colors.inkFaint,
  },
  labelToday: {
    color: colors.ink,
  },
});
