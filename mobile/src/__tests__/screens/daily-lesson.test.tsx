import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { requestRecordingPermissionsAsync } from 'expo-audio';
import { router, useLocalSearchParams } from 'expo-router';

import * as exercisesApi from '@/api/exercises';
import * as progressApi from '@/api/progress';
import * as pronunciationApi from '@/api/pronunciation';
import PronunciationTypesScreen from '@/app/(tabs)/pronunciation';
import DailyLessonScreen from '@/app/(tabs)/pronunciation/daily';
import PronunciationSessionScreen from '@/app/(tabs)/pronunciation/session';
import { useChildStore } from '@/store/child-store';
import { renderWithQuery, resetStores, signIn } from '@/test-utils';
import type { Exercise, PronunciationFeedback, PronunciationSession } from '@/types';

const mockRecorder = {
  prepareToRecordAsync: jest.fn(),
  record: jest.fn(),
  stop: jest.fn(),
  uri: 'file:///recordings/take.m4a' as string | null,
};

jest.mock('expo-audio', () => ({
  RecordingPresets: { HIGH_QUALITY: {} },
  requestRecordingPermissionsAsync: jest.fn(),
  setAudioModeAsync: jest.fn(),
  useAudioRecorder: () => mockRecorder,
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({})),
}));
jest.mock('@/api/children', () => ({ getChildren: jest.fn(async () => []) }));
jest.mock('@/api/progress', () => ({
  getSoundLadders: jest.fn(),
  recordSoundLadderRun: jest.fn(),
  getSoundChecks: jest.fn(),
  recordSoundCheck: jest.fn(),
  getDailyLessons: jest.fn(),
  recordDailyLesson: jest.fn(),
}));
jest.mock('@/api/exercises', () => ({
  getTypes: jest.fn(),
  getExercises: jest.fn(),
  getExercise: jest.fn(),
  completeExercise: jest.fn(),
}));
jest.mock('@/api/pronunciation', () => ({
  analyzePronunciation: jest.fn(),
  getPronunciationWords: jest.fn(),
}));

function exercise(titleEn: string, instructionEn: string): Exercise {
  return {
    id: `ex-${titleEn.toLowerCase()}`,
    typeId: 'type-articulation',
    titleEn,
    instructionEn,
    durationSeconds: 30,
  } as Exercise;
}

const ARTICULATION = [
  exercise('Fence', 'Smile and show your teeth.'),
  exercise('Tube', 'Push your lips forward.'),
  exercise('Horse', 'Click your tongue like a horse.'),
  exercise('Mushroom', 'Press your tongue to the roof of your mouth.'),
  exercise('Swing', 'Tongue up, tongue down.'),
];

function sessionWith(feedback: Partial<PronunciationFeedback>): PronunciationSession {
  return {
    id: 'session-1',
    childId: 'child-1',
    targetWord: 'ra',
    targetLang: 'EN',
    audioUrl: null,
    transcript: null,
    aiFeedback: JSON.stringify({ accuracy: 90, isCorrect: true, feedback: '', tips: '', ...feedback }),
    createdAt: '2026-12-18T10:00:00.000Z',
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  resetStores();
  signIn('EN');
  useChildStore.setState({ activeChildId: 'child-1' });
  jest.mocked(requestRecordingPermissionsAsync).mockResolvedValue({ granted: true } as never);
  jest.mocked(progressApi.getSoundLadders).mockResolvedValue([]);
  jest.mocked(progressApi.getSoundChecks).mockResolvedValue([]);
  jest.mocked(progressApi.getDailyLessons).mockResolvedValue([]);
  jest.mocked(progressApi.recordDailyLesson).mockImplementation(async (_child, lesson) => ({
    id: 'lesson-1',
    createdAt: new Date().toISOString(),
    ...lesson,
  }));
  jest.mocked(exercisesApi.getExercises).mockResolvedValue(ARTICULATION);
  jest.mocked(exercisesApi.completeExercise).mockResolvedValue({} as never);
});

