import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { AvatarCircle } from '@/components/AvatarCircle';
import { Chip } from '@/components/Chip';
import { TextField } from '@/components/TextField';
import { colors, type } from '@/theme';

const AGE_OPTIONS = [2, 3, 4, 5, 6];

interface ChildFormBodyProps {
  name: string;
  onNameChange: (value: string) => void;
  age: number | null;
  onAgeChange: (value: number) => void;
  error: string | null;
}

export function ChildFormBody({ name, onNameChange, age, onAgeChange, error }: ChildFormBodyProps) {
  const { t } = useTranslation();

  return (
    <View style={styles.wrapper}>
      <View style={styles.avatarRow}>
        <AvatarCircle id={name || 'placeholder'} name={name || '?'} size={72} />
      </View>

      <TextField
        label={t('onboarding.nameLabel')}
        value={name}
        onChangeText={onNameChange}
        placeholder={t('onboarding.namePlaceholder')}
        autoCapitalize="words"
      />

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>{t('onboarding.age')}</Text>
        <View style={styles.chipRow}>
          {AGE_OPTIONS.map((option) => (
            <Chip
              key={option}
              label={t('onboarding.ageChip', { age: option })}
              selected={age === option}
              onPress={() => onAgeChange(option)}
            />
          ))}
        </View>
      </View>

      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 24,
  },
  avatarRow: {
    alignItems: 'center',
  },
  section: {
    gap: 10,
  },
  sectionLabel: {
    ...type.caption,
    color: colors.inkMuted,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  error: {
    ...type.caption,
    color: colors.error,
  },
});
