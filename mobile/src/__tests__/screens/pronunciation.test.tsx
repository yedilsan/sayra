import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { requestRecordingPermissionsAsync, setAudioModeAsync } from 'expo-audio';
import { router, useLocalSearchParams } from 'expo-router';

import * as childrenApi from '@/api/children';
import * as progressApi from '@/api/progress';
import * as pronunciationApi from '@/api/pronunciation';
import PronunciationTypesScreen from '@/app/(tabs)/pronunciation';
import PronunciationSessionScreen from '@/app/(tabs)/pronunciation/session';
import SoundsScreen from '@/app/(tabs)/pronunciation/sounds';
import { getPronunciationItems } from '@/content/pronunciation-word-bank';
import { useChildStore } from '@/store/child-store';
import { makeChild, renderWithQuery, resetStores, signIn } from '@/test-utils';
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
jest.mock('@/api/progress', () => ({
  getSoundLadders: jest.fn(),
  recordSoundLadderRun: jest.fn(),
  getSoundChecks: jest.fn(),
  recordSoundCheck: jest.fn(),
  getDailyLessons: jest.fn(),
  recordDailyLesson: jest.fn(),
}));
jest.mock('@/api/children', () => ({ getChildren: jest.fn() }));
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

/** Opens a session and waits until the child's place on the sound's ladder is known. */
async function renderSession() {
  await renderWithQuery(<PronunciationSessionScreen />);
  await waitFor(() => expect(screen.queryByText('Loading...')).not.toBeOnTheScreen());
}

/** A 404 from a server that has no ladder yet. */
function notFound() {
  return Object.assign(new Error('Not found'), { isAxiosError: true, response: { status: 404, data: {} } });
}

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
  jest.mocked(progressApi.getSoundLadders).mockResolvedValue([]);
  jest.mocked(progressApi.getSoundChecks).mockResolvedValue([]);
  jest.mocked(progressApi.getDailyLessons).mockResolvedValue([]);
  jest.mocked(progressApi.recordSoundCheck).mockImplementation(async (_child, language, results) => ({
    id: 'check-1',
    language,
    results: results.map((entry) => ({ ...entry, level: 'clear' as const })),
    createdAt: '2026-12-18T10:00:00.000Z',
  }));
  jest.mocked(childrenApi.getChildren).mockResolvedValue([makeChild({ age: 4 })]);
  jest
    .mocked(progressApi.recordSoundLadderRun)
    .mockResolvedValue({ sound: 'r', step: 0, streak: 1, move: 'stay', passed: true });
});

describe('pronunciation types screen', () => {
  it('in English sends "Sounds" to the sound picker and the rest to a session', async () => {
    const user = userEvent.setup();
    await renderWithQuery(<PronunciationTypesScreen />);

    // The sound check comes first: 4 words for each of the 5 English sounds.
    expect(
      screen.getByText('20 words: see which sounds are clear and which to practise.'),
    ).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Sound check' }));
    expect(router.push).toHaveBeenLastCalledWith('/pronunciation/session?type=check');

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
    jest.mocked(progressApi.getSoundLadders).mockResolvedValue([
      { sound: 'r', step: 2, streak: 1 },
      { sound: 'sh', step: 4, streak: 0 },
    ]);
    const user = userEvent.setup();
    await renderWithQuery(<SoundsScreen />);

    expect(screen.getByText('Choose a sound')).toBeOnTheScreen();
    for (const sound of ['r', 'sh', 'l', 's', 'th']) {
      expect(screen.getByRole('button', { name: sound })).toBeOnTheScreen();
    }
    // Where the child is on each sound's ladder: r on step 3, sh mastered, the rest new.
    expect(await screen.findByText('ra · rabbit · car\nStep 3 of 4')).toBeOnTheScreen();
    expect(screen.getByText('sha · shoe · fish\nMastered')).toBeOnTheScreen();
    expect(screen.getByText('la · lion · ball\nStep 1 of 4')).toBeOnTheScreen();
    expect(progressApi.getSoundLadders).toHaveBeenCalledWith('child-1', 'EN');

    await user.press(screen.getByRole('button', { name: 'sh' }));
    expect(router.push).toHaveBeenCalledWith('/pronunciation/session?type=sounds&sound=sh');
  });

  it('lists the Russian sounds without stress marks and opens the chosen one', async () => {
    signIn('RU');
    // An older server without the ladder: the tiles just show their examples.
    jest.mocked(progressApi.getSoundLadders).mockRejectedValue(notFound());
    const user = userEvent.setup();
    await renderWithQuery(<SoundsScreen />);

    for (const sound of ['р', 'л', 'с', 'ш', 'ч']) {
      expect(screen.getByRole('button', { name: sound })).toBeOnTheScreen();
    }
    expect(await screen.findByText('ра · рыба · топор')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'ш' }));
    expect(router.push).toHaveBeenCalledWith(
      `/pronunciation/session?type=sounds&sound=${encodeURIComponent('ш')}`,
    );
  });
});

