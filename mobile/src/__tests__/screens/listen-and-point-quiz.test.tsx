import { act, screen, userEvent } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import * as exercisesApi from '@/api/exercises';
import ListenAndPointQuizScreen from '@/app/(tabs)/exercises/quiz';
import { useChildStore } from '@/store/child-store';
import { makeExercise, makeExerciseType, renderWithQuery, resetStores, signIn } from '@/test-utils';
import type { ExerciseOptionImage } from '@/types';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({})),
}));
jest.mock('@/api/exercises', () => ({
  getTypes: jest.fn(),
  getExercises: jest.fn(),
  completeExercise: jest.fn(),
}));

/** How long the right / wrong message stays before the quiz moves on. */
const FEEDBACK_MS = 1300;

function option(label: string, isCorrect: boolean): ExerciseOptionImage {
  return {
    imageUrl: `https://img.test/${label}.png`,
    isCorrect,
    labelEn: label,
    labelRu: label,
    labelKz: label,
    labelJa: label,
  };
}

const questions = [
  makeExercise('q-cat', { instructionEn: 'cat', optionImages: [option('dog', false), option('cat', true)] }),
  makeExercise('q-ball', {
    instructionEn: 'ball',
    durationSeconds: 20,
    optionImages: [option('ball', true), option('car', false)],
  }),
];

async function waitForFeedbackToEnd() {
  await act(async () => {
    jest.advanceTimersByTime(FEEDBACK_MS);
  });
}

async function renderQuiz(start?: string) {
  jest
    .mocked(useLocalSearchParams)
    .mockReturnValue({ typeSlug: 'listen-and-point', ...(start ? { start } : {}) });
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  await renderWithQuery(<ListenAndPointQuizScreen />);
  await screen.findByText(/^Word \d of 2$/);
  return user;
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  resetStores();
  signIn('EN');
  useChildStore.setState({ activeChildId: 'child-1' });
  jest.mocked(exercisesApi.getTypes).mockResolvedValue([makeExerciseType('listen-and-point', 'Listen and point')]);
  jest.mocked(exercisesApi.getExercises).mockResolvedValue(questions);
  jest.mocked(exercisesApi.completeExercise).mockResolvedValue({} as never);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('listen-and-point quiz', () => {
  it('asks for the first word with its pictures', async () => {
    await renderQuiz();

    expect(screen.getByText('Word 1 of 2')).toBeOnTheScreen();
    expect(screen.getByText('point to the')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'cat' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'dog' })).toBeOnTheScreen();
  });

  it('lets the child try again after a wrong picture, without recording it', async () => {
    const user = await renderQuiz();

    await user.press(screen.getByRole('button', { name: 'dog' }));

    expect(screen.getByText('Try again!')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'cat' })).toBeDisabled();
    expect(exercisesApi.completeExercise).not.toHaveBeenCalled();

    await waitForFeedbackToEnd();

    expect(screen.queryByText('Try again!')).not.toBeOnTheScreen();
    expect(screen.getByText('Word 1 of 2')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'cat' })).toBeEnabled();
  });

  it('records a right answer and moves to the next word', async () => {
    const user = await renderQuiz();

    await user.press(screen.getByRole('button', { name: 'cat' }));

    expect(screen.getByText('Great!')).toBeOnTheScreen();
    expect(exercisesApi.completeExercise).toHaveBeenCalledWith('q-cat', {
      childId: 'child-1',
      durationSeconds: 30,
    });

    await waitForFeedbackToEnd();

    expect(screen.getByText('Word 2 of 2')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'ball' })).toBeOnTheScreen();
  });

  it('gives three stars when every word was right on the first try', async () => {
    const user = await renderQuiz();

    await user.press(screen.getByRole('button', { name: 'cat' }));
    await waitForFeedbackToEnd();
    await user.press(screen.getByRole('button', { name: 'ball' }));
    await waitForFeedbackToEnd();

    expect(screen.getByText('Great job! You finished all the words!')).toBeOnTheScreen();
    expect(screen.getByText('2 of 2 correct on the first try')).toBeOnTheScreen();
    expect(screen.getByLabelText('3/3')).toBeOnTheScreen();
    expect(exercisesApi.completeExercise).toHaveBeenLastCalledWith('q-ball', {
      childId: 'child-1',
      durationSeconds: 20,
    });
  });

  it('counts a word answered after a miss as not first-try', async () => {
    const user = await renderQuiz();

    await user.press(screen.getByRole('button', { name: 'dog' }));
    await waitForFeedbackToEnd();
    await user.press(screen.getByRole('button', { name: 'cat' }));
    await waitForFeedbackToEnd();
    await user.press(screen.getByRole('button', { name: 'ball' }));
    await waitForFeedbackToEnd();

    expect(screen.getByText('1 of 2 correct on the first try')).toBeOnTheScreen();
    expect(screen.getByLabelText('2/3')).toBeOnTheScreen();
  });

  it('starts at the word picked in the list', async () => {
    await renderQuiz('1');

    expect(screen.getByText('Word 2 of 2')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'car' })).toBeOnTheScreen();
  });

  it('plays again from the first word, or goes back to the list', async () => {
    const user = await renderQuiz('1');

    await user.press(screen.getByRole('button', { name: 'ball' }));
    await waitForFeedbackToEnd();
    await user.press(screen.getByRole('button', { name: 'Try Again' }));

    expect(screen.getByText('Word 1 of 2')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Back' }));
    expect(router.back).toHaveBeenCalled();
  });
});