function daysAgo(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString();
}

describe("today's lesson tile", () => {
  it('names the sound to work on and the days in a row', async () => {
    jest.mocked(progressApi.getSoundLadders).mockResolvedValue([{ sound: 'sh', step: 2, streak: 1 }]);
    jest.mocked(progressApi.getDailyLessons).mockResolvedValue([
      { id: 'l1', language: 'EN', sound: 'sh', correct: 9, total: 12, createdAt: daysAgo(1) },
      { id: 'l2', language: 'EN', sound: 'sh', correct: 8, total: 12, createdAt: daysAgo(2) },
    ]);
    const user = userEvent.setup();
    await renderWithQuery(<PronunciationTypesScreen />);

    expect(
      await screen.findByText('Sound sh: a warm-up, then 12 tries.\nDays in a row: 2'),
    ).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: "Today's lesson" }));
    expect(router.push).toHaveBeenLastCalledWith('/pronunciation/daily');
  });

  it('says when today is done', async () => {
    jest.mocked(progressApi.getDailyLessons).mockResolvedValue([
      { id: 'l1', language: 'EN', sound: 'r', correct: 9, total: 12, createdAt: daysAgo(0) },
    ]);
    await renderWithQuery(<PronunciationTypesScreen />);
    expect(await screen.findByText('Done today. Days in a row: 1.')).toBeOnTheScreen();
  });
});

describe("today's lesson plan and warm-up", () => {
  it('picks a not-steady sound from the last check, warms up for it, then starts the practice', async () => {
    jest.mocked(progressApi.getSoundChecks).mockResolvedValue([
      {
        id: 'check-1',
        language: 'EN',
        createdAt: daysAgo(1),
        results: [
          { sound: 'r', correct: 0, total: 4, level: 'notYet' },
          { sound: 'l', correct: 2, total: 4, level: 'unstable' },
        ],
      },
    ]);
    const user = userEvent.setup();
    await renderWithQuery(<DailyLessonScreen />);

    expect(await screen.findByText("Today's sound: l")).toBeOnTheScreen();
    expect(screen.getByText('Step 1 of 4')).toBeOnTheScreen();
    expect(screen.getByText('2. Say the sound: 2 rounds of 6 tries')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Start' }));
    // l warms up with "Swing", then "Horse".
    expect(screen.getByText('Warm-up 1 of 2')).toBeOnTheScreen();
    expect(screen.getByText('Swing')).toBeOnTheScreen();
    expect(screen.getByText('Tongue up, tongue down.')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByText('Horse')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Done' }));

    expect(router.replace).toHaveBeenCalledWith('/pronunciation/session?type=sounds&sound=l&daily=1');
    await waitFor(() => expect(exercisesApi.completeExercise).toHaveBeenCalledTimes(2));
    expect(exercisesApi.completeExercise).toHaveBeenCalledWith('ex-swing', {
      childId: 'child-1',
      durationSeconds: 30,
    });
  });

  it('lets the parent pick another sound', async () => {
    const user = userEvent.setup();
    await renderWithQuery(<DailyLessonScreen />);

    expect(await screen.findByText("Today's sound: r")).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Another sound' }));
    await user.press(screen.getByRole('button', { name: 'th' }));
    expect(screen.getByText("Today's sound: th")).toBeOnTheScreen();
  });

  it('goes straight to the practice when there are no warm-up exercises', async () => {
    jest.mocked(exercisesApi.getExercises).mockResolvedValue([]);
    const user = userEvent.setup();
    await renderWithQuery(<DailyLessonScreen />);
    await screen.findByText("Today's sound: r");
    await waitFor(() => expect(exercisesApi.getExercises).toHaveBeenCalled());
    await user.press(screen.getByRole('button', { name: 'Start' }));
    expect(router.replace).toHaveBeenCalledWith('/pronunciation/session?type=sounds&sound=r&daily=1');
  });

  it('starts on the sound in the link (warm-up for a usual mistake)', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ sound: 'sh' });
    const user = userEvent.setup();
    await renderWithQuery(<DailyLessonScreen />);

    expect(await screen.findByText("Today's sound: sh")).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Start' }));
    // sh warms up with "Tube" first.
    expect(screen.getByText('Tube')).toBeOnTheScreen();
    jest.mocked(useLocalSearchParams).mockReturnValue({});
  });
});