describe('pronunciation session', () => {
  it('records a try, sends it for checking and shows the result', async () => {
    const user = userEvent.setup();
    await renderSession();

    expect(screen.getByText('Sounds · r')).toBeOnTheScreen();
    expect(screen.getByText('Step 1 of 4')).toBeOnTheScreen();
    expect(screen.getByText('Syllables')).toBeOnTheScreen();
    expect(screen.getByText('ra')).toBeOnTheScreen();
    expect(progressApi.getSoundLadders).toHaveBeenCalledWith('child-1', 'EN');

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
    await renderSession();

    await recordOnce(user);

    expect(screen.getByText("Good try — let's practice more")).toBeOnTheScreen();
    expect(screen.getByLabelText('1/3')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Again' }));
    expect(screen.getByText('ra')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'tap to record' })).toBeOnTheScreen();
  });

  it('has Ra cheer, name the slip with a tip, and cheer the fix', async () => {
    const slip = {
      accuracy: 40,
      isCorrect: false,
      alignment: [
        { status: 'substituted' as const, expected: 'r', expectedIpa: 'ɹ', heard: 'w', index: 0 },
        { status: 'correct' as const, expected: 'a', expectedIpa: 'ɑ', heard: 'ɑ', index: 1 },
      ],
      target: { sound: 'r', ipa: 'ɹ', indices: [0], position: 'start' as const, correct: 0, total: 1 },
    };
    jest
      .mocked(pronunciationApi.analyzePronunciation)
      .mockResolvedValueOnce(sessionWith({}))
      .mockResolvedValueOnce(sessionWith(slip as Partial<PronunciationFeedback>))
      .mockResolvedValueOnce(sessionWith({}));
    const user = userEvent.setup();
    await renderSession();

    await recordOnce(user);
    expect(screen.getByText('Hooray, you did it!')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Next' }));
    await recordOnce(user);
    expect(screen.getByText('Oops, “r” sounded like “w”.')).toBeOnTheScreen();
    expect(screen.getByText('Keep your lips still and lift your tongue!')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Again' }));
    await recordOnce(user);
    expect(screen.getByText('There it is! See, you can do it!')).toBeOnTheScreen();
  });

  it('gives two stars for a middling try', async () => {
    jest
      .mocked(pronunciationApi.analyzePronunciation)
      .mockResolvedValue(sessionWith({ accuracy: 70, isCorrect: true }));
    const user = userEvent.setup();
    await renderSession();

    await recordOnce(user);

    expect(screen.getByLabelText('2/3')).toBeOnTheScreen();
  });

  it('asks for the microphone and does not record without it', async () => {
    jest.mocked(requestRecordingPermissionsAsync).mockResolvedValue({ granted: false } as never);
    const user = userEvent.setup();
    await renderSession();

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
    await renderSession();

    await user.press(screen.getByRole('button', { name: 'tap to record' }));
    await user.press(await screen.findByRole('button', { name: 'listening... tap to stop' }));

    expect(await screen.findByText(message)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'tap to record' })).toBeOnTheScreen();
  });

  it('does not send anything when no child is picked', async () => {
    useChildStore.setState({ activeChildId: null });
    const user = userEvent.setup();
    await renderSession();

    await user.press(screen.getByRole('button', { name: 'tap to record' }));
    await user.press(await screen.findByRole('button', { name: 'listening... tap to stop' }));

    expect(await screen.findByText("Couldn't check that recording. Please try again.")).toBeOnTheScreen();
    expect(pronunciationApi.analyzePronunciation).not.toHaveBeenCalled();
  });

  it('runs 6 tries on the child\'s ladder step and saves the run', async () => {
    // r on step 3 of 4 (in the middle of a word): 3 words, each said twice.
    jest.mocked(progressApi.getSoundLadders).mockResolvedValue([{ sound: 'r', step: 2, streak: 0 }]);
    jest
      .mocked(progressApi.recordSoundLadderRun)
      .mockResolvedValue({ sound: 'r', step: 2, streak: 1, move: 'stay', passed: true });
    const tries = [
      ['carrot', true],
      ['parrot', true],
      ['zebra', false],
      ['carrot', true],
      ['parrot', true],
      ['zebra', true],
    ] as const;
    const user = userEvent.setup();
    await renderSession();

    expect(screen.getByText('Step 3 of 4')).toBeOnTheScreen();
    for (const [index, [word, isCorrect]] of tries.entries()) {
      expect(screen.getByText('In the middle of a word')).toBeOnTheScreen();
      expect(screen.getByText(word)).toBeOnTheScreen();
      expect(screen.getByRole('progressbar')).toHaveAccessibilityValue({ min: 0, max: 6, now: index });
      jest
        .mocked(pronunciationApi.analyzePronunciation)
        .mockResolvedValueOnce(sessionWith({ accuracy: isCorrect ? 95 : 40, isCorrect }, word));
      await recordOnce(user);
      const isLast = index === tries.length - 1;
      await user.press(screen.getByRole('button', { name: isLast ? 'Finish' : 'Next' }));
    }

    expect(screen.getByText('You did it!')).toBeOnTheScreen();
    expect(screen.getByText('The "r" sound was clear in 5 of 6.')).toBeOnTheScreen();
    expect(
      await screen.findByText('5 of 6 or better! One more run like this and you move up.'),
    ).toBeOnTheScreen();
    expect(progressApi.recordSoundLadderRun).toHaveBeenCalledWith('child-1', {
      language: 'EN',
      sound: 'r',
      step: 2,
      correct: 5,
      total: 6,
      steps: 4,
    });

    await user.press(screen.getByRole('button', { name: 'Another sound' }));
    expect(router.back).toHaveBeenCalled();
  });

  it.each([
    [{ step: 1, move: 'up', passed: true }, 'New step: At the start of a word.', 'rabbit'],
    [{ step: 4, move: 'up', passed: true }, 'The "r" sound is mastered! Come back now and then to keep it.', 'ra'],
    [{ step: 0, move: 'down', passed: false }, "Let's go one step back, where it's easier: Syllables.", 'ra'],
    [
      { step: 0, move: 'stay', passed: false },
      "Let's practise this step some more. 5 of 6 twice in a row moves you up.",
      'ra',
    ],
  ] as const)('says where the ladder went (%o) and goes on from there', async (moved, message, nextWord) => {
    jest.mocked(progressApi.recordSoundLadderRun).mockResolvedValue({ sound: 'r', streak: 0, ...moved });
    const user = userEvent.setup();
    await renderSession();

    for (let index = 0; index < 6; index += 1) {
      await recordOnce(user);
      await user.press(screen.getByRole('button', { name: index === 5 ? 'Finish' : 'Next' }));
    }
    expect(await screen.findByText(message)).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Again' }));
    expect(screen.queryByText('You did it!')).not.toBeOnTheScreen();
    expect(screen.getByText(nextWord)).toBeOnTheScreen();
  });

  it('gives a mastered sound a review of every step', async () => {
    jest.mocked(progressApi.getSoundLadders).mockResolvedValue([{ sound: 'r', step: 4, streak: 0 }]);
    jest
      .mocked(progressApi.recordSoundLadderRun)
      .mockResolvedValue({ sound: 'r', step: 4, streak: 0, move: 'stay', passed: true });
    const user = userEvent.setup();
    await renderSession();

    expect(screen.getByText('Review')).toBeOnTheScreen();
    for (let index = 0; index < 8; index += 1) {
      await recordOnce(user);
      await user.press(screen.getByRole('button', { name: index === 7 ? 'Finish' : 'Next' }));
    }
    const sent = jest
      .mocked(pronunciationApi.analyzePronunciation)
      .mock.calls.map(([payload]) => payload.targetWord);
    expect(sent).toEqual(['ra', 'ro', 'rabbit', 'rain', 'carrot', 'parrot', 'car', 'star']);
    expect(await screen.findByText('Still clear. Nice work!')).toBeOnTheScreen();
    expect(progressApi.recordSoundLadderRun).toHaveBeenCalledWith(
      'child-1',
      expect.objectContaining({ step: 4, correct: 8, total: 8, steps: 4 }),
    );
  });

  it('starts at the first step and still sums up when the server has no ladder', async () => {
    jest.mocked(progressApi.getSoundLadders).mockRejectedValue(notFound());
    jest.mocked(progressApi.recordSoundLadderRun).mockRejectedValue(notFound());
    const user = userEvent.setup();
    await renderSession();

    expect(screen.getByText('Step 1 of 4')).toBeOnTheScreen();
    expect(screen.getByText('ra')).toBeOnTheScreen();
    for (let index = 0; index < 6; index += 1) {
      await recordOnce(user);
      await user.press(screen.getByRole('button', { name: index === 5 ? 'Finish' : 'Next' }));
    }
    expect(screen.getByText('The "r" sound was clear in 6 of 6.')).toBeOnTheScreen();
    await act(async () => {});
    expect(screen.queryByText(/step/i)).not.toBeOnTheScreen();
  });

  it('shows Russian words without the stress mark but sends it for checking', async () => {
    signIn('RU');
    jest.mocked(useLocalSearchParams).mockReturnValue({ type: 'sounds', sound: 'р' });
    // Russian has closed syllables ("ар") as step 2, so words at the start are step 3 of 5.
    jest.mocked(progressApi.getSoundLadders).mockResolvedValue([{ sound: 'р', step: 2, streak: 0 }]);
    const user = userEvent.setup();
    await renderSession();

    expect(screen.getByText('Sounds · р')).toBeOnTheScreen();
    expect(screen.getByText('Step 3 of 5')).toBeOnTheScreen();
    expect(screen.getByText('At the start of a word')).toBeOnTheScreen();
    for (const word of ['рыба', 'рука', 'рак']) {
      expect(screen.getByText(word)).toBeOnTheScreen();
      await recordOnce(user);
      await user.press(screen.getByRole('button', { name: 'Next' }));
    }

    const sent = jest.mocked(pronunciationApi.analyzePronunciation).mock.calls.map(([payload]) => [
      payload.targetWord,
      payload.language,
      payload.targetSound,
    ]);
    expect(sent).toEqual([
      ['ры\u0301ба', 'RU', 'р'],
      ['рука\u0301', 'RU', 'р'],
      ['рак', 'RU', 'р'],
    ]);
  });

  it('practises English words picked by the server', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ type: 'words' });
    jest.mocked(pronunciationApi.getPronunciationWords).mockResolvedValue([
      { word: 'apple', imageUrl: 'https://img.test/apple.png' },
      { word: 'water', imageUrl: 'https://img.test/water.png' },
    ]);
    const user = userEvent.setup();
    await renderSession();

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
    await renderSession();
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
    await renderSession();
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
    await renderSession();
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
    await renderSession();

    const [firstBuiltIn] = getPronunciationItems('words', 'EN');
    expect(await screen.findByText(firstBuiltIn.word)).toBeOnTheScreen();
  });

  it('asks "what is this?" for the picture practice', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ type: 'picture' });
    await renderSession();
    await act(async () => {});

    expect(screen.getByText('what is this?')).toBeOnTheScreen();
    expect(screen.getByText('Name the Picture')).toBeOnTheScreen();
    expect(pronunciationApi.getPronunciationWords).not.toHaveBeenCalled();
  });
});

