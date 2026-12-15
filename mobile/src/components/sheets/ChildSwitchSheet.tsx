import {
  BottomSheetBackdrop,
  type BottomSheetBackdropProps,
  BottomSheetModal,
  BottomSheetView,
} from '@gorhom/bottom-sheet';
import { router } from 'expo-router';
import { forwardRef, useCallback, useImperativeHandle, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AvatarCircle } from '@/components/AvatarCircle';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { useChildren } from '@/hooks/useChildren';
import { useChildStore } from '@/store/child-store';
import { colors, radii, spacing, type } from '@/theme';

export const ChildSwitchSheet = forwardRef<BottomSheetModal>((_props, ref) => {
  const { t } = useTranslation();
  const localRef = useRef<BottomSheetModal>(null);
  useImperativeHandle(ref, () => localRef.current as BottomSheetModal, []);

  const childrenQuery = useChildren();
  const activeChildId = useChildStore((state) => state.activeChildId);
  const setActiveChildId = useChildStore((state) => state.setActiveChildId);

  const children = childrenQuery.data ?? [];

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} pressBehavior="close" />
    ),
    [],
  );

  function handleSelect(childId: string) {
    setActiveChildId(childId);
    localRef.current?.dismiss();
  }

  function handleAddAnother() {
    localRef.current?.dismiss();
    router.push('/children/new');
  }

  return (
    <BottomSheetModal
      ref={localRef}
      snapPoints={['50%']}
      enablePanDownToClose
      backdropComponent={renderBackdrop}
      backgroundStyle={styles.sheetBackground}
      handleIndicatorStyle={styles.handleIndicator}
    >
      <BottomSheetView style={styles.container}>
        <Text style={styles.title}>{t('childSwitch.title')}</Text>

        <View style={styles.list}>
          {children.map((child) => {
            const active = child.id === activeChildId;
            return (
              <Pressable
                key={child.id}
                onPress={() => handleSelect(child.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[styles.card, active && styles.cardActive]}
              >
                <AvatarCircle id={child.id} name={child.name} photoUrl={child.avatarUrl} size={44} />
                <View style={styles.cardText}>
                  <Text style={styles.cardName}>{child.name}</Text>
                  <Text style={styles.cardMeta}>{t('onboarding.ageLabel', { age: child.age })}</Text>
                </View>
                <View style={[styles.badge, active && styles.badgeActive]}>
                  {active ? <Icon name="check" size={14} color={colors.primaryDark} strokeWidth={3} /> : null}
                  <Text style={[styles.badgeLabel, active && styles.badgeLabelActive]}>
                    {active ? t('childSwitch.active') : t('childSwitch.switch')}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        <Button
          variant="secondary"
          label={t('onboarding.addAnotherChild')}
          icon={<Icon name="plus" size={20} color={colors.primary} />}
          onPress={handleAddAnother}
          style={styles.addButton}
        />
      </BottomSheetView>
    </BottomSheetModal>
  );
});

ChildSwitchSheet.displayName = 'ChildSwitchSheet';

const styles = StyleSheet.create({
  sheetBackground: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
  },
  handleIndicator: {
    backgroundColor: colors.line,
    width: 40,
    height: 5,
  },
  container: {
    flex: 1,
    paddingHorizontal: spacing.lg,
  },
  title: {
    ...type.h2,
    color: colors.ink,
    marginBottom: spacing.md,
  },
  list: {
    gap: 10,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bg,
    borderRadius: radii.tile,
    borderWidth: 1.5,
    borderColor: colors.bg,
    padding: 12,
    gap: 12,
  },
  cardActive: {
    backgroundColor: colors.surface,
    borderColor: colors.primary,
  },
  cardText: {
    flex: 1,
  },
  cardName: {
    ...type.h3,
    color: colors.ink,
  },
  cardMeta: {
    ...type.caption,
    color: colors.inkMuted,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: colors.surface,
  },
  badgeActive: {
    backgroundColor: colors.primarySoft,
  },
  badgeLabel: {
    ...type.caption,
    color: colors.inkMuted,
  },
  badgeLabelActive: {
    color: colors.primaryDark,
  },
  addButton: {
    marginTop: spacing.md,
  },
});
