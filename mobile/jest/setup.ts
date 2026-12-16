import mockAsyncStorage from '@react-native-async-storage/async-storage/jest/async-storage-mock';

import i18n from '@/i18n';

jest.mock('@react-native-async-storage/async-storage', () => mockAsyncStorage);

// The keychain is native-only; keep saved values in memory so persisted stores work.
jest.mock('expo-secure-store', () => {
  const saved = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (key: string) => saved.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      saved.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      saved.delete(key);
    }),
  };
});

// Real English strings, so tests read like what a parent sees on screen.
beforeAll(async () => {
  await i18n.changeLanguage('en');
});
