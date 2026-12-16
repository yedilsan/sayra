import * as SecureStore from 'expo-secure-store';

import { useAuthStore } from '@/store/auth-store';
import { makeUser } from '@/test-utils';

const tokens = { accessToken: 'access-1', refreshToken: 'refresh-1' };

beforeEach(() => {
  useAuthStore.getState().clearSession();
  jest.mocked(SecureStore.setItemAsync).mockClear();
});

describe('auth store', () => {
  it('keeps the user and both tokens after sign-in', () => {
    const user = makeUser();
    useAuthStore.getState().setSession(user, tokens);
    expect(useAuthStore.getState()).toMatchObject({ user, ...tokens });
  });

  it('replaces only the tokens on refresh', () => {
    const user = makeUser();
    useAuthStore.getState().setSession(user, tokens);
    useAuthStore.getState().setTokens({ accessToken: 'access-2', refreshToken: 'refresh-2' });
    expect(useAuthStore.getState()).toMatchObject({
      user,
      accessToken: 'access-2',
      refreshToken: 'refresh-2',
    });
  });

  it('forgets everything on sign-out', () => {
    useAuthStore.getState().setSession(makeUser(), tokens);
    useAuthStore.getState().clearSession();
    expect(useAuthStore.getState()).toMatchObject({ user: null, accessToken: null, refreshToken: null });
  });

  it('saves the session to secure storage, without the hydration flag', () => {
    useAuthStore.getState().setSession(makeUser({ name: 'Yedil' }), tokens);

    const calls = jest.mocked(SecureStore.setItemAsync).mock.calls;
    const [key, value] = calls[calls.length - 1];
    expect(key).toBe('sayra_auth_session');
    const saved = JSON.parse(value).state;
    expect(saved).toEqual({ user: expect.objectContaining({ name: 'Yedil' }), ...tokens });
    expect(saved).not.toHaveProperty('hasHydrated');
  });

  it('restores a saved session and marks itself hydrated', async () => {
    // A fresh app start: nothing in memory, the session from last time on disk.
    useAuthStore.setState({ user: null, accessToken: null, refreshToken: null, hasHydrated: false });
    const user = makeUser({ name: 'Restored' });
    await SecureStore.setItemAsync(
      'sayra_auth_session',
      JSON.stringify({ state: { user, ...tokens }, version: 0 }),
    );

    await useAuthStore.persist.rehydrate();

    expect(useAuthStore.getState()).toMatchObject({ user, ...tokens, hasHydrated: true });
  });
});
