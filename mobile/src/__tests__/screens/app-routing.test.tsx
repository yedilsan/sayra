import axios, { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { api } from '@/api/client';
import { useAuthStore } from '@/store/auth-store';
import { useLanguageStore } from '@/store/language-store';
import { makeUser, resetStores } from '@/test-utils';

jest.mock('@gorhom/bottom-sheet', () => require('@gorhom/bottom-sheet/mock'));
jest.mock('@/hooks/useSpeak', () => ({ useSpeak: () => ({ speak: jest.fn(), isSpeaking: false }) }));

/** The real app directory, so these tests use the same layouts and guards as the app. */
const appDir = 'src/app';

/** Every request (refresh included) gets the status that `respond` picks for its URL. */
let respond: (config: InternalAxiosRequestConfig) => { status: number; data?: unknown };
const requested: string[] = [];

const fakeAdapter: AxiosAdapter = async (config) => {
  requested.push(String(config.url));
  const { status, data = {} } = respond(config);
  const response = { data, status, statusText: '', headers: {}, config };
  if (status >= 400) {
    throw new AxiosError('Request failed', 'ERR_BAD_REQUEST', config, null, response);
  }
  return response;
};

const LOGIN_TITLE = 'Say Ra';

beforeEach(() => {
  resetStores();
  requested.length = 0;
  respond = () => ({ status: 200, data: [] });
  api.defaults.adapter = fakeAdapter;
  // The token refresh goes through plain axios, not the `api` instance.
  axios.defaults.adapter = fakeAdapter;
  useLanguageStore.setState({ preferredLang: 'EN' });
});

/** Types into a field and lets the screen re-render before the next step reads it. */
async function type(placeholder: string, text: string) {
  await act(async () => {
    fireEvent.changeText(screen.getByPlaceholderText(placeholder), text);
  });
}

async function press(element: Parameters<typeof fireEvent.press>[0]) {
  await act(async () => {
    fireEvent.press(element);
  });
}

async function fillLoginForm() {
  await type('name@example.com', 'parent@example.com');
  await type('••••••••', 'password123');
}

describe('App routing when signed out', () => {
  it('shows the login screen, not a blank page, when opened on a protected page', async () => {
    await renderRouter(appDir, { initialUrl: '/aac' });

    expect(await screen.findByText(LOGIN_TITLE)).toBeTruthy();
    expect(screen.getByPlaceholderText('name@example.com')).toBeTruthy();
  });

  it('signs out and shows the login screen when a saved session is no longer valid', async () => {
    respond = () => ({ status: 401, data: { message: 'Unauthorized' } });
    useAuthStore.setState({ user: makeUser(), accessToken: 'old-access', refreshToken: 'old-refresh' });

    await renderRouter(appDir, { initialUrl: '/aac' });

    expect(await screen.findByText(LOGIN_TITLE)).toBeTruthy();
    expect(requested).toEqual(expect.arrayContaining(['/children', expect.stringMatching(/\/auth\/refresh$/)]));
    expect(useAuthStore.getState()).toMatchObject({ user: null, accessToken: null, refreshToken: null });
  });

  it('shows a message on the form when the password is wrong', async () => {
    respond = () => ({ status: 401, data: { message: 'Invalid credentials' } });
    await renderRouter(appDir, { initialUrl: '/login' });
    await screen.findByText(LOGIN_TITLE);

    await fillLoginForm();
    await press(screen.getAllByText('Log in').at(-1)!);

    expect(await screen.findByText('Incorrect email or password')).toBeTruthy();
    expect(screen.getByText(LOGIN_TITLE)).toBeTruthy();
    expect(useAuthStore.getState().accessToken).toBeNull();
  });

  it('shows a message on the form when the email is already registered', async () => {
    respond = () => ({ status: 409, data: { message: 'Email already registered' } });
    await renderRouter(appDir, { initialUrl: '/login' });
    await screen.findByText(LOGIN_TITLE);

    await press(screen.getAllByText('Sign up')[0]);
    await type('Parent name', 'Aigerim');
    await fillLoginForm();
    await press(screen.getByText('Create account'));

    expect(
      await screen.findByText('This email is already registered. Try logging in instead.'),
    ).toBeTruthy();
    expect(screen.getByText(LOGIN_TITLE)).toBeTruthy();
  });
});

describe('App routing when signed in', () => {
  it('sends a parent with no children from the login URL to Add Child, not a blank page', async () => {
    useAuthStore.setState({ user: makeUser(), accessToken: 'access', refreshToken: 'refresh' });

    await renderRouter(appDir, { initialUrl: '/login' });

    expect(await screen.findByText('Add your child')).toBeTruthy();
  });
});
