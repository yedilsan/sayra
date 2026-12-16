import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  getSession,
  request,
  SessionExpiredError,
  setSession,
} from '../api/client';

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const adminAuth = {
  user: { id: 'u1', email: 'admin@sayra.com', role: 'ADMIN' },
  accessToken: 'access-2',
  refreshToken: 'refresh-2',
};

describe('request', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    setSession({ accessToken: 'access-1', refreshToken: 'refresh-1', email: 'admin@sayra.com' });
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
    setSession(null);
  });

  it('refreshes the token once on 401 and repeats the request', async () => {
    fetchMock
      .mockResolvedValueOnce(json(401, { message: 'Unauthorized' }))
      .mockResolvedValueOnce(json(200, adminAuth))
      .mockResolvedValueOnce(json(200, [{ id: 's1' }]));

    await expect(request('/admin/specialists')).resolves.toEqual([{ id: 's1' }]);

    const [refreshUrl, refreshInit] = fetchMock.mock.calls[1];
    expect(refreshUrl).toMatch(/\/auth\/refresh$/);
    expect((refreshInit?.headers as Record<string, string>).Authorization).toBe(
      'Bearer refresh-1',
    );
    const [, retryInit] = fetchMock.mock.calls[2];
    expect((retryInit?.headers as Record<string, string>).Authorization).toBe(
      'Bearer access-2',
    );
    expect(getSession()?.accessToken).toBe('access-2');
  });

  it('drops the session when the refresh token is no longer accepted', async () => {
    fetchMock
      .mockResolvedValueOnce(json(401, { message: 'Unauthorized' }))
      .mockResolvedValueOnce(json(401, { message: 'Access denied' }));

    await expect(request('/admin/users')).rejects.toBeInstanceOf(SessionExpiredError);
    expect(getSession()).toBeNull();
  });

  it('drops the session when the account lost the admin role', async () => {
    fetchMock
      .mockResolvedValueOnce(json(401, {}))
      .mockResolvedValueOnce(json(200, { ...adminAuth, user: { ...adminAuth.user, role: 'USER' } }));

    await expect(request('/admin/users')).rejects.toBeInstanceOf(SessionExpiredError);
    expect(getSession()).toBeNull();
  });

  it('passes the server message and code on', async () => {
    fetchMock.mockResolvedValueOnce(
      json(503, { statusCode: 503, code: 'UPLOADS_DISABLED', message: 'off' }),
    );

    const error = await request('/admin/uploads', { method: 'POST' }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 503, code: 'UPLOADS_DISABLED' });
  });

  it('keeps validation messages as a list', async () => {
    fetchMock.mockResolvedValueOnce(
      json(400, { message: ['name must be longer', 'lat must not be greater than 90'] }),
    );

    const error = (await request('/admin/specialists', { method: 'POST', body: {} }).catch(
      (e: unknown) => e,
    )) as ApiError;
    expect(error.details).toEqual(['name must be longer', 'lat must not be greater than 90']);
  });

  it('returns nothing for 204', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(request('/admin/specialists/s1', { method: 'DELETE' })).resolves.toBeUndefined();
  });
});