describe("today's lesson practice", () => {
  jest.setTimeout(30000);

  it('runs 2 rounds on the ladder, then keeps the lesson and shows the days in a row', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ type: 'sounds', sound: 'r', daily: '1' });
    jest.mocked(progressApi.getDailyLessons).mockResolvedValue([
      { id: 'l1', language: 'EN', sound: 'r', correct: 9, total: 12, createdAt: daysAgo(1) },
    ]);
    // Round 1: all right, and the ladder moves up; round 2: 4 of 6 right.
    jest
      .mocked(progressApi.recordSoundLadderRun)
      .mockResolvedValueOnce({ sound: 'r', step: 1, streak: 0, move: 'up', passed: true })
      .mockResolvedValueOnce({ sound: 'r', step: 1, streak: 0, move: 'stay', passed: false });
    let tries = 0;
    jest.mocked(pronunciationApi.analyzePronunciation).mockImplementation(async () => {
      tries += 1;
      const isCorrect = tries <= 10;
      return sessionWith({ accuracy: isCorrect ? 95 : 30, isCorrect });
    });
    const user = userEvent.setup();
    await renderWithQuery(<PronunciationSessionScreen />);
    await waitFor(() => expect(screen.queryByText('Loading...')).not.toBeOnTheScreen());

    expect(screen.getByText("Today's lesson · r")).toBeOnTheScreen();
    expect(screen.getByText('Round 1 of 2 · Step 1 of 4')).toBeOnTheScreen();
    for (let index = 0; index < 6; index += 1) {
      await user.press(screen.getByRole('button', { name: 'tap to record' }));
      await user.press(await screen.findByRole('button', { name: 'listening... tap to stop' }));
      await user.press(
        await screen.findByRole('button', { name: index === 5 ? 'Finish' : 'Next' }),
      );
    }
    expect(screen.getByText('Round 1 of 2 done!')).toBeOnTheScreen();
    await screen.findByText(/^New step: /);
    await user.press(screen.getByRole('button', { name: 'Next round' }));

    // Round 2 goes on from the step the ladder moved to.
    expect(screen.getByText('Round 2 of 2 · Step 2 of 4')).toBeOnTheScreen();
    for (let index = 0; index < 6; index += 1) {
      await user.press(screen.getByRole('button', { name: 'tap to record' }));
      await user.press(await screen.findByRole('button', { name: 'listening... tap to stop' }));
      await user.press(
        await screen.findByRole('button', { name: index === 5 ? 'Finish' : 'Next' }),
      );
    }

    expect(screen.getByText("Today's lesson is done!")).toBeOnTheScreen();
    expect(screen.getByText('Sound r: 10 of 12 right.')).toBeOnTheScreen();
    expect(screen.getByText('Days in a row: 2')).toBeOnTheScreen();
    await waitFor(() =>
      expect(progressApi.recordDailyLesson).toHaveBeenCalledWith('child-1', {
        language: 'EN',
        sound: 'r',
        correct: 10,
        total: 12,
      }),
    );
    expect(progressApi.recordSoundLadderRun).toHaveBeenNthCalledWith(1, 'child-1', {
      language: 'EN',
      sound: 'r',
      step: 0,
      correct: 6,
      total: 6,
      steps: 4,
    });
    expect(progressApi.recordSoundLadderRun).toHaveBeenNthCalledWith(2, 'child-1', {
      language: 'EN',
      sound: 'r',
      step: 1,
      correct: 4,
      total: 6,
      steps: 4,
    });
    await user.press(screen.getByRole('button', { name: 'Finish' }));
    expect(router.back).toHaveBeenCalled();
  });
});
