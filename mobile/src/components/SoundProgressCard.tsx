import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/Card';
import { ProgressBar } from '@/components/ProgressBar';
import { displayWord, getSoundPractice, getSoundPractices } from '@/content/sound-practice';
import { KID_COLOR_NAMES, colors, type } from '@/theme';
import type { Lang, SoundProgress } from '@/types';
import { cyrillicLabel } from '@/utils/sound-breakdown';
import { mistakePattern, type MistakePattern } from '@/utils/sound-mistake';
import { soundProgressRows, type SoundProgressRow } from '@/utils/sound-progress';

interface SoundProgressCardProps {
  progress: SoundProgress[] | undefined;
  /** Practice language, for the example word next to each sound. */
  lang: Lang;
}

const LEVEL_COLORS: Record<SoundProgressRow['level'], string> = {
  good: colors.success,
  ok: colors.kid.sun.main,
  practise: colors.kid.coral.main,
  none: colors.line,
};

/** Profile block: how often each sound (r, sh, l…) came out right in the last 7 days. */
export function SoundProgressCard({ progress, lang }: SoundProgressCardProps) {
  const { t } = useTranslation();
  const rows = soundProgressRows(progress);

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>{t('profile.soundsTitle')}</Text>
        <Text style={styles.hint}>{t('profile.soundsHint')}</Text>
      </View>

      {rows.length === 0 ? (
        <Text style={styles.empty}>
          {t('profile.soundsEmpty', {
            sounds: getSoundPractices(lang)
              .map((sound) => sound.label)
              .join(', '),
          })}
        </Text>
      ) : (
        rows.map((row) => {
          const entry = progress?.find(
            (item) => item.sound === row.sound && item.language === lang,
          );
          return (
            <View key={row.sound} style={styles.rowWrap}>
              <SoundRow row={row} lang={lang} />
              {entry ? <MistakeNote pattern={mistakePattern(entry)} lang={lang} /> : null}
            </View>
          );
        })
      )}
    </Card>
  );
}

function SoundRow({ row, lang }: { row: SoundProgressRow; lang: Lang }) {
  const { t } = useTranslation();
  const practice = getSoundPractice(lang, row.sound);
  const startWord = practice?.items.find((item) => item.step === 'start')?.word;
  const example = startWord ? displayWord(startWord) : undefined;
  // Same colour as the sound's tile on the "Sounds" screen.
  const practiceIndex = getSoundPractices(lang).findIndex((sound) => sound.id === row.sound);
  const tint = colors.kid[KID_COLOR_NAMES[Math.max(0, practiceIndex) % KID_COLOR_NAMES.length]];

  const detail =
    row.percent === null
      ? t('profile.soundNoneThisWeek', { percent: row.lastPercent ?? 0 })
      : t('profile.soundCorrect', { correct: row.correct, attempts: row.attempts });

  let change: string | null = null;
  if (row.trend === 'up') change = t('profile.soundUp', { change: row.change });
  else if (row.trend === 'down') change = t('profile.soundDown', { change: Math.abs(row.change ?? 0) });
  else if (row.trend === 'same') change = t('profile.soundSame');
  else if (row.percent !== null && row.lastPercent !== null)
    change = t('profile.soundLastWeek', { percent: row.lastPercent });

  const changeColor =
    row.trend === 'up' ? colors.success : row.trend === 'down' ? colors.error : colors.inkMuted;

  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={[row.sound, example, row.percent !== null ? `${row.percent}%` : null, detail, change]
        .filter(Boolean)
        .join(', ')}
    >
      <View style={[styles.badge, { backgroundColor: tint.soft }]}>
        <Text style={styles.badgeText}>{practice?.label ?? row.sound}</Text>
      </View>

      <View style={styles.body}>
        <View style={styles.topLine}>
          <Text style={styles.example} numberOfLines={1}>
            {example ? t('profile.soundExample', { word: example }) : row.sound}
          </Text>
          <Text style={styles.percent}>{row.percent !== null ? `${row.percent}%` : '—'}</Text>
        </View>
        <ProgressBar value={(row.percent ?? 0) / 100} height={8} fillColor={LEVEL_COLORS[row.level]} />
        <View style={styles.bottomLine}>
          <Text style={styles.detail}>{detail}</Text>
          {change ? <Text style={[styles.change, { color: changeColor }]}>{change}</Text> : null}
        </View>
      </View>
    </View>
  );
}

/**
 * The swap that keeps coming up with this sound ("In 7 of 10 tries «с» sounded like «ш»"),
 * a tip that fits it, and a way into today's lesson with a warm-up for the sound.
 */
function MistakeNote({ pattern, lang }: { pattern: MistakePattern | null; lang: Lang }) {
  const { t } = useTranslation();
  if (!pattern) {
    return null;
  }
  const sound = getSoundPractice(lang, pattern.sound)?.label ?? pattern.sound;
  const summary =
    pattern.heard === null
      ? t('profile.mistakeDropped', { count: pattern.count, total: pattern.total, sound })
      : t('profile.mistakeHeard', {
          count: pattern.count,
          total: pattern.total,
          sound,
          heard: cyrillicLabel(pattern.heard, lang),
        });
  const tip = t(`profile.mistakeTips.${pattern.tip}`);

  return (
    <View style={styles.mistake}>
      <Text style={styles.mistakeText}>{summary}</Text>
      <Text style={styles.mistakeTip}>{tip}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={() =>
          router.push(`/pronunciation/daily?sound=${encodeURIComponent(pattern.sound)}`)
        }
        style={({ pressed }) => [styles.mistakeButton, pressed && styles.mistakeButtonPressed]}
      >
        <Text style={styles.mistakeButtonText}>{t('profile.mistakeWarmup')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 16,
  },
  header: {
    gap: 2,
  },
  title: {
    ...type.h3,
    color: colors.ink,
  },
  hint: {
    ...type.caption,
    color: colors.inkMuted,
  },
  empty: {
    ...type.body,
    color: colors.inkMuted,
  },
  rowWrap: {
    gap: 8,
  },
  mistake: {
    marginLeft: 56,
    padding: 12,
    gap: 6,
    borderRadius: 14,
    backgroundColor: colors.kid.sun.soft,
  },
  mistakeText: {
    ...type.bodyStrong,
    color: colors.ink,
  },
  mistakeTip: {
    ...type.caption,
    color: colors.ink,
  },
  mistakeButton: {
    alignSelf: 'flex-start',
    marginTop: 2,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: colors.white,
  },
  mistakeButtonPressed: {
    opacity: 0.7,
  },
  mistakeButtonText: {
    ...type.caption,
    color: colors.primary,
    fontWeight: '600',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  badge: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    ...type.kidLabel,
    color: colors.ink,
  },
  body: {
    flex: 1,
    gap: 6,
  },
  topLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 8,
  },
  example: {
    ...type.bodyStrong,
    color: colors.ink,
    flexShrink: 1,
  },
  percent: {
    ...type.h3,
    color: colors.ink,
  },
  bottomLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: 8,
  },
  detail: {
    ...type.caption,
    color: colors.inkMuted,
  },
  change: {
    ...type.caption,
  },
});
