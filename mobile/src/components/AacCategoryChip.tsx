import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { Chip } from '@/components/Chip';
import { colors } from '@/theme';
import { getKidColor } from '@/utils/kid-color';

interface AacCategoryChipProps {
  id: string;
  label: string;
  imageUrl: string;
  active: boolean;
  onPress: () => void;
}

export function AacCategoryChip({ id, label, imageUrl, active, onPress }: AacCategoryChipProps) {
  const tint = getKidColor(id);

  return (
    <Chip
      label={label}
      selected={active}
      onPress={onPress}
      leading={
        <View style={[styles.icon, { backgroundColor: active ? colors.white : tint.soft }]}>
          <Image source={{ uri: imageUrl }} style={styles.image} contentFit="contain" />
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  icon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    width: 24,
    height: 24,
  },
});
