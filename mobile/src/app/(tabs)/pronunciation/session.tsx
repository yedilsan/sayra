import { useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  recordDailyLesson,
  recordSoundCheck,
  recordSoundLadderRun,
  type SoundLadderResult,
} from '@/api/progress';
import { analyzePronunciation } from '@/api/pronunciation';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Mascot } from '@/components/Mascot';
import { ProgressSegments } from '@/components/ProgressSegments';
import { RecordButton, type RecordPhase } from '@/components/RecordButton';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SoundCheckSummary } from '@/components/SoundCheckSummary';
import { ParentDetails, WordSounds } from '@/components/SoundResult';
import { SpeechBubble } from '@/components/SpeechBubble';
import { Stars } from '@/components/Stars';
import { DAILY_ROUNDS, dayStreak, lessonStars } from '@/content/daily-lesson';
import { type PronunciationItem, type PronunciationTypeId } from '@/content/pronunciation-word-bank';
import { buildSoundCheckItems, summarizeSoundCheck } from '@/content/sound-check';
import {
  displayWord,
  getSoundPractice,
  getSoundPractices,
  type SoundStep,
} from '@/content/sound-practice';
import { useActiveChild } from '@/hooks/useActiveChild';
import { useDailyLessons, useSoundLadders } from '@/hooks/useProgress';
import { usePronunciationItems } from '@/hooks/usePronunciationItems';
import { useAuthStore } from '@/store/auth-store';
import { useChildStore } from '@/store/child-store';
import { colors, kidColors, radii, spacing, type } from '@/theme';
import type { PronunciationFeedback } from '@/types';
import {
  accuracyToStars,
  itemScore,
  summarizeSession,
  type ItemResult,
} from '@/utils/session-summary';
import { coachLine, trySlip, type CoachLine } from '@/utils/ra-coach';
import { buildSoundBreakdown, cyrillicLabel } from '@/utils/sound-breakdown';
import { mistakeKind, mistakeTip, soundFamily } from '@/utils/sound-mistake';

