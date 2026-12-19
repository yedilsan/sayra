import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import {
  hasSoundNorms,
  normNote,
  type SoundCheckLevel,
  type SoundCheckResult,
} from '@/content/sound-check';
import { colors, radii, spacing, type } from '@/theme';
import type { Lang } from '@/types';

interface SoundCheckSummaryProps {
  lang: Lang;
  results: SoundCheckResult[];
  /** The child's age in years, for the notes on what is usual at this age. */
  childAge?: number;
  /** Opens "Sounds" practice for one sound. */
  onPractice: (sound: string) => void;
}

const LEVEL_COLORS: Record<SoundCheckLevel, string> = {
  clear: colors.success,
  unstable: colors.warning,
  notYet: colors.error,
};

/**
 * The sound map after a sound check: each sound with its level, how many words were right
 * and, where the language has an age table, whether that is still usual at the child's age.
 * Sounds that need work come first, and each gets a button to practise it.
 */
export function SoundCheckSummary({ lang, results, childAge, onPractice }: SoundCheckSummaryProps) {
  const { t } = useTranslation();
  const levelLabels: Record<SoundCheckLevel, string> = {
    clear: t('pronunciation.levelClear'),
    unstable: t('pronunciation.levelUnstable'),
    notYet: t('pronunciation.levelNotYet'),
  };
  const rank: Record<SoundCheckLevel, number> = { notYet: 0, unstable: 1, clear: 2 };
  const sorted = [...results].sort((a, b) => rank[a.level] - rank[b.level]);

  return (
    <Card style={styles.card}>
      <Text style={styles.title}>{t('pronunciation.checkResultTitle')}</Text>
      {sorted.map((result) => {
        const note = normNote(lang, result, childAge);
        return (
          <View
            key={result.sound}
            style={styles.row}
            accessible
            accessibilityLabel={t('pronunciation.checkRow', {
              sound: result.sound,
              level: levelLabels[result.level],
              correct: result.correct,
              total: result.total,
            })}
          >
            <View style={styles.rowTop}>
              <Text style={styles.sound}>{result.sound}</Text>
              <View style={[styles.dot, { backgroundColor: LEVEL_COLORS[result.level] }]} />
              <Text style={[styles.level, { color: LEVEL_COLORS[result.level] }]}>
                {levelLabels[result.level]}
              </Text>
              <Text style={styles.count}>
                {t('pronunciation.checkCount', { correct: result.correct, total: result.total })}
              </Text>
            </View>
            {note ? (
              <Text style={styles.note}>
                {note.kind === 'stillUsual'
                  ? t('pronunciation.normStillUsual', { norm: note.normAge })
                  : t('pronunciation.normUsuallyClear', { norm: note.normAge })}
              </Text>
            ) : null}
            {result.level !== 'clear' ? (
              <Button
                variant="secondary"
                label={t('pronunciation.practiceSound', { sound: result.sound })}
                onPress={() => onPractice(result.sound)}
                style={styles.practice}
              />
            ) : null}
          </View>
        );
      })}
      {hasSoundNorms(lang) ? null : (
        <Text style={styles.footnote}>{t('pronunciation.checkNoNorms')}</Text>
      )}
      <Text style={styles.footnote}>{t('pronunciation.checkNotDiagnosis')}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
    borderRadius: radii.lg,
  },
  title: {
    ...type.h2,
    color: colors.ink,
  },
  row: {
    gap: 6,
    paddingVertical: 6,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sound: {
    ...type.h2,
    minWidth: 32,
    color: colors.ink,
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  level: {
    ...type.bodyStrong,
    flex: 1,
  },
  count: {
    ...type.bodyStrong,
    color: colors.inkMuted,
  },
  note: {
    ...type.body,
    color: colors.inkMuted,
  },
  practice: {
    alignSelf: 'flex-start',
    paddingHorizontal: 16,
  },
  footnote: {
    ...type.caption,
    color: colors.inkMuted,
  },
});
