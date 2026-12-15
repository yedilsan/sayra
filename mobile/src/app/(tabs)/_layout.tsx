import { BottomSheetModal } from '@gorhom/bottom-sheet';
import { Tabs, usePathname } from 'expo-router';
import { useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FloatingAiButton } from '@/components/FloatingAiButton';
import { Icon, type IconName } from '@/components/Icon';
import { AiAssistantSheet } from '@/components/sheets/AiAssistantSheet';
import { ChildSwitchSheet } from '@/components/sheets/ChildSwitchSheet';
import { TOP_CHILD_BAR_HEIGHT, TopChildBar } from '@/components/TopChildBar';
import { useChildren } from '@/hooks/useChildren';
import { useChildStore } from '@/store/child-store';
import { colors, fontFamily, radii } from '@/theme';

/** Icon pill + label; the device's bottom inset is added on top of this. */
const TAB_BAR_CONTENT_HEIGHT = 64;

function TabIcon({ name, focused }: { name: IconName; focused: boolean }) {
  return (
    <View style={[styles.iconPill, focused && styles.iconPillActive]}>
      <Icon name={name} size={22} color={focused ? colors.primary : colors.inkFaint} />
    </View>
  );
}

function TabLabel({ label, focused }: { label: string; focused: boolean }) {
  return (
    <Text style={[styles.label, focused && styles.labelActive]} numberOfLines={1}>
      {label}
    </Text>
  );
}

const TABS: { name: string; titleKey: string; icon: IconName }[] = [
  { name: 'aac/index', titleKey: 'tabs.aac', icon: 'grid' },
  { name: 'exercises', titleKey: 'tabs.exercises', icon: 'star' },
  { name: 'pronunciation', titleKey: 'tabs.pronunciation', icon: 'mic' },
  { name: 'therapists/index', titleKey: 'tabs.therapists', icon: 'stethoscope' },
  { name: 'profile/index', titleKey: 'tabs.profile', icon: 'user' },
];

export default function TabsLayout() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();

  const childSwitchRef = useRef<BottomSheetModal>(null);
  const aiSheetRef = useRef<BottomSheetModal>(null);

  const childrenQuery = useChildren();
  const activeChildId = useChildStore((state) => state.activeChildId);
  const activeChild = childrenQuery.data?.find((child) => child.id === activeChildId);

  const topBarHeight = insets.top + TOP_CHILD_BAR_HEIGHT;
  // Grow the bar by the home-indicator / gesture-nav inset so tabs are never underneath it.
  const bottomInset = Math.max(insets.bottom, 8);
  const tabBarHeight = TAB_BAR_CONTENT_HEIGHT + bottomInset;
  const showAiButton = !pathname.startsWith('/aac');

  const sceneStyle = useMemo(
    () => ({ paddingTop: topBarHeight, paddingBottom: tabBarHeight, backgroundColor: colors.bg }),
    [topBarHeight, tabBarHeight],
  );

  const tabBarStyle = useMemo(
    () => [styles.tabBar, { height: tabBarHeight, paddingBottom: bottomInset }],
    [tabBarHeight, bottomInset],
  );

  return (
    <View style={styles.flex}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarStyle,
          tabBarItemStyle: styles.tabItem,
          sceneStyle,
        }}
      >
        {TABS.map((tab) => (
          <Tabs.Screen
            key={tab.name}
            name={tab.name}
            options={{
              title: t(tab.titleKey),
              tabBarIcon: ({ focused }) => <TabIcon name={tab.icon} focused={focused} />,
              tabBarLabel: ({ focused }) => <TabLabel label={t(tab.titleKey)} focused={focused} />,
            }}
          />
        ))}
      </Tabs>

      <TopChildBar activeChild={activeChild} onPress={() => childSwitchRef.current?.present()} />

      {showAiButton ? (
        <FloatingAiButton bottom={tabBarHeight + 16} onPress={() => aiSheetRef.current?.present()} />
      ) : null}

      <ChildSwitchSheet ref={childSwitchRef} />
      <AiAssistantSheet ref={aiSheetRef} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  tabBar: {
    position: 'absolute',
    backgroundColor: colors.surface,
    borderTopColor: colors.line,
    borderTopWidth: 1,
    paddingTop: 8,
    elevation: 0,
  },
  tabItem: {
    gap: 4,
  },
  iconPill: {
    width: 56,
    height: 32,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconPillActive: {
    backgroundColor: colors.primarySoft,
  },
  label: {
    fontFamily: fontFamily.semiBold,
    fontSize: 11,
    color: colors.inkFaint,
  },
  labelActive: {
    fontFamily: fontFamily.extraBold,
    color: colors.primary,
  },
});
