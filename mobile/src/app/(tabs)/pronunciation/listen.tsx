import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Mascot } from '@/components/Mascot';
import { ProgressSegments } from '@/components/ProgressSegments';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SpeechBubble } from '@/components/SpeechBubble';
import { Stars } from '@/components/Stars';
import {
  buildListenRound,
  listenStars,
  summarizeListen,
  type ListenTrial,
  type ListenWord,
} from '@/content/listening-game';
import { useAuthStore } from '@/store/auth-store';
import { colors, kidColors, radii, spacing, type } from '@/theme';

/** Say: the adult sees the word to say. Pick: the child taps a picture. Shown: right or not. */
type Phase = 'say' | 'pick' | 'shown';

/**
 * "Listen and pick": the adult covers their mouth and says one word of a pair that differs
 * by one sound; the child taps the picture they heard. The parent's voice is the sound, so it
 * works in every language with no recordings.
 */
export default function ListenGameScreen() {
  const { t } = useTranslation();
  const lang = useAuthStore((state) => state.user?.language ?? 'EN');
  const [trials, setTrials] = useState<ListenTrial[]>(() => buildListenRound(lang));
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>('say');
  const [picks, setPicks] = useState<(0 | 1 | null)[]>([]);
  const [finished, setFinished] = useState(false);

  const trial = trials[index];
  const isLast = index === trials.length - 1;

  function pick(choice: 0 | 1) {
    setPicks((prev) => {
      const next = [...prev];
      next[index] = choice;
      return next;
    });
    setPhase('shown');
  }

  function next() {
    if (isLast) {
      setFinished(true);
      return;
    }
    setIndex((prev) => prev + 1);
    setPhase('say');
  }

  function restart() {
    setTrials(buildListenRound(lang));
    setIndex(0);
    setPicks([]);
    setPhase('say');
    setFinished(false);
  }

  if (!trial) {
    return (
      <View style={styles.screen}>
        <ScreenHeader backLabel={t('listen.title')} />
        <Text style={styles.body}>{t('listen.empty')}</Text>
      </View>
    );
  }

  if (finished) {
    const results = summarizeListen(trials, picks);
    const correct = results.reduce((sum, entry) => sum + entry.correct, 0);
    const total = results.reduce((sum, entry) => sum + entry.total, 0);
    const hard = results.filter((entry) => entry.correct < entry.total);
    return (
      <ScrollView contentContainerStyle={styles.content}>
        <ScreenHeader backLabel={t('listen.title')} />
        <View style={styles.resultRow}>
          <Mascot mood="cheer" size={86} />
          <View style={styles.resultText}>
            <Text style={styles.headline}>{t('listen.doneTitle')}</Text>
            <Stars earned={listenStars(correct, total)} total={3} />
          </View>
        </View>
        <Card>
          <Text style={styles.body}>{t('listen.doneScore', { correct, total })}</Text>
          {results.map((entry) => (
            <Text key={entry.contrast} style={styles.contrastLine}>
              {t('listen.doneContrast', {
                contrast: entry.contrast,
                correct: entry.correct,
                total: entry.total,
              })}
            </Text>
          ))}
          <Text style={styles.note}>
            {hard.length > 0
              ? t('listen.doneHard', { contrasts: hard.map((entry) => entry.contrast).join(', ') })
              : t('listen.doneAllClear')}
          </Text>
        </Card>
        <View style={styles.buttons}>
          <Button
            variant="secondary"
            label={t('listen.again')}
            onPress={restart}
            style={styles.flexButton}
          />
          <Button
            variant="kid"
            label={t('listen.back')}
            onPress={() => router.back()}
            style={styles.flexButton}
          />
        </View>
      </ScrollView>
    );
  }

  const [left, right]: [ListenWord, ListenWord] = trial.swapped
    ? [trial.pair.words[1], trial.pair.words[0]]
    : trial.pair.words;
  const sideOf = (word: ListenWord): 0 | 1 => (word === trial.pair.words[0] ? 0 : 1);
  const answerWord = trial.pair.words[trial.answer];
  const picked = picks[index];
  const isRight = picked === trial.answer;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <ScreenHeader backLabel={t('listen.title')} subtitle={t('listen.contrast', { contrast: trial.pair.contrast })} />
      <ProgressSegments total={trials.length} done={index} />

      {phase === 'say' ? (
        <Card style={styles.adultCard}>
          <Text style={styles.adultLabel}>{t('listen.forAdult')}</Text>
          <Text style={styles.body}>{t('listen.sayHint')}</Text>
          <Text style={styles.sayWord}>«{answerWord.word}»</Text>
          <Button variant="kid" label={t('listen.said')} onPress={() => setPhase('pick')} />
        </Card>
      ) : (
        <View style={styles.childArea}>
          <View style={styles.askRow}>
            <Mascot mood={phase === 'shown' ? (isRight ? 'cheer' : 'happy') : 'talking'} size={64} />
            <SpeechBubble tone="sun" style={styles.flex}>
              <Text style={styles.bubbleText} accessibilityLiveRegion="polite">
                {phase === 'pick'
                  ? t('listen.ask')
                  : isRight
                    ? t('listen.right')
                    : t('listen.wrong', { word: answerWord.word })}
              </Text>
            </SpeechBubble>
          </View>
          <View style={styles.pictures}>
            {[left, right].map((word) => {
              const side = sideOf(word);
              const isAnswer = side === trial.answer;
              const showRight = phase === 'shown' && isAnswer;
              const showWrong = phase === 'shown' && picked === side && !isAnswer;
              return (
                <Pressable
                  key={word.word}
                  accessibilityRole="button"
                  accessibilityLabel={word.word}
                  disabled={phase !== 'pick'}
                  onPress={() => pick(side)}
                  style={({ pressed }) => [
                    styles.picture,
                    showRight && styles.pictureRight,
                    showWrong && styles.pictureWrong,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.emoji}>{word.emoji}</Text>
                  <Text style={styles.pictureWord}>{word.word}</Text>
                </Pressable>
              );
            })}
          </View>
          {phase === 'shown' ? (
            <Button
              variant="kid"
              label={isLast ? t('listen.finish') : t('listen.next')}
              onPress={next}
            />
          ) : null}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: spacing.screenX,
    gap: spacing.md,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.screenX,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xxl + 56,
    gap: spacing.md,
  },
  adultCard: {
    gap: 12,
  },
  adultLabel: {
    ...type.caption,
    color: colors.textMuted,
    textTransform: 'uppercase',
  },
  body: {
    ...type.body,
    color: colors.ink,
  },
  note: {
    ...type.body,
    color: colors.textMuted,
    marginTop: 8,
  },
  contrastLine: {
    ...type.bodyStrong,
    color: colors.ink,
  },
  sayWord: {
    ...type.display,
    color: colors.ink,
    textAlign: 'center',
  },
  childArea: {
    gap: spacing.md,
  },
  askRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  flex: {
    flex: 1,
  },
  bubbleText: {
    ...type.bodyStrong,
    color: colors.ink,
  },
  pictures: {
    flexDirection: 'row',
    gap: 12,
  },
  picture: {
    flex: 1,
    alignItems: 'center',
    gap: 8,
    paddingVertical: 24,
    borderRadius: radii.tile,
    borderWidth: 3,
    borderColor: 'transparent',
    backgroundColor: kidColors.sky.soft,
  },
  pictureRight: {
    borderColor: kidColors.mint.main,
    backgroundColor: kidColors.mint.soft,
  },
  pictureWrong: {
    borderColor: kidColors.coral.main,
    backgroundColor: kidColors.coral.soft,
  },
  pressed: {
    opacity: 0.8,
  },
  emoji: {
    fontSize: 64,
  },
  pictureWord: {
    ...type.kidLabel,
    color: colors.ink,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  resultText: {
    flex: 1,
    gap: 6,
  },
  headline: {
    ...type.h2,
    color: colors.ink,
  },
  buttons: {
    flexDirection: 'row',
    gap: 12,
  },
  flexButton: {
    flex: 1,
  },
});
