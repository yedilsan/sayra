import { act, screen, userEvent } from '@testing-library/react-native';
import { requestRecordingPermissionsAsync, setAudioModeAsync } from 'expo-audio';
import { router, useLocalSearchParams } from 'expo-router';

import * as pronunciationApi from '@/api/pronunciation';
import PronunciationTypesScreen from '@/app/(tabs)/pronunciation';
import PronunciationSessionScreen from '@/app/(tabs)/pronunciation/session';
import SoundsScreen from '@/app/(tabs)/pronunciation/sounds';
import { getPronunciationItems } from '@/content/pronunciation-word-bank';
import { useChildStore } from '@/store/child-store';
import { renderWithQuery, resetStores, signIn } from '@/test-utils';
import type { PronunciationFeedback, PronunciationSession } from '@/types';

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
  router: { push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({})),
}));
jest.mock('@/api/pronunciation', () => ({
  analyzePronunciation: jest.fn(),
  getPronunciationWords: jest.fn(),
}));

/** What the backend sends back for one recording; aiFeedback is a JSON string. */
function sessionWith(feedback: Partial<PronunciationFeedback>, targetWord = 'ra'): PronunciationSession {
  return {
    id: 'session-1',
    childId: 'child-1',
    targetWord,
    targetLang: 'EN',
    audioUrl: 'https://audio.test/take.m4a',
    transcript: null,
    aiFeedback: JSON.stringify({ accuracy: 90, isCorrect: true, feedback: '', tips: '', ...feedback }),
    createdAt: '2026-12-16T10:00:00.000Z',
  };
}

/** The error axios gives for a 4xx answer with a `code` in its body. */
function apiError(code: string) {
  return Object.assign(new Error('Request failed'), { isAxiosError: true, response: { data: { code } } });
}

type User = ReturnType<typeof userEvent.setup>;

/** One full try: start recording, stop, wait for the result. */
async function recordOnce(user: User) {
  await user.press(screen.getByRole('button', { name: 'tap to record' }));
  await user.press(await screen.findByRole('button', { name: 'listening... tap to stop' }));
  await screen.findByRole('button', { name: 'Again' });
}

beforeEach(() => {
  jest.clearAllMocks();
  resetStores();
  signIn('EN');
  useChildStore.setState({ activeChildId: 'child-1' });
  mockRecorder.uri = 'file:///recordings/take.m4a';
  jest.mocked(requestRecordingPermissionsAsync).mockResolvedValue({ granted: true } as never);
  jest.mocked(useLocalSearchParams).mockReturnValue({ type: 'sounds', sound: 'r' });
  jest.mocked(pronunciationApi.analyzePronunciation).mockResolvedValue(sessionWith({}));
});

describe('pronunciation types screen', () => {
  it('in English sends "Sounds" to the sound picker and the rest to a session', async () => {
    const user = userEvent.setup();
    await renderWithQuery(<PronunciationTypesScreen />);

    expect(screen.getByText('One sound at a time: syllables, then words.')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Sounds' }));
    expect(router.push).toHaveBeenLastCalledWith('/pronunciation/sounds');

    await user.press(screen.getByRole('button', { name: 'Words' }));
    expect(router.push).toHaveBeenLastCalledWith('/pronunciation/session?type=words');

    await user.press(screen.getByRole('button', { name: 'Name the Picture' }));
    expect(router.push).toHaveBeenLastCalledWith('/pronunciation/session?type=picture');
  });

  it('in Russian also sends "Sounds" to the sound picker', async () => {
    signIn('RU');
    const user = userEvent.setup();
    await renderWithQuery(<PronunciationTypesScreen />);

    // The screen follows the parent's language, but the test runs the English strings.
    expect(screen.getByText('One sound at a time: syllables, then words.')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Sounds' }));
    expect(router.push).toHaveBeenCalledWith('/pronunciation/sounds');
  });
});

describe('sound picker', () => {
  it('lists the English sounds with example words and opens the chosen one', async () => {
    const user = userEvent.setup();
    await renderWithQuery(<SoundsScreen />);

    expect(screen.getByText('Choose a sound')).toBeOnTheScreen();
    for (const sound of ['r', 'sh', 'l', 's', 'th']) {
      expect(screen.getByRole('button', { name: sound })).toBeOnTheScreen();
    }
    expect(screen.getByText('ra · rabbit · car')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'sh' }));
    expect(router.push).toHaveBeenCalledWith('/pronunciation/session?type=sounds&sound=sh');
  });

  it('lists the Russian sounds without stress marks and opens the chosen one', async () => {
    signIn('RU');
    const user = userEvent.setup();
    await renderWithQuery(<SoundsScreen />);

    for (const sound of ['р', 'л', 'с', 'ш', 'ч']) {
      expect(screen.getByRole('button', { name: sound })).toBeOnTheScreen();
    }
    expect(screen.getByText('ра · рыба · топор')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'ш' }));
    expect(router.push).toHaveBeenCalledWith(
      `/pronunciation/session?type=sounds&sound=${encodeURIComponent('ш')}`,
    );
  });
});

