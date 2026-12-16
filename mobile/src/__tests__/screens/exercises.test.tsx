import { screen, userEvent } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import * as childrenApi from '@/api/children';
import * as exercisesApi from '@/api/exercises';
import * as progressApi from '@/api/progress';
import ExerciseTypesScreen from '@/app/(tabs)/exercises';
import ExerciseListScreen from '@/app/(tabs)/exercises/[typeSlug]';
import ExerciseDetailScreen from '@/app/(tabs)/exercises/detail/[id]';
import { useChildStore } from '@/store/child-store';
import {
  makeChild,
  makeExercise,
  makeExerciseType,
  renderWithQuery,
  resetStores,
  signIn,
} from '@/test-utils';
import type { ProgressSession } from '@/types';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({})),
}));
jest.mock('@/api/exercises', () => ({
  getTypes: jest.fn(),
  getExercises: jest.fn(),
  completeExercise: jest.fn(),
}));
jest.mock('@/api/children', () => ({ getChildren: jest.fn() }));
jest.mock('@/api/progress', () => ({ getSessions: jest.fn(), getSummary: jest.fn() }));

const types = [
  makeExerciseType('articulation', 'Articulation', 'Mouth and tongue warm-ups'),
  makeExerciseType('breathing', 'Breathing'),
  makeExerciseType('listen-and-point', 'Listen and point'),
];

function sessionAgo(hoursAgo: number): ProgressSession {
  return { occurredAt: new Date(Date.now() - hoursAgo * 3_600_000).toISOString() } as ProgressSession;
}

beforeEach(() => {
  jest.clearAllMocks();
  resetStores();
  signIn('EN');
  useChildStore.setState({ activeChildId: 'child-1' });
  jest.mocked(childrenApi.getChildren).mockResolvedValue([makeChild({ name: 'Aru' })]);
  jest.mocked(progressApi.getSessions).mockResolvedValue([]);
  jest.mocked(exercisesApi.getTypes).mockResolvedValue(types);
});

describe('exercise types screen', () => {
  it('greets the child and lists every exercise type', async () => {
    await renderWithQuery(<ExerciseTypesScreen />);

    expect(await screen.findByText('Hi, Aru!')).toBeOnTheScreen();
    expect(await screen.findByRole('button', { name: 'Articulation' })).toBeOnTheScreen();
    expect(screen.getByText('Mouth and tongue warm-ups')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Breathing' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Listen and point' })).toBeOnTheScreen();
  });

  it('counts only today’s sessions toward the daily goal', async () => {
    jest.mocked(progressApi.getSessions).mockResolvedValue([sessionAgo(0), sessionAgo(0), sessionAgo(30)]);

    await renderWithQuery(<ExerciseTypesScreen />);

    expect(await screen.findByText('2 of 3')).toBeOnTheScreen();
    expect(screen.getByLabelText('2/3')).toBeOnTheScreen();
  });

  it('caps the daily goal at three', async () => {
    jest.mocked(progressApi.getSessions).mockResolvedValue([0, 0, 0, 0, 0].map(() => sessionAgo(0)));

    await renderWithQuery(<ExerciseTypesScreen />);

    expect(await screen.findByText('3 of 3')).toBeOnTheScreen();
  });

  it('opens the exercises of a type', async () => {
    const user = userEvent.setup();
    await renderWithQuery(<ExerciseTypesScreen />);

    await user.press(await screen.findByRole('button', { name: 'Breathing' }));

    expect(router.push).toHaveBeenCalledWith('/exercises/breathing');
  });

  it('offers a retry when the types fail to load', async () => {
    jest.mocked(exercisesApi.getTypes).mockRejectedValueOnce(new Error('offline'));
    const user = userEvent.setup();
    await renderWithQuery(<ExerciseTypesScreen />);

    await user.press(await screen.findByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('button', { name: 'Articulation' })).toBeOnTheScreen();
    expect(exercisesApi.getTypes).toHaveBeenCalledTimes(2);
  });
});

describe('exercise list screen', () => {
  const exercises = [makeExercise('e1', { titleEn: 'Snake sound' }), makeExercise('e2', { titleEn: 'Bee sound' })];

  beforeEach(() => {
    jest.mocked(exercisesApi.getExercises).mockResolvedValue(exercises);
  });

  it('lists the exercises of the type and opens one', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ typeSlug: 'articulation' });
    const user = userEvent.setup();
    await renderWithQuery(<ExerciseListScreen />);

    expect(await screen.findByText('Articulation')).toBeOnTheScreen();
    await user.press(await screen.findByRole('button', { name: /Bee sound/ }));

    expect(exercisesApi.getExercises).toHaveBeenCalledWith('articulation');
    expect(router.push).toHaveBeenCalledWith('/exercises/detail/e2?typeSlug=articulation');
  });

  it('starts the listen-and-point quiz at the tapped question', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ typeSlug: 'listen-and-point' });
    const user = userEvent.setup();
    await renderWithQuery(<ExerciseListScreen />);

    await user.press(await screen.findByRole('button', { name: /Bee sound/ }));

    expect(router.push).toHaveBeenCalledWith('/exercises/quiz?typeSlug=listen-and-point&start=1');
  });
});

describe('exercise detail screen', () => {
  beforeEach(() => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ id: 'e1', typeSlug: 'articulation' });
  });

  it('shows how to practise and records the exercise once done', async () => {
    jest.mocked(exercisesApi.getExercises).mockResolvedValue([
      makeExercise('e1', {
        titleEn: 'Snake sound',
        instructionEn: 'Say "sss" like a snake.',
        durationSeconds: 45,
      }),
    ]);
    jest.mocked(exercisesApi.completeExercise).mockResolvedValue({} as never);
    const user = userEvent.setup();
    await renderWithQuery(<ExerciseDetailScreen />);

    expect(await screen.findByText('Snake sound')).toBeOnTheScreen();
    expect(screen.getByText('Say "sss" like a snake.')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Mark complete' }));

    expect(exercisesApi.completeExercise).toHaveBeenCalledWith('e1', {
      childId: 'child-1',
      durationSeconds: 45,
    });
    expect(await screen.findByRole('button', { name: 'Completed' })).toBeDisabled();
  });

  it('records 30 seconds when the exercise has no duration', async () => {
    jest.mocked(exercisesApi.getExercises).mockResolvedValue([makeExercise('e1')]);
    jest.mocked(exercisesApi.completeExercise).mockResolvedValue({} as never);
    const user = userEvent.setup();
    await renderWithQuery(<ExerciseDetailScreen />);

    await user.press(await screen.findByRole('button', { name: 'Mark complete' }));

    expect(exercisesApi.completeExercise).toHaveBeenCalledWith('e1', {
      childId: 'child-1',
      durationSeconds: 30,
    });
  });

  it('says something went wrong for an unknown exercise', async () => {
    jest.mocked(exercisesApi.getExercises).mockResolvedValue([makeExercise('other')]);
    await renderWithQuery(<ExerciseDetailScreen />);

    expect(await screen.findByText('Something went wrong.')).toBeOnTheScreen();
  });
});
