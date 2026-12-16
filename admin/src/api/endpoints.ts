import { API_URL, request, setSession } from './client';
import type {
  AacCard,
  AacCategory,
  AdminUser,
  AuthResponse,
  Exercise,
  ExerciseType,
  Specialist,
  Stats,
  UploadedMedia,
} from './types';

/** Fields the server sets itself; the panel never sends them back. */
type Input<T> = Omit<T, 'id' | '_count'>;

export class NotAdminError extends Error {
  constructor() {
    super('This account is not an admin');
    this.name = 'NotAdminError';
  }
}

export async function login(email: string, password: string) {
  const data = await request<AuthResponse>('/auth/login', {
    method: 'POST',
    body: { email, password },
    anonymous: true,
  });
  if (data.user.role !== 'ADMIN') {
    // Don't keep a session for a parent account; end it on the server too.
    await fetchLogout(data.accessToken);
    throw new NotAdminError();
  }
  setSession({
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    email: data.user.email,
  });
  return data.user;
}

async function fetchLogout(accessToken: string) {
  try {
    await fetch(`${API_URL}/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  } catch {
    // The session simply isn't stored; nothing else to undo.
  }
}

export async function logout() {
  try {
    await request('/auth/logout', { method: 'POST' });
  } catch {
    // Signing out locally is what matters.
  }
  setSession(null);
}

function crud<T extends { id: string }>(path: string) {
  return {
    list: (query = '') => request<T[]>(`/admin/${path}${query}`),
    create: (data: Partial<Input<T>>) =>
      request<T>(`/admin/${path}`, { method: 'POST', body: data }),
    update: (id: string, data: Partial<Input<T>>) =>
      request<T>(`/admin/${path}/${id}`, { method: 'PATCH', body: data }),
    remove: (id: string) =>
      request<void>(`/admin/${path}/${id}`, { method: 'DELETE' }),
  };
}

export const specialistsApi = crud<Specialist>('specialists');
export const exercisesApi = crud<Exercise>('exercises');
export const exerciseTypesApi = crud<ExerciseType>('exercise-types');
export const aacCategoriesApi = crud<AacCategory>('aac-categories');
export const aacCardsApi = crud<AacCard>('aac-cards');

export const usersApi = {
  list: () => request<AdminUser[]>('/admin/users'),
  stats: () => request<Stats>('/admin/stats'),
};

export const uploadsApi = {
  status: () => request<{ enabled: boolean }>('/admin/uploads/status'),
  upload: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<UploadedMedia>('/admin/uploads', {
      method: 'POST',
      body: form,
    });
  },
};
