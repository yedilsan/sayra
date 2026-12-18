import { screen, userEvent } from '@testing-library/react-native';
import { Share } from 'react-native';

import * as childrenApi from '@/api/children';
import * as progressApi from '@/api/progress';
import ParentReportScreen from '@/app/report';
import { useChildStore } from '@/store/child-store';
import { makeChild, renderWithQuery, resetStores, signIn } from '@/test-utils';
import type { ProgressSummary } from '@/types';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/api/children', () => ({ getChildren: jest.fn() }));
jest.mock('@/api/progress', () => ({
  getSummary: jest.fn(),
  getSessions: jest.fn(),
  getSoundLadders: jest.fn(),
  getSoundChecks: jest.fn(),
  getDailyLessons: jest.fn(),
}));

function daysAgo(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString();
}

const SUMMARY: ProgressSummary = {
  exercisesCompleted: 3,
  totalPracticeSeconds: 600,
  pronunciationAttempts: 14,
  averagePronunciationAccuracy: 60,
  soundProgress: [
    {
      sound: 'r',
      language: 'EN',
      thisWeek: { attempts: 10, correct: 4 },
      lastWeek: { attempts: 4, correct: 1 },
      heardInstead: [{ heard: 'w', count: 7 }],
      dropped: 0,
    },
  ],
};

beforeEach(() => {
  jest.clearAllMocks();
  resetStores();
  signIn('EN');
  useChildStore.setState({ activeChildId: 'child-1' });
  jest.mocked(childrenApi.getChildren).mockResolvedValue([makeChild({ name: 'Aru', age: 5 })]);
  jest.mocked(progressApi.getSummary).mockResolvedValue(SUMMARY);
  jest.mocked(progressApi.getSoundLadders).mockResolvedValue([{ sound: 'r', step: 1, streak: 1 }]);
  jest.mocked(progressApi.getSoundChecks).mockResolvedValue([
    {
      id: 'check-1',
      language: 'EN',
      createdAt: daysAgo(2),
      results: [{ sound: 'r', correct: 1, total: 4, level: 'unstable' }],
    },
  ]);
  jest.mocked(progressApi.getDailyLessons).mockResolvedValue([
    { id: 'l1', language: 'EN', sound: 'r', correct: 9, total: 12, createdAt: daysAgo(1) },
  ]);
});

describe('weekly report', () => {
  it('shows each sound: step, this week, the usual swap and the last check', async () => {
    await renderWithQuery(<ParentReportScreen />);

    expect(await screen.findByText('Sound “r”')).toBeOnTheScreen();
    expect(screen.getByText('Say Ra speech report: Aru, age 5')).toBeOnTheScreen();
    expect(screen.getByText("Today's lessons this week: 1, 9 of 12 right.")).toBeOnTheScreen();
    expect(screen.getByText('• Step 2 of 4: At the start of a word')).toBeOnTheScreen();
    expect(screen.getByText('• This week 4 of 10 right (40%), last week 25%')).toBeOnTheScreen();
    expect(
      screen.getByText('• Usual swap: in 7 of 14 tries “r” sounded like “w”'),
    ).toBeOnTheScreen();
    expect(screen.getByText(/Sound check: .*, 1 of 4/)).toBeOnTheScreen();
    expect(screen.getByText(/not a diagnosis/)).toBeOnTheScreen();
  });

  it('sends the same report as text', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    const user = userEvent.setup();
    await renderWithQuery(<ParentReportScreen />);
    await screen.findByText('Sound “r”');

    await user.press(screen.getByRole('button', { name: 'Send the report' }));
    const message = share.mock.calls[0][0].message as string;
    expect(message.split('\n')[0]).toBe('Say Ra speech report: Aru, age 5');
    expect(message).toContain('• Usual swap: in 7 of 14 tries “r” sounded like “w”');
    expect(message).toContain('not a diagnosis');
  });

  it('says where to start when there is nothing yet', async () => {
    jest.mocked(progressApi.getSummary).mockResolvedValue({ ...SUMMARY, soundProgress: [] });
    jest.mocked(progressApi.getSoundLadders).mockResolvedValue([]);
    jest.mocked(progressApi.getSoundChecks).mockResolvedValue([]);
    jest.mocked(progressApi.getDailyLessons).mockResolvedValue([]);
    await renderWithQuery(<ParentReportScreen />);
    expect(
      await screen.findByText("No sound data yet. Try the sound check or Today's lesson."),
    ).toBeOnTheScreen();
    expect(screen.getByText("No Today's lessons this week.")).toBeOnTheScreen();
  });
});