describe('pronunciation session', () => {
  it('records a try, sends it for checking and shows the result', async () => {
    const user = userEvent.setup();
    await renderWithQuery(<PronunciationSessionScreen />);

    expect(screen.getByText('Sounds · r')).toBeOnTheScreen();
    expect(screen.getByText('Syllables')).toBeOnTheScreen();
    expect(screen.getByText('ra')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'tap to record' }));
    expect(setAudioModeAsync).toHaveBeenCalledWith({ playsInSilentMode: true, allowsRecording: true });
    expect(mockRecorder.prepareToRecordAsync).toHaveBeenCalled();
    expect(mockRecorder.record).toHaveBeenCalled();
    expect(pronunciationApi.analyzePronunciation).not.toHaveBeenCalled();

    await user.press(await screen.findByRole('button', { name: 'listening... tap to stop' }));

    expect(await screen.findByText('⭐ Great pronunciation!')).toBeOnTheScreen();
    expect(mockRecorder.stop).toHaveBeenCalled();
    expect(pronunciationApi.analyzePronunciation).toHaveBeenCalledWith({
      childId: 'child-1',
      targetWord: 'ra',
      language: 'EN',
      audioUri: 'file:///recordings/take.m4a',
      audioName: 'recording.m4a',
      audioMimeType: 'audio/m4a',
      targetSound: 'r',
    });
    expect(screen.getByLabelText('3/3')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('ro')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'tap to record' })).toBeOnTheScreen();
  });

  it('shows fewer stars for a weak try and lets the child say the same word again', async () => {
    jest
      .mocked(pronunciationApi.analyzePronunciation)
      .mockResolvedValue(sessionWith({ accuracy: 55, isCorrect: false }));
    const user = userEvent.setup();
    await renderWithQuery(<PronunciationSessionScreen />);

    await recordOnce(user);

    expect(screen.getByText("Good try — let's practice more")).toBeOnTheScreen();
    expect(screen.getByLabelText('1/3')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Again' }));
    expect(screen.getByText('ra')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'tap to record' })).toBeOnTheScreen();
  });

  it('gives two stars for a middling try', async () => {
    jest
      .mocked(pronunciationApi.analyzePronunciation)
      .mockResolvedValue(sessionWith({ accuracy: 70, isCorrect: true }));
    const user = userEvent.setup();
    await renderWithQuery(<PronunciationSessionScreen />);

    await recordOnce(user);

    expect(screen.getByLabelText('2/3')).toBeOnTheScreen();
  });

  it('asks for the microphone and does not record without it', async () => {
    jest.mocked(requestRecordingPermissionsAsync).mockResolvedValue({ granted: false } as never);
    const user = userEvent.setup();
    await renderWithQuery(<PronunciationSessionScreen />);

    await user.press(screen.getByRole('button', { name: 'tap to record' }));

    expect(await screen.findByText('Microphone permission is needed to record.')).toBeOnTheScreen();
    expect(mockRecorder.record).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'tap to record' })).toBeOnTheScreen();
  });

  it.each([
    ['NO_SPEECH', "I couldn't hear anything. Check the microphone and say the word again a bit louder."],
    ['AI_KEY_MISSING', "Pronunciation checks for this language aren't set up on the server yet."],
    ['SOMETHING_ELSE', "Couldn't check that recording. Please try again."],
  ])('explains a %s answer from the server and lets the child try again', async (code, message) => {
    jest.mocked(pronunciationApi.analyzePronunciation).mockRejectedValue(apiError(code));
    const user = userEvent.setup();
    await renderWithQuery(<PronunciationSessionScreen />);

    await user.press(screen.getByRole('button', { name: 'tap to record' }));
    await user.press(await screen.findByRole('button', { name: 'listening... tap to stop' }));

    expect(await screen.findByText(message)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'tap to record' })).toBeOnTheScreen();
  });

  it('does not send anything when no child is picked', async () => {
    useChildStore.setState({ activeChildId: null });
    const user = userEvent.setup();
    await renderWithQuery(<PronunciationSessionScreen />);

    await user.press(screen.getByRole('button', { name: 'tap to record' }));
    await user.press(await screen.findByRole('button', { name: 'listening... tap to stop' }));

    expect(await screen.findByText("Couldn't check that recording. Please try again.")).toBeOnTheScreen();
    expect(pronunciationApi.analyzePronunciation).not.toHaveBeenCalled();
  });

  it('goes through syllables and words of one sound and sums it up at the end', async () => {
    // r: 3 syllables, 2 words starting with r, one with r in the middle, one ending in r.
    const expected = [
      ['Syllables', 'ra', true],
      ['Syllables', 'ro', true],
      ['Syllables', 'ru', false],
      ['At the start of a word', 'rabbit', true],
      ['At the start of a word', 'rain', true],
      ['In the middle of a word', 'carrot', false],
      ['At the end of a word', 'car', true],
    ] as const;
    const user = userEvent.setup();
    await renderWithQuery(<PronunciationSessionScreen />);

    for (const [index, [step, word, isCorrect]] of expected.entries()) {
      expect(screen.getByText(step)).toBeOnTheScreen();
      expect(screen.getByText(word)).toBeOnTheScreen();
      jest
        .mocked(pronunciationApi.analyzePronunciation)
        .mockResolvedValueOnce(sessionWith({ accuracy: isCorrect ? 95 : 40, isCorrect }, word));

      await recordOnce(user);

      const isLast = index === expected.length - 1;
      await user.press(screen.getByRole('button', { name: isLast ? 'Finish' : 'Next' }));
    }

    expect(screen.getByText('You did it!')).toBeOnTheScreen();
    expect(screen.getByText('The "r" sound was clear in 5 of 7.')).toBeOnTheScreen();
    expect(screen.getByLabelText('2/3')).toBeOnTheScreen();
    const sentWords = jest
      .mocked(pronunciationApi.analyzePronunciation)
      .mock.calls.map(([payload]) => payload.targetWord);
    expect(sentWords).toEqual(expected.map(([, word]) => word));

    await user.press(screen.getByRole('button', { name: 'Another sound' }));
    expect(router.back).toHaveBeenCalled();

    await user.press(screen.getByRole('button', { name: 'Again' }));
    expect(screen.getByText('ra')).toBeOnTheScreen();
    expect(screen.queryByText('You did it!')).not.toBeOnTheScreen();
  });

  it('shows Russian words without the stress mark but sends it for checking', async () => {
    signIn('RU');
    jest.mocked(useLocalSearchParams).mockReturnValue({ type: 'sounds', sound: 'р' });
    const user = userEvent.setup();
    await renderWithQuery(<PronunciationSessionScreen />);

    expect(screen.getByText('Sounds · р')).toBeOnTheScreen();
    for (const syllable of ['ра', 'ро', 'ру']) {
      expect(screen.getByText(syllable)).toBeOnTheScreen();
      await recordOnce(user);
      await user.press(screen.getByRole('button', { name: 'Next' }));
    }
    expect(screen.getByText('At the start of a word')).toBeOnTheScreen();
    expect(screen.getByText('рыба')).toBeOnTheScreen();
    await recordOnce(user);

    const sent = jest.mocked(pronunciationApi.analyzePronunciation).mock.calls.map(([payload]) => [
      payload.targetWord,
      payload.language,
      payload.targetSound,
    ]);
    expect(sent).toEqual([
      ['ра', 'RU', 'р'],
      ['ро', 'RU', 'р'],
      ['ру', 'RU', 'р'],
      ['ры\u0301ба', 'RU', 'р'],
    ]);
  });

  it('practises English words picked by the server', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ type: 'words' });
    jest.mocked(pronunciationApi.getPronunciationWords).mockResolvedValue([
      { word: 'apple', imageUrl: 'https://img.test/apple.png' },
      { word: 'water', imageUrl: 'https://img.test/water.png' },
    ]);
    const user = userEvent.setup();
    await renderWithQuery(<PronunciationSessionScreen />);

    expect(await screen.findByText('apple')).toBeOnTheScreen();
    expect(screen.getByText('Words')).toBeOnTheScreen();
    expect(pronunciationApi.getPronunciationWords).toHaveBeenCalledWith('EN', 5);

    jest
      .mocked(pronunciationApi.analyzePronunciation)
      .mockResolvedValueOnce(sessionWith({}, 'apple'));
    await recordOnce(user);
    expect(jest.mocked(pronunciationApi.analyzePronunciation).mock.calls[0][0]).toMatchObject({
      targetWord: 'apple',
      targetSound: undefined,
    });

    await user.press(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('water')).toBeOnTheScreen();
  });

  it('stops after the last word and shows each word\'s score and the overall score', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ type: 'words' });
    const words = [
      ['apple', 95, true],
      ['water', 90, true],
      ['tree', 40, false],
      ['dog', 100, true],
      ['bird', 55, false],
    ] as const;
    jest
      .mocked(pronunciationApi.getPronunciationWords)
      .mockResolvedValue(words.map(([word]) => ({ word, imageUrl: '' })));
    const user = userEvent.setup();
    await renderWithQuery(<PronunciationSessionScreen />);
    expect(await screen.findByText('apple')).toBeOnTheScreen();

    for (const [index, [word, accuracy, isCorrect]] of words.entries()) {
      expect(screen.getByText(word)).toBeOnTheScreen();
      expect(screen.getByRole('progressbar')).toHaveAccessibilityValue({ min: 0, max: 5, now: index });
      jest
        .mocked(pronunciationApi.analyzePronunciation)
        .mockResolvedValueOnce(sessionWith({ accuracy, isCorrect }, word));
      await recordOnce(user);
      const isLast = index === words.length - 1;
      await user.press(screen.getByRole('button', { name: isLast ? 'Finish' : 'Next' }));
    }

    // No sixth word: the session ends with a summary instead of starting over.
    expect(pronunciationApi.analyzePronunciation).toHaveBeenCalledTimes(5);
    expect(screen.getByText('You did it!')).toBeOnTheScreen();
    expect(screen.getByText('Score: 76%')).toBeOnTheScreen();
    expect(screen.getByText('Clear in 3 of 5 words.')).toBeOnTheScreen();
    expect(screen.getByLabelText('2/3')).toBeOnTheScreen();
    for (const [word, accuracy] of words) {
      expect(screen.getByLabelText(`${word}: ${accuracy}%`)).toBeOnTheScreen();
    }
    expect(screen.queryByRole('button', { name: 'tap to record' })).not.toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Finish' }));
    expect(router.back).toHaveBeenCalled();

    await user.press(screen.getByRole('button', { name: 'Again' }));
    expect(screen.getByText('apple')).toBeOnTheScreen();
    expect(screen.queryByText('You did it!')).not.toBeOnTheScreen();
  });

  it('counts the last try of a word that was said again', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ type: 'words' });
    jest.mocked(pronunciationApi.getPronunciationWords).mockResolvedValue([{ word: 'apple', imageUrl: '' }]);
    const user = userEvent.setup();
    await renderWithQuery(<PronunciationSessionScreen />);
    expect(await screen.findByText('apple')).toBeOnTheScreen();

    jest
      .mocked(pronunciationApi.analyzePronunciation)
      .mockResolvedValueOnce(sessionWith({ accuracy: 30, isCorrect: false }, 'apple'))
      .mockResolvedValueOnce(sessionWith({ accuracy: 88, isCorrect: true }, 'apple'));
    await recordOnce(user);
    await user.press(screen.getByRole('button', { name: 'Again' }));
    await recordOnce(user);
    await user.press(screen.getByRole('button', { name: 'Finish' }));

    expect(screen.getByText('Score: 88%')).toBeOnTheScreen();
    expect(screen.getByText('Clear in 1 of 1 words.')).toBeOnTheScreen();
  });

  it('ends the picture practice after the last picture too', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ type: 'picture' });
    const user = userEvent.setup();
    await renderWithQuery(<PronunciationSessionScreen />);
    await act(async () => {});

    const pictures = getPronunciationItems('picture', 'EN');
    for (const [index] of pictures.entries()) {
      await recordOnce(user);
      const isLast = index === pictures.length - 1;
      await user.press(screen.getByRole('button', { name: isLast ? 'Finish' : 'Next' }));
    }

    expect(screen.getByText('You did it!')).toBeOnTheScreen();
    expect(screen.getByText(`Clear in ${pictures.length} of ${pictures.length} words.`)).toBeOnTheScreen();
    expect(pronunciationApi.analyzePronunciation).toHaveBeenCalledTimes(pictures.length);
  });

  it('falls back to the built-in words when the server has none', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ type: 'words' });
    jest.mocked(pronunciationApi.getPronunciationWords).mockResolvedValue([]);
    await renderWithQuery(<PronunciationSessionScreen />);

    const [firstBuiltIn] = getPronunciationItems('words', 'EN');
    expect(await screen.findByText(firstBuiltIn.word)).toBeOnTheScreen();
  });

  it('asks "what is this?" for the picture practice', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ type: 'picture' });
    await renderWithQuery(<PronunciationSessionScreen />);
    await act(async () => {});

    expect(screen.getByText('what is this?')).toBeOnTheScreen();
    expect(screen.getByText('Name the Picture')).toBeOnTheScreen();
    expect(pronunciationApi.getPronunciationWords).not.toHaveBeenCalled();
  });
});
