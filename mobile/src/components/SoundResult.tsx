import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { colors, kidColors, radii, type } from '@/theme';
import type { PronunciationFeedback } from '@/types';
import {
  chunkTone,
  soundMistakes,
  type ChunkTone,
  type SoundBreakdown,
} from '@/utils/sound-breakdown';

const TONE_STYLE: Record<ChunkTone, { backgroundColor: string; borderColor: string; color: string }> = {
  clear: { backgroundColor: kidColors.mint.soft, borderColor: kidColors.mint.main, color: colors.success },
  // Sun yellow is a fill only: dark ink text on it (design system rule).
  practice: { backgroundColor: kidColors.sun.soft, borderColor: colors.warning, color: colors.ink },
  neutral: { backgroundColor: colors.surface, borderColor: colors.line, color: colors.inkMuted },
};

interface WordSoundsProps {
  word: string;
  breakdown: SoundBreakdown | null;
  /** Used when there is no per-sound result (speech-to-text languages). */
  isCorrect: boolean;
}

/**
 * The child's view of the result: the word split into its sounds, the checked sound in
 * green (clear) or orange (let's practise). No numbers.
 */
export function WordSounds({ word, breakdown, isCorrect }: WordSoundsProps) {
  const { t } = useTranslation();
  const tiles = breakdown
    ? breakdown.chunks.map((chunk) => ({
        text: chunk.text,
        tone: chunkTone(chunk, breakdown.sounds),
        space: chunk.soundIndices.length === 0 && chunk.text.trim() === '',
      }))
    : [{ text: word, tone: (isCorrect ? 'clear' : 'practice') as ChunkTone, space: false }];
  // Long words ("toothbrush") get smaller tiles so they stay on one line on a phone.
  const compact = tiles.length > 5;

  return (
    <View
      style={styles.tiles}
      accessible
      accessibilityLabel={t('pronunciation.wordSoundsLabel', { word })}
    >
      {tiles.map((tile, i) =>
        tile.space ? (
          <View key={i} style={styles.space} />
        ) : (
          <View
            key={i}
            style={[
              styles.tile,
              { backgroundColor: TONE_STYLE[tile.tone].backgroundColor, borderColor: TONE_STYLE[tile.tone].borderColor },
              tile.tone !== 'neutral' && styles.tileScored,
              compact && styles.tileCompact,
            ]}
          >
            <Text
              style={[styles.tileText, compact && styles.tileTextCompact, { color: TONE_STYLE[tile.tone].color }]}
            >
              {tile.text}
            </Text>
          </View>
        ),
      )}
    </View>
  );
}

interface ParentDetailsProps {
  feedback: PronunciationFeedback;
  breakdown: SoundBreakdown | null;
  /** What speech-to-text heard (speech-to-text languages). */
  transcript: string | null;
}

/** The parent's view: collapsed by default, opens to what was checked and what was heard. */
export function ParentDetails({ feedback, breakdown, transcript }: ParentDetailsProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const accuracy = typeof feedback.accuracy === 'number' ? Math.round(feedback.accuracy) : null;
  const q = (text: string) => t('pronunciation.quoted', { text });

  const lines: string[] = [];
  if (breakdown) {
    const mistakes = soundMistakes(breakdown);
    if (breakdown.targetSound) {
      lines.push(t('pronunciation.onlyTargetChecked', { sound: q(breakdown.targetSound) }));
    }
    for (const sound of mistakes) {
      lines.push(
        sound.status === 'deleted' || !sound.heardLabel
          ? t('pronunciation.soundMissing', { expected: q(sound.label) })
          : t('pronunciation.soundSwapped', { expected: q(sound.label), heard: q(sound.heardLabel) }),
      );
    }
    if (!breakdown.targetSound) {
      for (const extra of breakdown.extra) {
        lines.push(t('pronunciation.soundExtra', { heard: q(extra) }));
      }
    }
    if (mistakes.length === 0) {
      lines.push(
        breakdown.targetSound
          ? t('pronunciation.targetSoundClear', { sound: q(breakdown.targetSound) })
          : t('pronunciation.allSoundsClear'),
      );
    }
  }

  const heard = breakdown
    ? breakdown.heard.length > 0
      ? breakdown.heard.join(' · ')
      : null
    : transcript?.trim() || null;

  return (
    <View style={styles.parentBox}>
      <Pressable
        onPress={() => setOpen((value) => !value)}
        style={styles.parentHeader}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        hitSlop={8}
      >
        <Icon name="stethoscope" size={18} color={colors.primary} />
        <Text style={styles.parentLabel}>{t('pronunciation.forParent')}</Text>
        <Text style={styles.parentToggle}>
          {open ? t('pronunciation.hideDetails') : t('pronunciation.showDetails')}
        </Text>
        <View style={open ? styles.chevronOpen : undefined}>
          <Icon name="chevron-down" size={18} color={colors.inkMuted} />
        </View>
      </Pressable>

      {open ? (
        <View style={styles.parentBody}>
          {accuracy !== null ? (
            <Text style={styles.parentStrong}>{t('pronunciation.accuracy', { accuracy })}</Text>
          ) : null}
          {lines.map((line, i) => (
            <Text key={i} style={styles.parentText}>
              {line}
            </Text>
          ))}
          {heard ? <Text style={styles.parentMuted}>{t('pronunciation.heardAs', { heard })}</Text> : null}
          {/* The ZIPA sentence uses IPA symbols; the lines above say the same in letters. */}
          {!breakdown && feedback.feedback ? <Text style={styles.parentText}>{feedback.feedback}</Text> : null}
          {feedback.tips ? <Text style={styles.parentMuted}>{feedback.tips}</Text> : null}
          {breakdown ? (
            <View style={styles.legend}>
              <LegendDot tone="clear" label={t('pronunciation.legendClear')} />
              <LegendDot tone="practice" label={t('pronunciation.legendPractice')} />
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function LegendDot({ tone, label }: { tone: ChunkTone; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View
        style={[
          styles.legendDot,
          { backgroundColor: TONE_STYLE[tone].backgroundColor, borderColor: TONE_STYLE[tone].borderColor },
        ]}
      />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tiles: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
  },
  tile: {
    minWidth: 44,
    minHeight: 64,
    paddingHorizontal: 10,
    borderRadius: radii.sm,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileScored: {
    borderWidth: 3,
    borderBottomWidth: 5,
  },
  tileCompact: {
    minWidth: 32,
    minHeight: 52,
    paddingHorizontal: 6,
  },
  tileTextCompact: {
    fontSize: 24,
    lineHeight: 30,
  },
  tileText: {
    ...type.display,
    fontSize: 34,
    lineHeight: 42,
  },
  space: {
    width: 14,
  },
  parentBox: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: colors.line,
    padding: 16,
    gap: 10,
  },
  parentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  parentLabel: {
    ...type.caption,
    color: colors.primary,
    flex: 1,
  },
  parentToggle: {
    ...type.caption,
    color: colors.inkMuted,
  },
  chevronOpen: {
    transform: [{ rotate: '180deg' }],
  },
  parentBody: {
    gap: 6,
  },
  parentStrong: {
    ...type.bodyStrong,
    color: colors.ink,
  },
  parentText: {
    ...type.body,
    color: colors.ink,
  },
  parentMuted: {
    ...type.body,
    color: colors.inkMuted,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    marginTop: 4,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 14,
    height: 14,
    borderRadius: 4,
    borderWidth: 2,
  },
  legendText: {
    ...type.caption,
    color: colors.inkMuted,
  },
});
