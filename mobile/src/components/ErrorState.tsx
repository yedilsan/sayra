import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { colors, type } from '@/theme';

interface ErrorStateProps {
  onRetry: () => void;
  message?: string;
}

export function ErrorState({ onRetry, message }: ErrorStateProps) {
  const { t } = useTranslation();
  return (
    <View style={styles.box}>
      <Text style={styles.text}>{message ?? t('common.somethingWentWrong')}</Text>
      <Button variant="secondary" label={t('common.retry')} onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: 16,
    marginTop: 24,
  },
  text: {
    ...type.bodyStrong,
    color: colors.ink,
    textAlign: 'center',
  },
});
