import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import * as usersApi from '@/api/users';
import { AvatarCircle } from '@/components/AvatarCircle';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { Icon } from '@/components/Icon';
import { SegmentedControl } from '@/components/SegmentedControl';
import { SettingsToggle } from '@/components/SettingsToggle';
import { SoundProgressCard } from '@/components/SoundProgressCard';
import { SpecialistHintCard } from '@/components/SpecialistHintCard';
import { TextField } from '@/components/TextField';
import { WeeklyBarChart } from '@/components/WeeklyBarChart';
import { useChildren } from '@/hooks/useChildren';
import { useLogout } from '@/hooks/useLogout';
import { useProgressSessions, useProgressSummary } from '@/hooks/useProgress';
import { LANG_LABELS } from '@/constants/languages';
import { hasSoundScoring } from '@/content/sound-practice';
import { SUPPORTED_LANGS } from '@/i18n';
import { useAuthStore } from '@/store/auth-store';
import { useChildStore } from '@/store/child-store';
import { colors, radii, spacing, type } from '@/theme';
import { bucketSessionsByWeekday, formatPracticeTime } from '@/utils/weekly-activity';

export default function ProfileScreen() {
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const updateUser = useAuthStore((state) => state.updateUser);
  const activeChildId = useChildStore((state) => state.activeChildId);
  const setActiveChildId = useChildStore((state) => state.setActiveChildId);
  const logout = useLogout();

  const childrenQuery = useChildren();
  const summaryQuery = useProgressSummary(activeChildId);
  const sessionsQuery = useProgressSessions(activeChildId);

  const [name, setName] = useState(user?.name ?? '');
  const [notificationsOn, setNotificationsOn] = useState(true);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  const updateMe = useMutation({
    mutationFn: usersApi.updateMe,
    onSuccess: (updated) => updateUser(updated),
  });

  const children = childrenQuery.data ?? [];
  const activeChild = children.find((child) => child.id === activeChildId);
  const buckets = useMemo(
    () => bucketSessionsByWeekday(sessionsQuery.data ?? []),
    [sessionsQuery.data],
  );

  const summary = summaryQuery.data;
  const practiceLang = user?.language ?? 'EN';
  // Per-sound data exists only where sounds are scored one by one (English, Russian, Kazakh).
  const showSounds = (summary?.soundProgress?.length ?? 0) > 0 || hasSoundScoring(practiceLang);
  const nameChanged = name.trim().length > 0 && name.trim() !== user?.name;

  const stats = [
    { value: String(summary?.exercisesCompleted ?? 0), label: t('profile.exercisesDone') },
    { value: formatPracticeTime(summary?.totalPracticeSeconds ?? 0), label: t('profile.practiceTime') },
    { value: String(summary?.pronunciationAttempts ?? 0), label: t('profile.pronunciationAttempts') },
    {
      value:
        summary?.averagePronunciationAccuracy != null
          ? `${Math.round(summary.averagePronunciationAccuracy)}%`
          : '—',
      label: t('profile.avgAccuracy'),
    },
  ];

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>{t('profile.title')}</Text>

      {/* Parent */}
      <Card style={styles.parentCard}>
        <View style={styles.parentRow}>
          <AvatarCircle
            id={user?.id ?? 'parent'}
            name={user?.name ?? '?'}
            photoUrl={user?.avatarUrl}
            size={56}
          />
          <View style={styles.parentText}>
            <Text style={styles.parentName}>{user?.name}</Text>
            <Text style={styles.parentEmail}>{user?.email}</Text>
          </View>
        </View>
        <TextField
          label={t('profile.editName')}
          icon="user"
          value={name}
          onChangeText={setName}
          placeholder={t('profile.editName')}
          autoCapitalize="words"
        />
        {nameChanged ? (
          <Button
            label={t('profile.saveName')}
            onPress={() => updateMe.mutate({ name: name.trim() })}
            loading={updateMe.isPending}
          />
        ) : null}
      </Card>

      {/* Progress */}
      {activeChild ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            {t('profile.progressTitle', { name: activeChild.name })}
          </Text>

          {summaryQuery.isPending ? (
            <ActivityIndicator color={colors.primary} style={styles.loader} />
          ) : (
            <>
              <View style={styles.statGrid}>
                {stats.map((stat) => (
                  <Card key={stat.label} style={styles.statCard}>
                    <Text style={styles.statValue}>{stat.value}</Text>
                    <Text style={styles.statLabel}>{stat.label}</Text>
                  </Card>
                ))}
              </View>

              <Card style={styles.chartCard}>
                <Text style={styles.cardTitle}>{t('profile.thisWeek')}</Text>
                <WeeklyBarChart buckets={buckets} />
              </Card>

              {showSounds ? (
                <SoundProgressCard progress={summary?.soundProgress} lang={practiceLang} />
              ) : null}

              <SpecialistHintCard lang={practiceLang} />

              <Pressable
                onPress={() => router.push('/report')}
                accessibilityRole="button"
                accessibilityLabel={t('report.open')}
                style={({ pressed }) => [styles.reportCard, pressed && styles.pressed]}
              >
                <Icon name="mail" size={22} color={colors.primary} />
                <View style={styles.childText}>
                  <Text style={styles.childName}>{t('report.open')}</Text>
                  <Text style={styles.childMeta}>{t('report.openHint')}</Text>
                </View>
                <Icon name="chevron-right" size={20} color={colors.inkFaint} />
              </Pressable>
            </>
          )}
        </View>
      ) : null}

      {/* Children */}
      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>{t('profile.myChildren')}</Text>
          <Pressable
            onPress={() => router.push('/children/new')}
            hitSlop={8}
            accessibilityRole="button"
            style={styles.sectionAction}
          >
            <Icon name="plus" size={18} color={colors.primary} />
            <Text style={styles.sectionActionText}>{t('profile.addChildShort')}</Text>
          </Pressable>
        </View>

        {children.map((child) => {
          const active = child.id === activeChildId;
          return (
            <Pressable
              key={child.id}
              onPress={() => setActiveChildId(child.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={({ pressed }) => [styles.childCard, active && styles.childCardActive, pressed && styles.pressed]}
            >
              <AvatarCircle id={child.id} name={child.name} photoUrl={child.avatarUrl} size={48} />
              <View style={styles.childText}>
                <Text style={styles.childName}>{child.name}</Text>
                <Text style={styles.childMeta}>{t('onboarding.ageLabel', { age: child.age })}</Text>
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

      {/* Language */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('profile.interfaceLanguage')}</Text>
        <View style={styles.langRow}>
          {SUPPORTED_LANGS.map((lang) => (
            <Chip
              key={lang}
              label={LANG_LABELS[lang].native}
              selected={user?.language === lang}
              onPress={() => updateMe.mutate({ language: lang })}
            />
          ))}
        </View>
      </View>

      {/* Settings */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('profile.settings')}</Text>
        <Card style={styles.settingsCard}>
          <View style={styles.settingsRow}>
            <Icon name="bell" size={22} color={colors.inkMuted} />
            <Text style={styles.settingsLabel}>{t('profile.notifications')}</Text>
            <SettingsToggle
              value={notificationsOn}
              onChange={setNotificationsOn}
              accessibilityLabel={t('profile.notifications')}
            />
          </View>
          <View style={styles.settingsDivider} />
          <View style={styles.settingsRow}>
            <Icon name="sparkle" size={22} color={colors.inkMuted} />
            <Text style={styles.settingsLabel}>{t('profile.theme')}</Text>
            <View style={styles.themeControl}>
              <SegmentedControl
                value={theme}
                onChange={setTheme}
                options={[
                  { label: t('profile.light'), value: 'light' },
                  { label: t('profile.dark'), value: 'dark' },
                ]}
              />
            </View>
          </View>
        </Card>
      </View>

      <Button
        label={t('profile.logOut')}
        variant="destructive"
        icon={<Icon name="logout" size={20} color={colors.error} />}
        onPress={() => void logout()}
        style={styles.logoutButton}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  reportCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderRadius: radii.lg,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.screenX,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xxl + 56,
    gap: spacing.xl,
  },
  title: {
    ...type.h1,
    color: colors.ink,
  },
  pressed: {
    opacity: 0.85,
  },
  parentCard: {
    gap: 16,
  },
  parentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  parentText: {
    flex: 1,
  },
  parentName: {
    ...type.h2,
    color: colors.ink,
  },
  parentEmail: {
    ...type.caption,
    color: colors.inkMuted,
  },
  section: {
    gap: 12,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    ...type.h2,
    color: colors.ink,
  },
  sectionAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  sectionActionText: {
    ...type.bodyStrong,
    color: colors.primary,
  },
  loader: {
    marginTop: spacing.md,
  },
  statGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  statCard: {
    flexBasis: '47%',
    flexGrow: 1,
    gap: 2,
  },
  statValue: {
    ...type.h2,
    color: colors.ink,
  },
  statLabel: {
    ...type.caption,
    color: colors.inkMuted,
  },
  chartCard: {
    gap: 12,
  },
  cardTitle: {
    ...type.h3,
    color: colors.ink,
  },
  childCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.tile,
    borderWidth: 1.5,
    borderColor: colors.surface,
    padding: 14,
    gap: 14,
    boxShadow: '0px 4px 16px rgba(23, 36, 59, 0.08)',
  },
  childCardActive: {
    borderColor: colors.primary,
  },
  childText: {
    flex: 1,
  },
  childName: {
    ...type.h3,
    color: colors.ink,
  },
  childMeta: {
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
    backgroundColor: colors.bg,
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
  langRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  settingsCard: {
    padding: 0,
  },
  settingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 12,
  },
  settingsDivider: {
    height: 1,
    backgroundColor: colors.line,
    marginHorizontal: 16,
  },
  settingsLabel: {
    ...type.bodyStrong,
    color: colors.ink,
    flex: 1,
  },
  themeControl: {
    width: 170,
  },
  logoutButton: {
    marginTop: spacing.xs,
  },
});
