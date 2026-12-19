import { screen, userEvent } from '@testing-library/react-native';

import ListenGameScreen from '@/app/(tabs)/pronunciation/listen';
import PronunciationTypesScreen from '@/app/(tabs)/pronunciation';
import { listenPairs } from '@/content/listening-game';
import { renderWithQuery, resetStores, signIn } from '@/test-utils';
import { router } from 'expo-router';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({})),
}));
jest.mock('@/api/progress', () => ({
  getSoundLadders: jest.fn(async () => []),
  getSoundChecks: jest.fn(async () => []),
  getDailyLessons: jest.fn(async () => []),
}));
jest.mock('@/api/children', () => ({ getChildren: jest.fn(async () => []) }));

/** The word the adult is asked to say, without the quote marks. */
function wordToSay() {
  const text = screen.getByText(/^«.+»$/).props.children as string[] | string;
  return (Array.isArray(text) ? text.join('') : text).replace(/[«»]/g, '');
}

/** The other word of the pair on screen. */
function otherWord(said: string) {
  const pair = listenPairs('EN').find((entry) => entry.words.some((word) => word.word === said));
  return pair!.words.find((word) => word.word !== said)!.word;
}

beforeEach(() => {
  jest.clearAllMocks();
  resetStores();
  signIn('EN');
});

describe('listen and pick', () => {
  it('is on the pronunciation screen', async () => {
    const user = userEvent.setup();
    await renderWithQuery(<PronunciationTypesScreen />);
    await user.press(screen.getByRole('button', { name: 'Listen and pick' }));
    expect(router.push).toHaveBeenCalledWith('/pronunciation/listen');
  });

  it('has the adult say a word, the child pick a picture, and sums up the sounds mixed up', async () => {
    const user = userEvent.setup();
    await renderWithQuery(<ListenGameScreen />);

    let missed = '';
    for (let index = 0; index < 8; index += 1) {
      expect(screen.getByText('For the adult')).toBeOnTheScreen();
      const said = wordToSay();
      await user.press(screen.getByRole('button', { name: 'I said it' }));
      expect(screen.getByText('Which one did you hear? Tap the picture!')).toBeOnTheScreen();

      if (index === 2) {
        missed = said;
        await user.press(screen.getByRole('button', { name: otherWord(said) }));
        expect(screen.getByText(`It was “${said}”. Listen again next time!`)).toBeOnTheScreen();
      } else {
        await user.press(screen.getByRole('button', { name: said }));
        expect(screen.getByText('Yes! You heard it right!')).toBeOnTheScreen();
      }
      await user.press(screen.getByRole('button', { name: index === 7 ? 'Finish' : 'Next' }));
    }

    expect(screen.getByText('Well listened!')).toBeOnTheScreen();
    expect(screen.getByText('Picked right: 7 of 8.')).toBeOnTheScreen();
    const contrast = listenPairs('EN').find((pair) => pair.words.some((word) => word.word === missed))!.contrast;
    expect(screen.getByText(new RegExp(`^Mixed up: ${contrast}\\.`))).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Play again' }));
    expect(screen.getByText('For the adult')).toBeOnTheScreen();
  });
});
