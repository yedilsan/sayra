import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { getSession, setSession } from '../api/client';
import { AuthProvider } from '../auth/AuthContext';

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderApp() {
  return render(
    <MemoryRouter initialEntries={['/users']}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  );
}

async function signIn(email: string) {
  await userEvent.type(screen.getByLabelText('Email'), email);
  await userEvent.type(screen.getByLabelText('Пароль'), 'password123');
  await userEvent.click(screen.getByRole('button', { name: 'Войти' }));
}

describe('sign in', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    setSession(null);
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
    setSession(null);
  });

  it('refuses a parent account and keeps no session', async () => {
    fetchMock
      .mockResolvedValueOnce(
        json(200, {
          user: { id: 'u2', email: 'mom@example.com', role: 'USER' },
          accessToken: 'a',
          refreshToken: 'r',
        }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 200 }));
    renderApp();

    await signIn('mom@example.com');

    expect(await screen.findByText('У этого аккаунта нет доступа к админке.')).toBeInTheDocument();
    expect(getSession()).toBeNull();
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/auth\/logout$/);
  });

  it('says so when the password is wrong', async () => {
    fetchMock.mockResolvedValueOnce(json(401, { message: 'Invalid credentials' }));
    renderApp();

    await signIn('admin@sayra.com');

    expect(await screen.findByText('Неверный email или пароль.')).toBeInTheDocument();
  });

  it('opens the panel for an admin', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/auth/login')) {
        return json(200, {
          user: { id: 'u1', email: 'admin@sayra.com', role: 'ADMIN' },
          accessToken: 'a',
          refreshToken: 'r',
        });
      }
      if (url.endsWith('/admin/stats')) {
        return json(200, { users: 2, children: 3, exerciseSessionsLastWeek: 7 });
      }
      return json(200, [
        {
          id: 'u2',
          email: 'mom@example.com',
          name: 'Асель',
          role: 'USER',
          language: 'KZ',
          createdAt: '2026-12-01T10:00:00Z',
          children: [],
        },
      ]);
    });
    renderApp();

    await signIn('admin@sayra.com');

    expect(await screen.findByText('Асель')).toBeInTheDocument();
    expect(screen.getByText('7')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Логопеды/ })).toBeInTheDocument();
  });
});
