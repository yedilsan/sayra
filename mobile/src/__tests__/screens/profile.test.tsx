import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import * as authApi from '@/api/auth';
import * as childrenApi from '@/api/children';
import * as progressApi from '@/api/progress';
import * as usersApi from '@/api/users';
import ProfileScreen from '@/app/(tabs)/profile';
import { useAuthStore } from '@/store/auth-store';
import { useChildStore } from '@/store/child-store';
import { makeChild, makeUser, renderWithQuery, resetStores, signIn } from '@/test-utils';
import type { ProgressSummary, SoundProgress } from '@/types';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock('@/api/auth', () => ({ logout: jest.fn() }));
jest.mock('@/api/children', () => ({ getChildren: jest.fn() }));
jest.mock('@/api/progress', () => ({
  getSessions: jest.fn(),
  getSummary: jest.fn(),
  getSoundChecks: jest.fn(),
}));
jest.mock('@/api/users', () => ({ updateMe: jest.fn() }));

function summary(overrides: Partial<ProgressSummary> = {}): ProgressSummary {
  return {
    exercisesCompleted: 12,
    totalPracticeSeconds: 3_900,
    pronunciationAttempts: 30,
    averagePronunciationAccuracy: 78.6,
    ...overrides,
  };
}

function sound(id: string, thisWeek: [number, number], lastWeek: [number, number]): SoundProgress {
  return {
    sound: id,
    language: 'EN',
    thisWeek: { correct: thisWeek[0], attempts: thisWeek[1] },
    lastWeek: { correct: lastWeek[0], attempts: lastWeek[1] },
  };
}

/** The first argument react-query passed to the mocked API call. */
function firstPayload(fn: jest.Mock) {
  return fn.mock.calls[0][0];
}

beforeEach(() => {
  jest.clearAllMocks();
  resetStores();
  signIn('EN');
  useChildStore.setState({ activeChildId: 'child-1' });
  jest.mocked(childrenApi.getChildren).mockResolvedValue([
    makeChild({ id: 'child-1', name: 'Aru', age: 5 }),
    makeChild({ id: 'child-2', name: 'Timur', age: 7 }),
  ]);
  jest.mocked(progressApi.getSummary).mockResolvedValue(summary());
  jest.mocked(progressApi.getSessions).mockResolvedValue([]);
  jest.mocked(progressApi.getSoundChecks).mockResolvedValue([]);
  jest.mocked(authApi.logout).mockResolvedValue(undefined as never);
});

