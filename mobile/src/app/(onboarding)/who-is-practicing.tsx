import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AvatarCircle } from '@/components/AvatarCircle';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { ListCard } from '@/components/ListCard';
import { Mascot } from '@/components/Mascot';
import { useChildren } from '@/hooks/useChildren';
import { useChildStore } from '@/store/child-store';
import { colors, spacing, type } from '@/theme';

export default function WhoIsPracticingScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const childrenQuery = useChildren();
  const setActiveChildId = useChildStore((state) => state.setActiveChildId);

  const children = childrenQuery.data ?? [];

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl },
      ]}
    >
      <View style={styles.hero}>
        <Mascot mood="happy" size={88} />
        <Text style={styles.title}>{t('onboarding.whoIsPracticingTitle')}</Text>
        <Text style={styles.subtitle}>{t('onboarding.whoIsPracticingSubtitle')}</Text>
      </View>

      <View style={styles.list}>
        {children.map((child) => (
          <ListCard
            key={child.id}
            title={child.name}
            subtitle={t('onboarding.ageLabel', { age: child.age })}
            leading={
              <AvatarCircle id={child.id} name={child.name} photoUrl={child.avatarUrl} size={56} />
            }
            onPress={() => setActiveChildId(child.id)}
          />
        ))}
      </View>

      <Button
        variant="secondary"
        label={t('onboarding.addAnotherChild')}
        icon={<Icon name="plus" size={20} color={colors.primary} />}
        onPress={() => router.push('/children/new')}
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
  hero: {
    alignItems: 'center',
    gap: 8,
  },
  title: {
    ...type.h1,
    color: colors.ink,
    textAlign: 'center',
  },
  subtitle: {
    ...type.body,
    color: colors.inkMuted,
    textAlign: 'center',
  },
  list: {
    gap: 12,
  },
});
