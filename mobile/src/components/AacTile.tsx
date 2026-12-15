import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radii, shadows, type } from '@/theme';
import { getKidColor } from '@/utils/kid-color';

interface AacTileProps {
  label: string;
  imageUrl: string;
  /**
   * Seed for the tile's colour key (border + picture background). Tiles of one category
   * share a seed so a category reads as one colour, like a Fitzgerald key.
   */
  colorKey: string;
  onPress: () => void;
}

const TILE_WIDTH = 100;
const TILE_HEIGHT = 116;

/** Width of one tile, and the full height it occupies — used to fit rows on screen. */
export const AAC_TILE_SIZE = TILE_WIDTH;
export const AAC_TILE_ROW_HEIGHT = TILE_HEIGHT;

export function AacTile({ label, imageUrl, colorKey, onPress }: AacTileProps) {
  const tint = getKidColor(colorKey);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.tile,
        { borderColor: tint.main },
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.picture, { backgroundColor: tint.soft }]}>
        <Image source={{ uri: imageUrl }} style={styles.image} contentFit="contain" />
      </View>
      <Text style={styles.label} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    width: TILE_WIDTH,
    height: TILE_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingTop: 10,
    paddingBottom: 8,
    paddingHorizontal: 6,
    backgroundColor: colors.surface,
    borderRadius: radii.tile,
    borderWidth: 3,
    ...shadows.card,
  },
  pressed: {
    transform: [{ scale: 0.96 }],
  },
  picture: {
    width: 64,
    height: 64,
    borderRadius: radii.md,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    width: 56,
    height: 56,
  },
  label: {
    ...type.kidLabel,
    color: colors.ink,
    textAlign: 'center',
  },
});
