import { render, screen, userEvent } from '@testing-library/react-native';

import * as aiApi from '@/api/ai';
import { FloatingAiButton } from '@/components/FloatingAiButton';
import { AiAssistantSheet } from '@/components/sheets/AiAssistantSheet';

jest.mock('@gorhom/bottom-sheet', () => require('@gorhom/bottom-sheet/mock'));
jest.mock('@/api/ai', () => ({ sendChatMessage: jest.fn() }));

function apiError(code: string) {
  return Object.assign(new Error('Request failed'), { isAxiosError: true, response: { data: { code } } });
}

/** A reply that waits until the test lets it through, to look at the "sending" state. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('AI assistant button', () => {
  it('opens the assistant', async () => {
    const onPress = jest.fn();
    const user = userEvent.setup();
    await render(<FloatingAiButton bottom={80} onPress={onPress} />);

    await user.press(screen.getByRole('button', { name: 'Open Ra assistant' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('AI assistant sheet', () => {
  it('greets the parent and only lets them send a real question', async () => {
    const user = userEvent.setup();
    await render(<AiAssistantSheet />);

    expect(screen.getByText("Hi, I'm Ra 👋")).toBeOnTheScreen();
    expect(screen.getByText(/Ask me anything about today's lesson/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();

    await user.type(screen.getByPlaceholderText('Ask Ra...'), '   ');
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
  });

  it("sends the question and shows Ra's answer", async () => {
    const reply = deferred<string>();
    jest.mocked(aiApi.sendChatMessage).mockReturnValue(reply.promise);
    const user = userEvent.setup();
    await render(<AiAssistantSheet />);

    const input = screen.getByPlaceholderText('Ask Ra...');
    await user.type(input, '  How do we practise r? ');
    await user.press(screen.getByRole('button', { name: 'Send' }));

    expect(aiApi.sendChatMessage).toHaveBeenCalledWith('How do we practise r?');
    expect(screen.getByText('How do we practise r?')).toBeOnTheScreen();
    expect(input).toHaveDisplayValue('');
    // While Ra thinks, a second question can't go out.
    await user.type(input, 'And sh?');
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();

    reply.resolve('Start with "ra", "ro", "ru" in front of a mirror.');

    expect(await screen.findByText('Start with "ra", "ro", "ru" in front of a mirror.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled();
  });

  it('keeps the whole conversation in order', async () => {
    jest
      .mocked(aiApi.sendChatMessage)
      .mockResolvedValueOnce('First answer')
      .mockResolvedValueOnce('Second answer');
    const user = userEvent.setup();
    await render(<AiAssistantSheet />);

    const input = screen.getByPlaceholderText('Ask Ra...');
    await user.type(input, 'First question');
    await user.press(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('First answer');
    await user.type(input, 'Second question');
    await user.press(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('Second answer');

    const texts = screen
      .getAllByText(/(question|answer)$/)
      .map((node) => node.props.children as string);
    expect(texts).toEqual(['First question', 'First answer', 'Second question', 'Second answer']);
  });

  it.each([
    ['AI_KEY_MISSING', "The assistant isn't set up on the server yet."],
    ['SOMETHING_ELSE', 'Something went wrong.'],
  ])('answers a %s error in the chat', async (code, message) => {
    jest.mocked(aiApi.sendChatMessage).mockRejectedValue(apiError(code));
    const user = userEvent.setup();
    await render(<AiAssistantSheet />);

    await user.type(screen.getByPlaceholderText('Ask Ra...'), 'Hello');
    await user.press(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByText(message)).toBeOnTheScreen();
    expect(screen.getByText('Hello')).toBeOnTheScreen();
  });
});
