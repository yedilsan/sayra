import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { ChildFormBody } from '@/components/ChildFormBody';
import { IconButton } from '@/components/IconButton';
import { useAddChildForm } from '@/hooks/useAddChildForm';
import { colors, spacing, type } from '@/theme';

export default function AddChildModal() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const form = useAddChildForm(() => {
    if (router.canGoBack()) {
      router.back();
    }
  });

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing.xl },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.closeRow}>
        <IconButton icon="x" onPress={() => router.back()} accessibilityLabel={t('common.cancel')} />
      </View>

      <View style={styles.header}>
        <Text style={styles.title}>{t('onboarding.addChildTitle')}</Text>
        <Text style={styles.subtitle}>{t('onboarding.addChildSubtitle')}</Text>
      </View>

      <ChildFormBody
        name={form.name}
        onNameChange={form.setName}
        age={form.age}
        onAgeChange={form.setAge}
        error={form.error}
      />

      <Button
        label={t('common.continue')}
        onPress={form.submit}
        loading={form.isPending}
        style={styles.submit}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.screenX,
    gap: spacing.xl,
  },
  closeRow: {
    alignItems: 'flex-end',
  },
  header: {
    gap: 6,
  },
  title: {
    ...type.h1,
    color: colors.ink,
  },
  subtitle: {
    ...type.body,
    color: colors.inkMuted,
  },
  submit: {
    marginTop: 'auto',
  },
});
