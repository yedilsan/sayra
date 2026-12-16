import { fireEvent, screen, userEvent, within } from '@testing-library/react-native';

import * as aacApi from '@/api/aac';
import AacScreen from '@/app/(tabs)/aac';
import { useSpeak } from '@/hooks/useSpeak';
import { makeAacCard, makeAacCategory, renderWithQuery, resetStores, signIn } from '@/test-utils';

jest.mock('@/api/aac', () => ({
  getCategories: jest.fn(),
  getCoreCards: jest.fn(),
  getCategoryCards: jest.fn(),
}));

jest.mock('@/hooks/useSpeak', () => ({ useSpeak: jest.fn() }));

const speak = jest.fn();

const coreCards = [
  makeAacCard('i', 'I', { textRu: 'я' }),
  makeAacCard('want', 'want', { textRu: 'хочу' }),
  makeAacCard('more', 'more', { textRu: 'ещё' }),
];
const categories = [makeAacCategory('food', 'Food', 'Еда'), makeAacCategory('toys', 'Toys', 'Игрушки')];
const foodCards = [
  makeAacCard('water', 'water', { categoryId: 'food', textRu: 'вода', isCore: false }),
  makeAacCard('apple', 'apple', { categoryId: 'food', textRu: 'яблоко', isCore: false }),
];

/** The carousel only draws tiles once it knows its height, as on a phone. */
async function layoutCarousel(height = 600) {
  await fireEvent(screen.getByTestId('aac-carousel'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 390, height } },
  });
}

async function renderBoard() {
  await renderWithQuery(<AacScreen />);
  await layoutCarousel();
  await screen.findByRole('button', { name: 'I' });
}

function sentenceStrip() {
  // The strip and the speak button share one card.
  return screen.getByRole('button', { name: 'speak sentence' }).parent as NonNullable<
    ReturnType<typeof screen.getByRole>['parent']
  >;
}

beforeEach(() => {
  resetStores();
  signIn('EN');
  speak.mockReset();
  jest.mocked(useSpeak).mockReturnValue({ speak, isSpeaking: false });
  jest.mocked(aacApi.getCategories).mockResolvedValue(categories);
  jest.mocked(aacApi.getCoreCards).mockResolvedValue(coreCards);
  jest.mocked(aacApi.getCategoryCards).mockResolvedValue(foodCards);
});

describe('AAC board', () => {
  it('starts with an empty sentence and the core words', async () => {
    await renderBoard();

    expect(screen.getByText('tap tiles to speak a sentence...')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'want' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'more' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Food' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'speak sentence' })).toBeDisabled();
  });

  it('builds a sentence from tapped tiles, in order, repeats allowed', async () => {
    const user = userEvent.setup();
    await renderBoard();

    await user.press(screen.getByRole('button', { name: 'I' }));
    await user.press(screen.getByRole('button', { name: 'want' }));
    await user.press(screen.getByRole('button', { name: 'more' }));
    await user.press(screen.getByRole('button', { name: 'more' }));

    expect(screen.queryByText('tap tiles to speak a sentence...')).not.toBeOnTheScreen();
    const strip = within(sentenceStrip());
    expect(strip.getAllByText(/^(I|want|more)$/).map((node) => node.props.children)).toEqual([
      'I',
      'want',
      'more',
      'more',
    ]);
    expect(screen.getByRole('button', { name: 'speak sentence' })).toBeEnabled();
  });

  it('speaks the whole sentence and clears the strip', async () => {
    const user = userEvent.setup();
    await renderBoard();

    await user.press(screen.getByRole('button', { name: 'I' }));
    await user.press(screen.getByRole('button', { name: 'want' }));
    await user.press(screen.getByRole('button', { name: 'speak sentence' }));

    expect(speak).toHaveBeenCalledWith('I want');
    expect(screen.getByText('tap tiles to speak a sentence...')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'speak sentence' })).toBeDisabled();
  });

  it('cannot speak again while a sentence is still playing', async () => {
    jest.mocked(useSpeak).mockReturnValue({ speak, isSpeaking: true });
    const user = userEvent.setup();
    await renderBoard();

    await user.press(screen.getByRole('button', { name: 'I' }));

    expect(screen.getByRole('button', { name: 'speak sentence' })).toBeDisabled();
  });

  it('shows a category’s words, and the core words again on a second tap', async () => {
    const user = userEvent.setup();
    await renderBoard();

    await user.press(screen.getByRole('button', { name: 'Food' }));

    expect(await screen.findByRole('button', { name: 'water' })).toBeOnTheScreen();
    expect(aacApi.getCategoryCards).toHaveBeenCalledWith('food');
    expect(screen.queryByRole('button', { name: 'want' })).not.toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Food' })).toBeSelected();

    await user.press(screen.getByRole('button', { name: 'Food' }));

    expect(await screen.findByRole('button', { name: 'want' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'water' })).not.toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Food' })).not.toBeSelected();
  });

  it('keeps the sentence when switching categories', async () => {
    const user = userEvent.setup();
    await renderBoard();

    await user.press(screen.getByRole('button', { name: 'I' }));
    await user.press(screen.getByRole('button', { name: 'want' }));
    await user.press(screen.getByRole('button', { name: 'Food' }));
    await user.press(await screen.findByRole('button', { name: 'water' }));
    await user.press(screen.getByRole('button', { name: 'speak sentence' }));

    expect(speak).toHaveBeenCalledWith('I want water');
  });

  it('shows words in the parent’s language', async () => {
    signIn('RU');
    const user = userEvent.setup();
    await renderWithQuery(<AacScreen />);
    await layoutCarousel();

    await user.press(await screen.findByRole('button', { name: 'я' }));
    await user.press(screen.getByRole('button', { name: 'хочу' }));
    await user.press(screen.getByRole('button', { name: 'Еда' }));
    await user.press(await screen.findByRole('button', { name: 'вода' }));
    await user.press(screen.getByRole('button', { name: 'speak sentence' }));

    expect(speak).toHaveBeenCalledWith('я хочу вода');
  });

  it('keeps every tile reachable on a short screen', async () => {
    const manyCards = Array.from({ length: 9 }, (_, i) => makeAacCard(`w${i}`, `word ${i}`));
    jest.mocked(aacApi.getCoreCards).mockResolvedValue(manyCards);
    await renderWithQuery(<AacScreen />);
    // Room for one row only: the nine tiles become nine columns.
    await layoutCarousel(200);

    for (const card of manyCards) {
      expect(await screen.findByRole('button', { name: card.textEn as string })).toBeOnTheScreen();
    }
  });
});
