import type { AuthResponse } from './types';

const STORAGE_KEY = 'sayra-admin-session';

export const API_URL = (
  import.meta.env.VITE_API_URL ?? 'http://localhost:3000'
).replace(/\/$/, '');

export interface Session {
  accessToken: string;
  refreshToken: string;
  email: string;
}

/** An answer from the API that wasn't 2xx, with the server's message and code. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
    readonly details: string[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Thrown when the session can't be refreshed: the panel goes back to sign in. */
export class SessionExpiredError extends ApiError {
  constructor() {
    super(401, 'Session expired');
    this.name = 'SessionExpiredError';
  }
}

type Listener = (session: Session | null, reason?: 'expired') => void;

let session: Session | null = readStoredSession();
const listeners = new Set<Listener>();
let refreshing: Promise<Session> | null = null;

function readStoredSession(): Session | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

export function getSession() {
  return session;
}

export function setSession(next: Session | null, reason?: 'expired') {
  session = next;
  if (next) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } else {
    localStorage.removeItem(STORAGE_KEY);
  }
  listeners.forEach((listener) => listener(next, reason));
}

export function onSessionChange(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

async function readError(response: Response): Promise<ApiError> {
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // Not JSON: keep the status text.
  }
  const data = (body ?? {}) as {
    message?: string | string[];
    code?: string;
  };
  const details = Array.isArray(data.message) ? data.message : [];
  const message = Array.isArray(data.message)
    ? data.message.join('; ')
    : (data.message ?? response.statusText ?? 'Request failed');
  return new ApiError(response.status, message, data.code, details);
}

async function refreshSession(current: Session): Promise<Session> {
  const response = await fetch(`${API_URL}/auth/refresh`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${current.refreshToken}` },
  });
  if (!response.ok) {
    throw new SessionExpiredError();
  }
  const data = (await response.json()) as AuthResponse;
  if (data.user.role !== 'ADMIN') {
    throw new SessionExpiredError();
  }
  const next = {
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    email: data.user.email,
  };
  setSession(next);
  return next;
}

/** Shares one refresh between requests that hit 401 at the same time. */
function refreshOnce(current: Session) {
  refreshing ??= refreshSession(current).finally(() => {
    refreshing = null;
  });
  return refreshing;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Sign-in itself goes without a token. */
  anonymous?: boolean;
}

export async function request<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const send = (token?: string) => {
    const headers: Record<string, string> = {};
    let body: BodyInit | undefined;
    if (options.body instanceof FormData) {
      body = options.body;
    } else if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(options.body);
    }
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return fetch(`${API_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body,
    });
  };

  const current = options.anonymous ? null : session;
  let response = await send(current?.accessToken);

  if (response.status === 401 && current) {
    let next: Session;
    try {
      next = await refreshOnce(current);
    } catch (error) {
      setSession(null, 'expired');
      throw error instanceof SessionExpiredError
        ? error
        : new SessionExpiredError();
    }
    response = await send(next.accessToken);
    if (response.status === 401) {
      setSession(null, 'expired');
      throw new SessionExpiredError();
    }
  }

  if (!response.ok) {
    throw await readError(response);
  }
  if (response.status === 204) {
    return undefined as T;
  }
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}
