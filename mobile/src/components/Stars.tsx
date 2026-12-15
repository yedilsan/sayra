import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { colors } from '@/theme';

interface StarsProps {
  /** How many of `total` stars are earned. */
  earned: number;
  total?: number;
  size?: number;
}

export function Stars({ earned, total = 3, size = 26 }: StarsProps) {
  return (
    <View style={styles.row} accessibilityLabel={`${earned}/${total}`}>
      {Array.from({ length: total }, (_, index) =>
        index < earned ? (
          <Icon key={index} name="star-fill" size={size} color={colors.kid.sun.main} />
        ) : (
          <Icon key={index} name="star" size={size} color={colors.line} />
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 4,
  },
});