describe('sound check', () => {
  // A check is 20 recordings, longer than one practice run.
  jest.setTimeout(30000);

  it('shows when the last check was', async () => {
    jest.mocked(progressApi.getSoundChecks).mockResolvedValue([
      { id: 'check-1', language: 'EN', results: [], createdAt: '2026-12-18T10:00:00.000Z' },
    ]);
    await renderWithQuery(<PronunciationTypesScreen />);

    expect(await screen.findByText(/^Last check: .+\. Tap to check again\.$/)).toBeOnTheScreen();
    expect(progressApi.getSoundChecks).toHaveBeenCalledWith('child-1', 'EN');
  });

  it('goes round the sounds, then shows the sound map with age notes and saves it', async () => {
    signIn('RU');
    jest.mocked(useLocalSearchParams).mockReturnValue({ type: 'check' });
    // р: all wrong, с: all right, ш: 2 of 4, л and ч: 3 of 4.
    const rightPerSound: Record<string, number> = { р: 0, с: 4, ш: 2, л: 3, ч: 3 };
    const said: Record<string, number> = {};
    jest.mocked(pronunciationApi.analyzePronunciation).mockImplementation(async (payload) => {
      const sound = payload.targetSound ?? '';
      said[sound] = (said[sound] ?? 0) + 1;
      const isCorrect = said[sound] <= rightPerSound[sound];
      return sessionWith({ accuracy: isCorrect ? 95 : 30, isCorrect }, payload.targetWord);
    });
    const user = userEvent.setup();
    await renderSession();

    expect(screen.getByText('Sound check')).toBeOnTheScreen();
    expect(screen.getByText('Say the word, and let the child say it after you.')).toBeOnTheScreen();
    expect(screen.getByText('рыба')).toBeOnTheScreen();
    for (let index = 0; index < 20; index += 1) {
      expect(screen.getByRole('progressbar')).toHaveAccessibilityValue({ min: 0, max: 20, now: index });
      await recordOnce(user);
      await user.press(screen.getByRole('button', { name: index === 19 ? 'Finish' : 'Next' }));
    }

    const sent = jest.mocked(pronunciationApi.analyzePronunciation).mock.calls.map(([payload]) => [
      payload.targetWord,
      payload.targetSound,
    ]);
    expect(sent.slice(0, 5)).toEqual([
      ['ры\u0301ба', 'р'],
      ['ла\u0301мпа', 'л'],
      ['сок', 'с'],
      ['ша\u0301пка', 'ш'],
      ['ча\u0301йник', 'ч'],
    ]);

    expect(screen.getByText('Sound map')).toBeOnTheScreen();
    expect(screen.getByLabelText('р: Not yet, 0 of 4')).toBeOnTheScreen();
    expect(screen.getByLabelText('с: Clear, 4 of 4')).toBeOnTheScreen();
    expect(screen.getByLabelText('ш: Not steady yet, 2 of 4')).toBeOnTheScreen();
    expect(screen.getByLabelText('л: Clear, 3 of 4')).toBeOnTheScreen();
    // The child is 4: р (by 6) and ш (by 5) are still usual at this age.
    expect(
      await screen.findAllByText(/^Still usual at this age: most children say it clearly by [56]\.$/),
    ).toHaveLength(2);
    expect(screen.getByText('This is a hint for parents, not a diagnosis.')).toBeOnTheScreen();

    await waitFor(() =>
      expect(progressApi.recordSoundCheck).toHaveBeenCalledWith('child-1', 'RU', [
        { sound: 'р', correct: 0, total: 4, level: 'notYet' },
        { sound: 'л', correct: 3, total: 4, level: 'clear' },
        { sound: 'с', correct: 4, total: 4, level: 'clear' },
        { sound: 'ш', correct: 2, total: 4, level: 'unstable' },
        { sound: 'ч', correct: 3, total: 4, level: 'clear' },
      ]),
    );

    await user.press(screen.getByRole('button', { name: 'Practise р' }));
    expect(router.push).toHaveBeenCalledWith(
      `/pronunciation/session?type=sounds&sound=${encodeURIComponent('р')}`,
    );
  });

  it('says when a sound is past the usual age, and has no age notes in Kazakh', async () => {
    jest.mocked(childrenApi.getChildren).mockResolvedValue([makeChild({ age: 7 })]);
    signIn('KZ');
    jest.mocked(useLocalSearchParams).mockReturnValue({ type: 'check' });
    jest
      .mocked(pronunciationApi.analyzePronunciation)
      .mockResolvedValue(sessionWith({ accuracy: 20, isCorrect: false }));
    const user = userEvent.setup();
    await renderSession();
    for (let index = 0; index < 20; index += 1) {
      await recordOnce(user);
      await user.press(screen.getByRole('button', { name: index === 19 ? 'Finish' : 'Next' }));
    }

    expect(screen.getByText('Sound map')).toBeOnTheScreen();
    expect(
      screen.getByText('There is no checked age table for this language yet, so the map has no age notes.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/most children say it clearly/)).not.toBeOnTheScreen();
  });

  it('notes a sound that is usually clear by this age', async () => {
    jest.mocked(childrenApi.getChildren).mockResolvedValue([makeChild({ age: 6 })]);
    jest.mocked(useLocalSearchParams).mockReturnValue({ type: 'check' });
    jest.mocked(pronunciationApi.analyzePronunciation).mockImplementation(async (payload) => {
      const isCorrect = payload.targetSound !== 's';
      return sessionWith({ accuracy: isCorrect ? 95 : 20, isCorrect }, payload.targetWord);
    });
    const user = userEvent.setup();
    await renderSession();
    for (let index = 0; index < 20; index += 1) {
      await recordOnce(user);
      await user.press(screen.getByRole('button', { name: index === 19 ? 'Finish' : 'Next' }));
    }

    expect(
      await screen.findByText('Most children say it clearly by 5. Worth practising.'),
    ).toBeOnTheScreen();
    expect(screen.getAllByRole('button', { name: /^Practise / })).toHaveLength(1);
  });
});