describe('profile screen', () => {
  it('suggests a speech therapist when two checks a week apart agree, softly', async () => {
    const result = (sound: string, correct: number) => ({
      sound,
      correct,
      total: 4,
      level: correct === 0 ? ('notYet' as const) : ('unstable' as const),
    });
    jest.mocked(progressApi.getSoundChecks).mockResolvedValue([
      { id: 'c2', language: 'EN', createdAt: '2026-12-10T10:00:00.000Z', results: [result('s', 1), result('r', 0)] },
      { id: 'c1', language: 'EN', createdAt: '2026-12-01T10:00:00.000Z', results: [result('s', 0), result('r', 0)] },
    ]);
    const user = userEvent.setup();
    await renderWithQuery(<ProfileScreen />);

    // Aru is 5: most 5-year-olds say s clearly, r usually comes by 6, so only s is named.
    expect(await screen.findByText('It may be worth seeing a speech therapist')).toBeOnTheScreen();
    expect(screen.getByText(/two sound checks a week apart, “s” did not come out clearly/)).toBeOnTheScreen();
    expect(screen.getByText(/This is not a diagnosis/)).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Find a speech therapist' }));
    expect(router.push).toHaveBeenLastCalledWith('/therapists');
  });

  it('says nothing about a specialist after a single check', async () => {
    jest.mocked(progressApi.getSoundChecks).mockResolvedValue([
      { id: 'c1', language: 'EN', createdAt: '2026-12-10T10:00:00.000Z', results: [{ sound: 's', correct: 0, total: 4, level: 'notYet' }] },
    ]);
    await renderWithQuery(<ProfileScreen />);
    await screen.findByText("Aru's progress");
    await waitFor(() => expect(progressApi.getSoundChecks).toHaveBeenCalled());
    expect(screen.queryByText('It may be worth seeing a speech therapist')).toBeNull();
  });

  it('opens the weekly report for a speech therapist', async () => {
    const user = userEvent.setup();
    await renderWithQuery(<ProfileScreen />);
    await user.press(await screen.findByRole('button', { name: 'Report for a speech therapist' }));
    expect(router.push).toHaveBeenLastCalledWith('/report');
  });

  it('names the usual swap with a sound, with a tip and a warm-up', async () => {
    jest.mocked(progressApi.getSummary).mockResolvedValue(
      summary({
        soundProgress: [
          { ...sound('r', [3, 10], [1, 4]), heardInstead: [{ heard: 'w', count: 7 }], dropped: 1 },
          // One swap in 6 tries is not a habit yet.
          { ...sound('l', [5, 6], [0, 0]), heardInstead: [{ heard: 'j', count: 1 }], dropped: 0 },
        ],
      }),
    );
    const user = userEvent.setup();
    await renderWithQuery(<ProfileScreen />);

    expect(await screen.findByText('In 7 of 14 tries “r” sounded like “w”.')).toBeOnTheScreen();
    expect(screen.getByText(/The lips are doing the work instead of the tongue/)).toBeOnTheScreen();
    expect(screen.queryByText(/sounded like “y”/)).toBeNull();
    await user.press(screen.getByRole('button', { name: 'Warm up for this sound' }));
    expect(router.push).toHaveBeenLastCalledWith('/pronunciation/daily?sound=r');
  });

  it("shows the active child's numbers", async () => {
    await renderWithQuery(<ProfileScreen />);

    expect(await screen.findByText("Aru's progress")).toBeOnTheScreen();
    expect(await screen.findByText('12')).toBeOnTheScreen();
    expect(screen.getByText('exercises done')).toBeOnTheScreen();
    expect(screen.getByText('1h 5m')).toBeOnTheScreen();
    expect(screen.getByText('30')).toBeOnTheScreen();
    expect(screen.getByText('79%')).toBeOnTheScreen();
    expect(progressApi.getSummary).toHaveBeenCalledWith('child-1');
    expect(progressApi.getSessions).toHaveBeenCalledWith('child-1');
  });

  it('shows a dash when no try has been scored yet', async () => {
    jest
      .mocked(progressApi.getSummary)
      .mockResolvedValue(summary({ pronunciationAttempts: 0, averagePronunciationAccuracy: null }));
    await renderWithQuery(<ProfileScreen />);

    expect(await screen.findByText('—')).toBeOnTheScreen();
  });

  it('shows how each sound went this week against the week before', async () => {
    jest.mocked(progressApi.getSummary).mockResolvedValue(
      summary({
        soundProgress: [
          sound('sh', [0, 0], [4, 5]),
          sound('r', [8, 10], [5, 10]),
          sound('l', [3, 6], [6, 8]),
        ],
      }),
    );
    await renderWithQuery(<ProfileScreen />);

    expect(await screen.findByText('Sounds this week')).toBeOnTheScreen();
    // r: 80% now, 50% the week before.
    expect(screen.getByText('as in "rabbit"')).toBeOnTheScreen();
    expect(screen.getByText('80%')).toBeOnTheScreen();
    expect(screen.getByText('8 of 10 right')).toBeOnTheScreen();
    expect(screen.getByText('+30% vs last week')).toBeOnTheScreen();
    // l: 50% now, 75% before.
    expect(screen.getByText('3 of 6 right')).toBeOnTheScreen();
    expect(screen.getByText('−25% vs last week')).toBeOnTheScreen();
    // sh: not tried this week, so it goes last with last week's share.
    expect(screen.getByText('Not practised this week, 80% before')).toBeOnTheScreen();

    const rows = screen.getAllByLabelText(/^(r|sh|l), /);
    expect(rows.map((row) => row.props.accessibilityLabel.split(',')[0])).toEqual(['r', 'l', 'sh']);
  });

  it('explains where sound results come from before there are any', async () => {
    await renderWithQuery(<ProfileScreen />);

    expect(await screen.findByText(/No tries with r, sh, l, s, th yet/)).toBeOnTheScreen();
  });

  it('names the sounds of the practice language before there are any results', async () => {
    signIn('RU');
    await renderWithQuery(<ProfileScreen />);

    // The test runs the English strings; the sounds follow the parent's language.
    expect(await screen.findByText(/No tries with р, л, с, ш, ч yet/)).toBeOnTheScreen();
  });

  it('hides the sounds card in languages without sound-by-sound scoring', async () => {
    signIn('JA');
    await renderWithQuery(<ProfileScreen />);

    expect(await screen.findByText('12')).toBeOnTheScreen();
    expect(screen.queryByText('Sounds this week')).not.toBeOnTheScreen();
  });

  it("saves the parent's new name", async () => {
    jest.mocked(usersApi.updateMe).mockResolvedValue(makeUser({ name: 'Dana' }));
    const user = userEvent.setup();
    await renderWithQuery(<ProfileScreen />);

    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeOnTheScreen();
    const field = screen.getByLabelText('Your name');
    await user.clear(field);
    await user.type(field, '  Dana ');
    await user.press(screen.getByRole('button', { name: 'Save' }));

    expect(firstPayload(jest.mocked(usersApi.updateMe))).toEqual({ name: 'Dana' });
    await waitFor(() => expect(useAuthStore.getState().user?.name).toBe('Dana'));
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeOnTheScreen();
  });

  it('switches the active child and loads their progress', async () => {
    const user = userEvent.setup();
    await renderWithQuery(<ProfileScreen />);

    const timur = await screen.findByRole('button', { name: /Timur/ });
    expect(screen.getByRole('button', { name: /Aru/ })).toBeSelected();
    expect(timur).not.toBeSelected();

    await user.press(timur);

    expect(useChildStore.getState().activeChildId).toBe('child-2');
    expect(await screen.findByText("Timur's progress")).toBeOnTheScreen();
    expect(progressApi.getSummary).toHaveBeenCalledWith('child-2');
  });

  it('opens the form for a new child', async () => {
    const user = userEvent.setup();
    await renderWithQuery(<ProfileScreen />);

    await user.press(screen.getByRole('button', { name: 'Add' }));
    expect(router.push).toHaveBeenCalledWith('/children/new');
  });

  it("changes the parent's language", async () => {
    jest.mocked(usersApi.updateMe).mockResolvedValue(makeUser({ language: 'RU' }));
    const user = userEvent.setup();
    await renderWithQuery(<ProfileScreen />);

    expect(screen.getByRole('button', { name: 'English' })).toBeSelected();
    await user.press(screen.getByRole('button', { name: 'Русский' }));

    expect(firstPayload(jest.mocked(usersApi.updateMe))).toEqual({ language: 'RU' });
    await waitFor(() => expect(useAuthStore.getState().user?.language).toBe('RU'));
  });

  it('logs out even when the server does not answer', async () => {
    jest.mocked(authApi.logout).mockRejectedValue(new Error('Network Error'));
    const user = userEvent.setup();
    await renderWithQuery(<ProfileScreen />);

    await user.press(screen.getByRole('button', { name: 'Log out' }));

    await waitFor(() => expect(useAuthStore.getState().accessToken).toBeNull());
    expect(authApi.logout).toHaveBeenCalled();
    expect(useAuthStore.getState().user).toBeNull();
    expect(useChildStore.getState().activeChildId).toBeNull();
  });
});
