import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { colors, type } from '@/theme';
import { getKidColor } from '@/utils/kid-color';

interface AvatarCircleProps {
  id: string;
  name: string;
  size: number;
  photoUrl?: string | null;
}

/** Photo, or the first letter on a soft kid colour derived from the id. */
export function AvatarCircle({ id, name, size, photoUrl }: AvatarCircleProps) {
  if (photoUrl) {
    return (
      <Image
        source={{ uri: photoUrl }}
        style={{ width: size, height: size, borderRadius: size / 2 }}
        contentFit="cover"
      />
    );
  }

  const initial = name.trim().charAt(0).toUpperCase() || '?';
  const tint = getKidColor(id);

  return (
    <View
      style={[
        styles.base,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: tint.soft },
      ]}
    >
      <Text style={[styles.initial, { fontSize: Math.round(size * 0.4) }]}>{initial}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: {
    ...type.h3,
    lineHeight: undefined,
    color: colors.ink,
  },
});
