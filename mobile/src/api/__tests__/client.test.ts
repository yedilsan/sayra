import axios, { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';

import { api } from '@/api/client';
import { useAuthStore } from '@/store/auth-store';
import { makeUser } from '@/test-utils';

/**
 * Stands in for the network: each request to the API goes through `respond`, which
 * returns the status for that request. 401 when the old token is sent, 200 otherwise.
 */
const seenAuthHeaders: (string | undefined)[] = [];
let respond: (config: InternalAxiosRequestConfig) => number;

const fakeAdapter: AxiosAdapter = async (config) => {
  const authorization = config.headers.get('Authorization') as string | undefined;
  seenAuthHeaders.push(authorization);
  const status = respond(config);
  const response = { data: { ok: status === 200 }, status, statusText: '', headers: {}, config };
  if (status >= 400) {
    throw new AxiosError('Request failed', 'ERR_BAD_REQUEST', config, null, response);
  }
  return response;
};

const refreshedUser = makeUser({ name: 'Refreshed' });

beforeEach(() => {
  api.defaults.adapter = fakeAdapter;
  seenAuthHeaders.length = 0;
  respond = (config) => (config.headers.get('Authorization') === 'Bearer old-access' ? 401 : 200);
  useAuthStore.setState({ user: makeUser(), accessToken: 'old-access', refreshToken: 'old-refresh' });
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('API client', () => {
  it('sends the access token with every request', async () => {
    respond = () => 200;
    await api.get('/children');
    expect(seenAuthHeaders).toEqual(['Bearer old-access']);
  });

  it('sends no token when signed out', async () => {
    respond = () => 200;
    useAuthStore.setState({ accessToken: null });
    await api.get('/aac/categories');
    expect(seenAuthHeaders).toEqual([undefined]);
  });

  it('refreshes an expired token once and repeats the request', async () => {
    const refresh = jest.spyOn(axios, 'post').mockResolvedValue({
      data: { user: refreshedUser, accessToken: 'new-access', refreshToken: 'new-refresh' },
    });

    const response = await api.get('/children');

    expect(response.status).toBe(200);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledWith(
      expect.stringMatching(/\/auth\/refresh$/),
      {},
      { headers: { Authorization: 'Bearer old-refresh' } },
    );
    expect(seenAuthHeaders).toEqual(['Bearer old-access', 'Bearer new-access']);
    expect(useAuthStore.getState()).toMatchObject({
      user: refreshedUser,
      accessToken: 'new-access',
      refreshToken: 'new-refresh',
    });
  });

  it('shares one refresh between requests that fail at the same time', async () => {
    const refresh = jest.spyOn(axios, 'post').mockResolvedValue({
      data: { user: refreshedUser, accessToken: 'new-access', refreshToken: 'new-refresh' },
    });

    await Promise.all([api.get('/children'), api.get('/aac/categories')]);

    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('signs out when the refresh fails', async () => {
    jest.spyOn(axios, 'post').mockRejectedValue(new Error('refresh expired'));

    await expect(api.get('/children')).rejects.toThrow('refresh expired');

    expect(useAuthStore.getState()).toMatchObject({ user: null, accessToken: null, refreshToken: null });
  });

  it('does not try to refresh for sign-in requests or other errors', async () => {
    const refresh = jest.spyOn(axios, 'post');

    await expect(api.post('/auth/login', {})).rejects.toMatchObject({ response: { status: 401 } });
    respond = () => 500;
    await expect(api.get('/children')).rejects.toMatchObject({ response: { status: 500 } });

    expect(refresh).not.toHaveBeenCalled();
    expect(useAuthStore.getState().accessToken).toBe('old-access');
  });

  it('gives up if the repeated request is refused again', async () => {
    respond = () => 401;
    const refresh = jest.spyOn(axios, 'post').mockResolvedValue({
      data: { user: refreshedUser, accessToken: 'new-access', refreshToken: 'new-refresh' },
    });

    await expect(api.get('/children')).rejects.toMatchObject({ response: { status: 401 } });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(seenAuthHeaders).toHaveLength(2);
  });
});
