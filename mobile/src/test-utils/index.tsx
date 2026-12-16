import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';

import { useAuthStore } from '@/store/auth-store';
import { useChildStore } from '@/store/child-store';
import type { AacCard, AacCategory, Child, Exercise, ExerciseType, Lang, User } from '@/types';

/** A fresh client per test: no retries (a failing query fails at once) and no shared cache. */
export function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      // Infinite gcTime: react-query sets no clean-up timer, so Jest can exit right away.
      mutations: { retry: false, gcTime: Infinity },
    },
  });
}

export function renderWithQuery(element: ReactElement, client = createTestQueryClient()) {
  function QueryProvider({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  }
  return render(element, { wrapper: QueryProvider });
}

export function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: 'user-1',
    email: 'parent@example.com',
    name: 'Parent',
    avatarUrl: null,
    role: 'USER',
    language: 'EN',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

/** Puts a signed-in parent in the auth store, which is what enables the data queries. */
export function signIn(language: Lang = 'EN') {
  useAuthStore.setState({
    user: makeUser({ language }),
    accessToken: 'access-token',
    refreshToken: 'refresh-token',
  });
}

export function resetStores() {
  useAuthStore.setState({ user: null, accessToken: null, refreshToken: null });
  useChildStore.setState({ activeChildId: null });
}

export function makeChild(overrides: Partial<Child> = {}): Child {
  return {
    id: 'child-1',
    parentId: 'user-1',
    name: 'Aru',
    age: 5,
    avatarUrl: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

export function makeAacCategory(id: string, nameEn: string, nameRu: string | null = null): AacCategory {
  return { id, imageUrl: `https://img.test/${id}.png`, order: 0, nameRu, nameKz: null, nameJa: null, nameEn };
}

export function makeAacCard(
  id: string,
  textEn: string,
  options: { categoryId?: string; textRu?: string | null; isCore?: boolean } = {},
): AacCard {
  return {
    id,
    categoryId: options.categoryId ?? 'core',
    imageUrl: `https://img.test/${id}.png`,
    order: 0,
    isCore: options.isCore ?? true,
    textRu: options.textRu ?? null,
    textKz: null,
    textJa: null,
    textEn,
  };
}

export function makeExerciseType(slug: string, nameEn: string, descriptionEn = ''): ExerciseType {
  return {
    id: `type-${slug}`,
    slug,
    icon: 'star',
    nameRu: null,
    nameKz: null,
    nameJa: null,
    nameEn,
    descriptionRu: null,
    descriptionKz: null,
    descriptionJa: null,
    descriptionEn,
  };
}

export function makeExercise(id: string, overrides: Partial<Exercise> = {}): Exercise {
  return {
    id,
    typeId: 'type-1',
    titleRu: null,
    titleKz: null,
    titleJa: null,
    titleEn: `Exercise ${id}`,
    descriptionRu: null,
    descriptionKz: null,
    descriptionJa: null,
    descriptionEn: null,
    instructionRu: null,
    instructionKz: null,
    instructionJa: null,
    instructionEn: null,
    mediaUrl: null,
    mediaType: 'IMAGE',
    durationSeconds: null,
    difficulty: 1,
    order: 0,
    optionImages: null,
    ...overrides,
  };
}
