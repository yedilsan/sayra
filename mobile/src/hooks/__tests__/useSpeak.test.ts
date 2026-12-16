import { act, renderHook } from '@testing-library/react-native';
import { createAudioPlayer } from 'expo-audio';

import { synthesizeSpeech } from '@/api/aac';
import { useSpeak } from '@/hooks/useSpeak';

jest.mock('@/api/aac', () => ({ synthesizeSpeech: jest.fn() }));

const writtenFiles: { uri: string; write: jest.Mock; delete: jest.Mock }[] = [];
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'file:///cache' },
  File: jest.fn().mockImplementation((dir: string, name: string) => {
    const file = { uri: `${dir}/${name}`, write: jest.fn(), delete: jest.fn() };
    writtenFiles.push(file);
    return file;
  }),
}));

type StatusListener = (status: { didJustFinish: boolean }) => void;
const players: { play: jest.Mock; remove: jest.Mock; finish: () => void; subscription: { remove: jest.Mock } }[] =
  [];
jest.mock('expo-audio', () => ({
  setAudioModeAsync: jest.fn(async () => undefined),
  createAudioPlayer: jest.fn(() => {
    let listener: StatusListener = () => undefined;
    const subscription = { remove: jest.fn() };
    const player = {
      play: jest.fn(),
      remove: jest.fn(),
      addListener: jest.fn((_event: string, callback: StatusListener) => {
        listener = callback;
        return subscription;
      }),
      finish: () => listener({ didJustFinish: true }),
      subscription,
    };
    players.push(player);
    return player;
  }),
}));

beforeEach(() => {
  writtenFiles.length = 0;
  players.length = 0;
  jest.mocked(synthesizeSpeech).mockReset();
  jest.mocked(createAudioPlayer).mockClear();
});

describe('useSpeak', () => {
  it('plays the spoken sentence and cleans up when it ends', async () => {
    jest.mocked(synthesizeSpeech).mockResolvedValue(new Uint8Array([1, 2, 3]).buffer);
    const { result } = await renderHook(() => useSpeak());

    await act(async () => {
      await result.current.speak('I want water');
    });

    expect(synthesizeSpeech).toHaveBeenCalledWith('I want water');
    expect(writtenFiles).toHaveLength(1);
    expect(writtenFiles[0].write).toHaveBeenCalledWith(new Uint8Array([1, 2, 3]));
    expect(createAudioPlayer).toHaveBeenCalledWith(writtenFiles[0].uri);
    expect(players[0].play).toHaveBeenCalled();
    expect(result.current.isSpeaking).toBe(true);

    await act(async () => {
      players[0].finish();
    });

    expect(result.current.isSpeaking).toBe(false);
    expect(players[0].remove).toHaveBeenCalled();
    expect(players[0].subscription.remove).toHaveBeenCalled();
    expect(writtenFiles[0].delete).toHaveBeenCalled();
  });

  it('does nothing for an empty sentence', async () => {
    const { result } = await renderHook(() => useSpeak());

    await act(async () => {
      await result.current.speak('   ');
    });

    expect(synthesizeSpeech).not.toHaveBeenCalled();
    expect(result.current.isSpeaking).toBe(false);
  });

  it('ignores a second tap while the first sentence is still playing', async () => {
    jest.mocked(synthesizeSpeech).mockResolvedValue(new ArrayBuffer(1));
    const { result } = await renderHook(() => useSpeak());

    await act(async () => {
      await result.current.speak('hello');
    });
    await act(async () => {
      await result.current.speak('hello again');
    });

    expect(synthesizeSpeech).toHaveBeenCalledTimes(1);
  });

  it('is ready to speak again after the server fails', async () => {
    jest.mocked(synthesizeSpeech).mockRejectedValueOnce(new Error('TTS is down'));
    const { result } = await renderHook(() => useSpeak());

    await act(async () => {
      await result.current.speak('hello');
    });

    expect(result.current.isSpeaking).toBe(false);
    expect(createAudioPlayer).not.toHaveBeenCalled();
  });
});