export default function PronunciationSessionScreen() {
  const { t } = useTranslation();
  // `type=check` is the sound check: a few words for every sound, then a map of the sounds.
  // `daily=1` is the practice part of "Today's lesson": a few runs in a row, then the streak.
  const { type, sound, daily } = useLocalSearchParams<{
    type: PronunciationTypeId | 'check';
    sound?: string;
    daily?: string;
  }>();
  const lang = useAuthStore((state) => state.user?.language ?? 'EN');
  const activeChildId = useChildStore((state) => state.activeChildId);

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const isMounted = useRef(true);

  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<RecordPhase>('idle');
  const [feedback, setFeedback] = useState<PronunciationFeedback | null>(null);
  // What speech-to-text heard (RU/KZ/JA); ZIPA results carry their own sounds.
  const [transcript, setTranscript] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The last checked try of each word, by its place in the session; summed up at the end.
  const [results, setResults] = useState<Record<number, ItemResult>>({});
  const [finished, setFinished] = useState(false);
  // "Sounds": the ladder step this run is held on once it starts (until then it follows the
  // child's stored step), and where the ladder went after the run.
  const [heldStep, setHeldStep] = useState<number | null>(null);
  const [ladderResult, setLadderResult] = useState<SoundLadderResult | null>(null);
  // "Today's lesson": which run this is, and the right and all tries of the finished runs.
  const [round, setRound] = useState(1);
  const [tally, setTally] = useState({ correct: 0, total: 0 });
  // Ra's line after the last try, and how the tries have gone so far (outside the sound check).
  const [coach, setCoach] = useState<CoachLine | null>(null);
  const coachRun = useRef({ rightInRow: 0, missesInRow: 0, lastMiss: false, turn: 0 });
  const queryClient = useQueryClient();

  useEffect(() => {
    return () => {
      isMounted.current = false;
    };
  }, []);

  const isCheck = type === 'check';
  const typeId: PronunciationTypeId = !type || type === 'check' ? 'sounds' : type;
  const activeChild = useActiveChild();
  const checkItems = useMemo<PronunciationItem[] | null>(
    () =>
      isCheck
        ? buildSoundCheckItems(getSoundPractices(lang)).map((entry) => ({
            word: displayWord(entry.word),
            targetWord: entry.word,
            step: entry.step,
            targetSound: entry.targetSound,
          }))
        : null,
    [isCheck, lang],
  );
  const soundPractice = typeId === 'sounds' ? getSoundPractice(lang, sound) : undefined;
  const isDaily = daily === '1' && !!soundPractice;
  const isLastRound = round >= DAILY_ROUNDS;
  const ladders = useSoundLadders(soundPractice ? activeChildId : null, lang);
  const dailyLessons = useDailyLessons(isDaily ? activeChildId : null, lang);
  // Without a child or a working server the run starts at the first step.
  const ladderKnown = !soundPractice || !activeChildId || ladders.isSuccess || ladders.isError;
  const storedStep = ladders.data?.find((entry) => entry.sound === soundPractice?.id)?.step ?? 0;
  const runStep = !soundPractice
    ? null
    : (heldStep ??
      (ladderKnown ? Math.min(Math.max(0, storedStep), soundPractice.steps.length) : null));

  const waitingForLadder = !!soundPractice && runStep === null;
  const { items: runItems, isLoading: itemsLoading } = usePronunciationItems(
    typeId,
    lang,
    sound,
    runStep ?? 0,
  );
  const items = checkItems ?? (waitingForLadder ? [] : runItems);
  const item = items.length > 0 ? items[index % items.length] : undefined;
  const isReviewRun = !!soundPractice && runStep !== null && runStep >= soundPractice.steps.length;
  const isPictureType = typeId === 'picture';
  // Every session goes once through its words, then shows a summary.
  // A chosen sound ("Sounds") goes through its syllables and words in steps.
  const isSoundSteps = items.some((entry) => entry.step);
  const isLastItem = index >= items.length - 1;

  const stepLabels: Record<SoundStep, string> = {
    syllables: t('pronunciation.stepSyllables'),
    reverse: t('pronunciation.stepReverse'),
    start: t('pronunciation.stepStart'),
    middle: t('pronunciation.stepMiddle'),
    end: t('pronunciation.stepEnd'),
  };

  const typeLabels: Record<PronunciationTypeId, string> = {
    sounds: t('pronunciation.typeSounds'),
    words: t('pronunciation.typeWords'),
    picture: t('pronunciation.typePicture'),
  };

  async function startRecording() {
    setError(null);
    const { granted } = await requestRecordingPermissionsAsync();
    if (!granted) {
      setError(t('pronunciation.permissionDenied'));
      return;
    }

    // From the first try on, the run stays on its step even if the ladder is read again.
    setHeldStep(runStep);
    await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    setPhase('recording');
  }

  async function stopAndAnalyze() {
    setPhase('analyzing');
    try {
      await recorder.stop();
      const uri = recorder.uri;
      if (!uri || !activeChildId || !item) {
        throw new Error('Missing recording, active child or word');
      }

      const session = await analyzePronunciation({
        childId: activeChildId,
        targetWord: item.targetWord ?? item.word,
        language: lang,
        audioUri: uri,
        audioName: 'recording.m4a',
        audioMimeType: 'audio/m4a',
        targetSound: item.targetSound,
      });

      if (!isMounted.current) {
        return;
      }

      const parsed = session.aiFeedback
        ? (JSON.parse(session.aiFeedback) as PronunciationFeedback)
        : null;
      setFeedback(parsed);
      setTranscript(session.transcript);
      const isCorrect = parsed?.isCorrect ?? false;
      const accuracy = typeof parsed?.accuracy === 'number' ? parsed.accuracy : null;
      setResults((prev) => ({ ...prev, [index]: { isCorrect, accuracy } }));
      setCoach(isCheck ? null : nextCoachLine(parsed, isCorrect));
      setPhase('result');
    } catch (err) {
      if (!isMounted.current) {
        return;
      }
      // The backend answers NO_SPEECH for a silent recording or a dead microphone.
      const code = isAxiosError<{ code?: string }>(err)
        ? err.response?.data?.code
        : undefined;
      // AI_KEY_MISSING: the server has no API key for this language's scoring.
      setError(
        t(
          code === 'NO_SPEECH'
            ? 'pronunciation.noSpeech'
            : code === 'AI_KEY_MISSING'
              ? 'pronunciation.notConfigured'
              : 'pronunciation.analyzeFailed',
        ),
      );
      setPhase('idle');
    }
  }

  /** Ra's line for this try; also moves the counts of right tries and misses in a row. */
  function nextCoachLine(parsed: PronunciationFeedback | null, isCorrect: boolean): CoachLine {
    const run = coachRun.current;
    const afterMiss = run.lastMiss;
    run.rightInRow = isCorrect ? run.rightInRow + 1 : 0;
    run.missesInRow = isCorrect ? 0 : run.missesInRow + 1;
    run.lastMiss = !isCorrect;
    const turn = run.turn;
    run.turn += 1;
    const soundId = item?.targetSound ?? parsed?.target?.sound ?? null;
    const slip = isCorrect || !soundId ? null : trySlip(parsed);
    return coachLine({
      isCorrect,
      rightInRow: run.rightInRow,
      missesInRow: run.missesInRow,
      afterMiss,
      sound: soundId ? (getSoundPractice(lang, soundId)?.label ?? soundId) : null,
      slip,
      heardLabel: (ipa) => cyrillicLabel(ipa, lang),
      tip: slip && soundId ? mistakeTip(soundFamily(soundId), mistakeKind(slip.heard)) : null,
      turn,
    });
  }

  function handleRecordPress() {
    if (!item) {
      return;
    }
    if (phase === 'idle') {
      void startRecording();
    } else if (phase === 'recording') {
      void stopAndAnalyze();
    }
  }

  function handleRetry() {
    setFeedback(null);
    setTranscript(null);
    setError(null);
    setPhase('idle');
  }

  function handleNext() {
    setFeedback(null);
    setTranscript(null);
    setError(null);
    setPhase('idle');
    if (isLastItem) {
      setFinished(true);
      void saveLadderRun();
      void saveSoundCheck();
      if (isDaily) {
        const { correct } = summarizeSession(results, items.length);
        const lessonTally = { correct: tally.correct + correct, total: tally.total + items.length };
        setTally(lessonTally);
        if (isLastRound) {
          void saveDailyLesson(lessonTally);
        }
      }
      return;
    }
    setIndex((prev) => prev + 1);
  }

  /** Tells the server how the run went; it moves the child up or down the sound's ladder. */
  async function saveLadderRun() {
    if (!soundPractice || runStep === null || !activeChildId) {
      return;
    }
    const { correct } = summarizeSession(results, items.length);
    try {
      const result = await recordSoundLadderRun(activeChildId, {
        language: lang,
        sound: soundPractice.id,
        step: runStep,
        correct,
        total: items.length,
        steps: soundPractice.steps.length,
      });
      if (!isMounted.current) {
        return;
      }
      setLadderResult(result);
      void queryClient.invalidateQueries({
        queryKey: ['progress', activeChildId, 'sound-ladder', lang],
      });
    } catch {
      // The run still counts for the parent's progress; the ladder just stays where it was.
    }
  }

  /** Keeps the sound check, so the parent can look back and the report can use it. */
  async function saveSoundCheck() {
    if (!checkItems || !activeChildId) {
      return;
    }
    try {
      await recordSoundCheck(activeChildId, lang, summarizeSoundCheck(checkItems, results));
      void queryClient.invalidateQueries({
        queryKey: ['progress', activeChildId, 'sound-checks', lang],
      });
    } catch {
      // The map is still shown; it just isn't kept.
    }
  }

  /** Keeps the finished lesson, which counts toward the streak of days. */
  async function saveDailyLesson(lessonTally: { correct: number; total: number }) {
    if (!soundPractice || !activeChildId) {
      return;
    }
    try {
      await recordDailyLesson(activeChildId, {
        language: lang,
        sound: soundPractice.id,
        correct: lessonTally.correct,
        total: lessonTally.total,
      });
      void queryClient.invalidateQueries({
        queryKey: ['progress', activeChildId, 'daily-lessons', lang],
      });
    } catch {
      // The lesson still happened; only the streak misses it.
    }
  }

  function handleNextRound() {
    setRound((prev) => prev + 1);
    handleRestart();
  }

  function handleRestart() {
    if (ladderResult) {
      // "Again" after a run goes on from wherever the ladder moved.
      setHeldStep(ladderResult.step);
      setLadderResult(null);
    }
    setIndex(0);
    setResults({});
    setFinished(false);
    setFeedback(null);
    setTranscript(null);
    setError(null);
    setPhase('idle');
  }

  const recordLabel =
    phase === 'recording'
      ? t('pronunciation.listening')
      : phase === 'analyzing'
        ? t('pronunciation.checking')
        : phase === 'result'
          ? t('pronunciation.done')
          : t('pronunciation.tapToRecord');

  const accuracy = typeof feedback?.accuracy === 'number' ? Math.round(feedback.accuracy) : null;
  const stars = accuracyToStars(accuracy, feedback?.isCorrect ?? false);
  const breakdown = useMemo(
    () => (item && feedback ? buildSoundBreakdown(item.word, feedback, lang) : null),
    [item, feedback, lang],
  );
  const showSounds = phase === 'result' && feedback !== null && item !== undefined;

  const headerLabel = isCheck
    ? t('pronunciation.typeCheck')
    : isDaily && soundPractice
      ? `${t('pronunciation.dailyTitle')} · ${soundPractice.label}`
      : isSoundSteps && item?.targetSound
      ? `${typeLabels[typeId]} · ${item.targetSound}`
      : typeLabels[typeId];

  function ladderMessage(): string | null {
    if (!soundPractice || !ladderResult) {
      return null;
    }
    const stepName = (at: number) => {
      const step = soundPractice.steps[at];
      return step ? stepLabels[step] : '';
    };
    if (ladderResult.move === 'up') {
      return ladderResult.step >= soundPractice.steps.length
        ? t('pronunciation.ladderNowMastered', { sound: soundPractice.label })
        : t('pronunciation.ladderUp', { step: stepName(ladderResult.step) });
    }
    if (ladderResult.move === 'down') {
      return t('pronunciation.ladderDown', { step: stepName(ladderResult.step) });
    }
    if (ladderResult.passed) {
      return isReviewRun ? t('pronunciation.ladderKeep') : t('pronunciation.ladderHalfway');
    }
    return t('pronunciation.ladderStay');
  }

  const stepLabel =
    soundPractice && runStep !== null
      ? isReviewRun
        ? t('pronunciation.ladderReview')
        : t('pronunciation.ladderStep', { step: runStep + 1, steps: soundPractice.steps.length })
      : null;
  const ladderLabel =
    stepLabel && isDaily
      ? `${t('pronunciation.dailyRound', { round, rounds: DAILY_ROUNDS })} · ${stepLabel}`
      : stepLabel;

  if (finished && checkItems) {
    return (
      <ScrollView contentContainerStyle={styles.content}>
        <ScreenHeader backLabel={headerLabel} />
        <SoundCheckSummary
          lang={lang}
          results={summarizeSoundCheck(checkItems, results)}
          childAge={activeChild?.age}
          onPractice={(practiceSound) =>
            router.push(
              `/pronunciation/session?type=sounds&sound=${encodeURIComponent(practiceSound)}`,
            )
          }
        />
        <View style={styles.resultButtons}>
          <Button
            variant="secondary"
            label={t('pronunciation.again')}
            onPress={handleRestart}
            style={styles.flexButton}
          />
          <Button
            variant="kid"
            label={t('pronunciation.finish')}
            onPress={() => router.back()}
            style={styles.flexButton}
          />
        </View>
      </ScrollView>
    );
  }

  if (finished && isDaily && isLastRound && soundPractice) {
    const ladderText = ladderMessage();
    const now = new Date();
    // Today counts at once, before the server's list comes back with the new lesson.
    const streak = dayStreak(
      [...(dailyLessons.data ?? []).map((lesson) => lesson.createdAt), now.toISOString()],
      now,
    );
    return (
      <ScrollView contentContainerStyle={styles.content}>
        <ScreenHeader backLabel={headerLabel} />
        <Card style={styles.promptCard}>
          <Mascot mood="cheer" size={96} />
          <Text style={styles.resultHeadline}>{t('pronunciation.dailyDone')}</Text>
          <Stars earned={lessonStars(tally.correct, tally.total)} total={3} />
          <Text style={styles.summaryText}>
            {t('pronunciation.dailySummary', {
              sound: soundPractice.label,
              correct: tally.correct,
              total: tally.total,
            })}
          </Text>
          {ladderText ? (
            <Text style={styles.ladderText} accessibilityLiveRegion="polite">
              {ladderText}
            </Text>
          ) : null}
          <Text style={styles.ladderText}>{t('pronunciation.dailyStreak', { count: streak })}</Text>
        </Card>
        <Button variant="kid" label={t('pronunciation.finish')} onPress={() => router.back()} />
      </ScrollView>
    );
  }

  if (finished) {
    const summary = summarizeSession(results, items.length);
    const ladderText = ladderMessage();
    return (
      <ScrollView contentContainerStyle={styles.content}>
        <ScreenHeader backLabel={headerLabel} />
        <Card style={styles.promptCard}>
          <Mascot mood="cheer" size={96} />
          <Text style={styles.resultHeadline}>
            {isDaily
              ? t('pronunciation.dailyRoundDone', { round, rounds: DAILY_ROUNDS })
              : t('pronunciation.soundDone')}
          </Text>
          <Stars earned={summary.stars} total={3} />
          <Text style={styles.summaryScore}>
            {t('pronunciation.summaryScore', { score: summary.score })}
          </Text>
          <Text style={styles.summaryText}>
            {isSoundSteps
              ? t('pronunciation.soundSummary', {
                  correct: summary.correct,
                  total: summary.total,
                  sound: item?.targetSound ?? '',
                })
              : t('pronunciation.wordsSummary', {
                  correct: summary.correct,
                  total: summary.total,
                })}
          </Text>
          {ladderText ? (
            <Text style={styles.ladderText} accessibilityLiveRegion="polite">
              {ladderText}
            </Text>
          ) : null}
        </Card>
        <Card style={styles.summaryList}>
          {items.map((entry, entryIndex) => {
            const result = results[entryIndex];
            const score = result ? itemScore(result) : 0;
            const isClear = result?.isCorrect ?? false;
            return (
              <View
                key={`${entryIndex}-${entry.word}`}
                style={styles.summaryRow}
                accessible
                accessibilityLabel={t('pronunciation.summaryRow', { word: entry.word, score })}
              >
                <View
                  style={[styles.summaryDot, isClear ? styles.summaryDotClear : styles.summaryDotPractice]}
                />
                <Text style={styles.summaryWord} numberOfLines={1}>
                  {entry.word}
                </Text>
                <Text style={[styles.summaryPercent, isClear ? styles.percentClear : null]}>
                  {`${score}%`}
                </Text>
              </View>
            );
          })}
        </Card>
        {isDaily ? (
          <Button variant="kid" label={t('pronunciation.dailyNextRound')} onPress={handleNextRound} />
        ) : (
          <View style={styles.resultButtons}>
            <Button
              variant="secondary"
              label={t('pronunciation.again')}
              onPress={handleRestart}
              style={styles.flexButton}
            />
            <Button
              variant="kid"
              label={isSoundSteps ? t('pronunciation.otherSound') : t('pronunciation.finish')}
              onPress={() => router.back()}
              style={styles.flexButton}
            />
          </View>
        )}
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <ScreenHeader
        backLabel={headerLabel}
        accessory={
          items.length > 0 ? <ProgressSegments total={items.length} done={index} /> : undefined
        }
      />

      <Card style={styles.promptCard}>
        {ladderLabel ? <Text style={styles.ladderLabel}>{ladderLabel}</Text> : null}
        {isCheck ? <Text style={styles.ladderLabel}>{t('pronunciation.checkHint')}</Text> : null}
        {isSoundSteps && !isCheck && item?.step ? (
          <Text style={styles.stepLabel}>{stepLabels[item.step]}</Text>
        ) : null}
        <Text style={styles.promptLabel}>
          {isPictureType ? t('pronunciation.whatIsThis') : t('pronunciation.say')}
        </Text>
        {isPictureType ? (
          <View style={styles.pictureBox}>
            {item?.imageUrl ? (
              <Image source={{ uri: item.imageUrl }} style={styles.promptImage} contentFit="contain" />
            ) : null}
          </View>
        ) : null}
        {showSounds ? (
          // After a try the word turns into its sounds: green clear, orange to practise.
          <WordSounds word={item.word} breakdown={breakdown} isCorrect={feedback.isCorrect} />
        ) : isPictureType ? null : (
          <View style={styles.wordBox}>
            <Text style={styles.promptWord} adjustsFontSizeToFit numberOfLines={1}>
              {item?.word ?? (itemsLoading || waitingForLadder ? t('common.loading') : '')}
            </Text>
          </View>
        )}
      </Card>

      {phase === 'result' ? (
        <>
          <View style={styles.resultRow}>
            <Mascot mood={feedback?.isCorrect ? 'cheer' : 'happy'} size={76} />
            <View style={styles.resultText}>
              <Text style={styles.resultHeadline}>
                {feedback?.isCorrect ? t('pronunciation.resultGreat') : t('pronunciation.resultPractice')}
              </Text>
              <Stars earned={stars} total={3} />
            </View>
          </View>

          {coach ? (
            <SpeechBubble tone="sun" style={styles.coachBubble}>
              <Text style={styles.coachText} accessibilityLiveRegion="polite">
                {t(coach.key, coach.values)}
              </Text>
              {coach.tipKey ? <Text style={styles.coachTip}>{t(coach.tipKey)}</Text> : null}
            </SpeechBubble>
          ) : null}

          {feedback ? (
            <ParentDetails feedback={feedback} breakdown={breakdown} transcript={transcript} />
          ) : null}

          <View style={styles.resultButtons}>
            <Button
              variant="secondary"
              label={t('pronunciation.again')}
              onPress={handleRetry}
              style={styles.flexButton}
            />
            <Button
              variant="kid"
              label={isLastItem ? t('pronunciation.finish') : t('pronunciation.next')}
              onPress={handleNext}
              style={styles.flexButton}
            />
          </View>
        </>
      ) : (
        <View style={styles.recordArea}>
          <RecordButton phase={phase} onPress={handleRecordPress} />
          <Text style={styles.recordLabel}>{recordLabel}</Text>
          {error ? (
            <Text style={styles.error} accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.screenX,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xxl + 56,
    gap: spacing.md,
  },
  promptCard: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 20,
    borderRadius: radii.lg,
  },
  promptLabel: {
    ...type.bodyStrong,
    color: colors.inkMuted,
  },
  stepLabel: {
    ...type.caption,
    color: colors.primary,
    textTransform: 'uppercase',
  },
  ladderLabel: {
    ...type.caption,
    color: colors.inkMuted,
  },
  ladderText: {
    ...type.bodyStrong,
    color: colors.primary,
    textAlign: 'center',
  },
  summaryText: {
    ...type.body,
    color: colors.ink,
    textAlign: 'center',
  },
  summaryScore: {
    ...type.bodyStrong,
    color: colors.inkMuted,
  },
  summaryList: {
    gap: 10,
    borderRadius: radii.lg,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  summaryDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  summaryDotClear: {
    backgroundColor: kidColors.mint.main,
  },
  summaryDotPractice: {
    backgroundColor: colors.warning,
  },
  summaryWord: {
    ...type.bodyStrong,
    flex: 1,
    color: colors.ink,
  },
  summaryPercent: {
    ...type.bodyStrong,
    color: colors.inkMuted,
  },
  percentClear: {
    color: colors.success,
  },
  pictureBox: {
    width: 132,
    height: 132,
    borderRadius: radii.xl,
    backgroundColor: kidColors.sky.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  promptImage: {
    width: 104,
    height: 104,
  },
  wordBox: {
    alignSelf: 'stretch',
    minHeight: 96,
    borderRadius: radii.xl,
    backgroundColor: kidColors.sky.soft,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  promptWord: {
    ...type.display,
    fontSize: 40,
    lineHeight: 48,
    color: colors.ink,
    textAlign: 'center',
  },
  recordArea: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xl,
  },
  recordLabel: {
    ...type.bodyStrong,
    color: colors.inkMuted,
    textAlign: 'center',
  },
  error: {
    ...type.caption,
    color: colors.error,
    textAlign: 'center',
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  resultText: {
    flex: 1,
    gap: 6,
  },
  resultHeadline: {
    ...type.h2,
    color: colors.ink,
  },
  coachBubble: {
    gap: 6,
  },
  coachText: {
    ...type.bodyStrong,
    color: colors.ink,
  },
  coachTip: {
    ...type.body,
    color: colors.ink,
  },
  resultButtons: {
    flexDirection: 'row',
    gap: 12,
    marginTop: spacing.xs,
  },
  flexButton: {
    flex: 1,
    paddingHorizontal: 12,
  },
});
