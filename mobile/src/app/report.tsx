import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, Share, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ScreenHeader } from '@/components/ScreenHeader';
import { getSoundPractices } from '@/content/sound-practice';
import { useChildren } from '@/hooks/useChildren';
import {
  useDailyLessons,
  useProgressSummary,
  useSoundChecks,
  useSoundLadders,
} from '@/hooks/useProgress';
import { useAuthStore } from '@/store/auth-store';
import { useChildStore } from '@/store/child-store';
import { colors, radii, spacing, type } from '@/theme';
import type { Lang } from '@/types';
import {
  buildParentReport,
  parentReportText,
  reportSoundLines,
  type ReportTextOptions,
} from '@/utils/parent-report';
import { cyrillicLabel } from '@/utils/sound-breakdown';
import { mistakePattern } from '@/utils/sound-mistake';

const DATE_LOCALE: Record<Lang, string> = { EN: 'en', RU: 'ru', KZ: 'kk', JA: 'ja' };

/**
 * The weekly report for the active child: per sound, the ladder step, how often it came out
 * right, the usual swap and the last check. The parent can read it here or send it as text
 * (WhatsApp, Telegram, mail) to a speech therapist.
 */
export default function ParentReportScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const lang = useAuthStore((state) => state.user?.language ?? 'EN');
  const activeChildId = useChildStore((state) => state.activeChildId);
  const children = useChildren();
  const child = children.data?.find((entry) => entry.id === activeChildId);

  const summary = useProgressSummary(activeChildId);
  const ladders = useSoundLadders(activeChildId, lang);
  const checks = useSoundChecks(activeChildId, lang);
  const lessons = useDailyLessons(activeChildId, lang);

  const report = useMemo(
    () =>
      buildParentReport({
        practices: getSoundPractices(lang),
        progress: (summary.data?.soundProgress ?? []).filter((entry) => entry.language === lang),
        ladders: ladders.data ?? [],
        checks: checks.data ?? [],
        lessons: lessons.data ?? [],
        now: new Date(),
        mistakeOf: mistakePattern,
      }),
    [lang, summary.data, ladders.data, checks.data, lessons.data],
  );

  const options: ReportTextOptions = {
    childName: child?.name ?? '',
    childAge: child?.age,
    t: (key, values) => t(key, values),
    formatDate: (date) =>
      date.toLocaleDateString(DATE_LOCALE[lang], { day: 'numeric', month: 'short' }),
    heardLabel: (ipa) => cyrillicLabel(ipa, lang),
  };

  const loading = !!activeChildId && (summary.isPending || ladders.isPending);

  function share() {
    void Share.share({ message: parentReportText(report, options) });
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing.xl },
      ]}
    >
      <ScreenHeader
        backLabel={t('report.close')}
        title={t('report.title')}
        subtitle={t('report.subtitle')}
      />

      {loading ? (
        <ActivityIndicator color={colors.primary} />
      ) : (
        <>
          <Card style={styles.card}>
            {child ? (
              <Text style={styles.cardTitle}>
                {child.age !== undefined
                  ? t('report.textTitleAge', { name: child.name, age: child.age })
                  : t('report.textTitle', { name: child.name })}
              </Text>
            ) : null}
            <Text style={styles.caption}>
              {t('report.period', {
                from: options.formatDate(report.from),
                to: options.formatDate(report.to),
              })}
            </Text>
            <Text style={styles.body}>
              {report.lessons > 0
                ? t('report.lessons', {
                    count: report.lessons,
                    correct: report.lessonCorrect,
                    total: report.lessonTotal,
                  })
                : t('report.lessonsNone')}
            </Text>
            {report.lastCheckAt ? (
              <Text style={styles.body}>
                {t('report.lastCheck', { date: options.formatDate(new Date(report.lastCheckAt)) })}
              </Text>
            ) : null}
          </Card>

          {report.sounds.length === 0 ? (
            <Text style={styles.body}>{t('report.empty')}</Text>
          ) : (
            report.sounds.map((sound) => (
              <Card key={sound.sound} style={styles.card}>
                <Text style={styles.cardTitle}>{t('report.soundTitle', { sound: sound.label })}</Text>
                {reportSoundLines(sound, options).map((line) => (
                  <Text key={line} style={styles.body}>
                    {`• ${line}`}
                  </Text>
                ))}
              </Card>
            ))
          )}

          <Text style={styles.disclaimer}>{t('report.disclaimer')}</Text>
          <Button label={t('report.share')} onPress={share} />
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  card: {
    gap: 6,
    borderRadius: radii.lg,
  },
  cardTitle: {
    ...type.h3,
    color: colors.ink,
  },
  caption: {
    ...type.caption,
    color: colors.inkMuted,
  },
  body: {
    ...type.body,
    color: colors.ink,
  },
  disclaimer: {
    ...type.caption,
    color: colors.inkMuted,
  },
});
