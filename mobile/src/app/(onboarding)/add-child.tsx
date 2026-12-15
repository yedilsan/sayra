import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { ChildFormBody } from '@/components/ChildFormBody';
import { Icon } from '@/components/Icon';
import { useAddChildForm } from '@/hooks/useAddChildForm';
import { colors, spacing, type } from '@/theme';

export default function AddChildScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const form = useAddChildForm();

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl },
      ]}
      keyboardShouldPersistTaps="handled"
    >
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

      <View style={styles.footer}>
        <View style={styles.privacyRow}>
          <Icon name="lock" size={16} color={colors.inkFaint} />
          <Text style={styles.privacyText}>{t('onboarding.privacyNote')}</Text>
        </View>
        <Button label={t('common.continue')} onPress={form.submit} loading={form.isPending} />
      </View>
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
  footer: {
    marginTop: 'auto',
    gap: 12,
  },
  privacyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  privacyText: {
    ...type.caption,
    color: colors.inkFaint,
    flexShrink: 1,
  },
});
