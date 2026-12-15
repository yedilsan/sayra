import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { colors, kidColors, radii, type, type KidColorName } from '@/theme';

interface CategoryTileProps {
  title: string;
  caption?: string;
  icon: IconName;
  color: KidColorName;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}

/** Big soft-coloured tile with an icon circle — exercise areas on the kid screens. */
export function CategoryTile({ title, caption, icon, color, onPress, style }: CategoryTileProps) {
  const tint = kidColors[color];

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [
        styles.tile,
        { backgroundColor: tint.soft },
        pressed && styles.pressed,
        style,
      ]}
    >
      <View style={[styles.iconCircle, { backgroundColor: tint.main }]}>
        <Icon name={icon} size={28} color={colors.white} />
      </View>
      <View style={styles.text}>
        <Text style={styles.title} numberOfLines={2}>
          {title}
        </Text>
        {caption ? (
          <Text style={styles.caption} numberOfLines={2}>
            {caption}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    minHeight: 140,
    padding: 16,
    borderRadius: radii.lg,
    gap: 12,
    justifyContent: 'space-between',
  },
  pressed: {
    transform: [{ scale: 0.97 }],
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    gap: 2,
  },
  title: {
    ...type.h3,
    color: colors.ink,
  },
  caption: {
    ...type.caption,
    color: colors.inkMuted,
  },
});
