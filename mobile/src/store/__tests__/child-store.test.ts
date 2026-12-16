import AsyncStorage from '@react-native-async-storage/async-storage';

import { useChildStore } from '@/store/child-store';
import { useLanguageStore } from '@/store/language-store';

async function savedState(key: string) {
  const raw = await AsyncStorage.getItem(key);
  return raw ? JSON.parse(raw).state : null;
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('active child store', () => {
  it('saves the picked child, without the hydration flag', async () => {
    useChildStore.getState().setActiveChildId('child-7');
    expect(await savedState('sayra_active_child')).toEqual({ activeChildId: 'child-7' });
  });

  it('restores the picked child on the next app start', async () => {
    useChildStore.setState({ activeChildId: null, hasHydrated: false });
    await AsyncStorage.setItem(
      'sayra_active_child',
      JSON.stringify({ state: { activeChildId: 'child-7' }, version: 0 }),
    );

    await useChildStore.persist.rehydrate();

    expect(useChildStore.getState()).toMatchObject({ activeChildId: 'child-7', hasHydrated: true });
  });

  it('can clear the picked child', () => {
    useChildStore.getState().setActiveChildId('child-7');
    useChildStore.getState().setActiveChildId(null);
    expect(useChildStore.getState().activeChildId).toBeNull();
  });
});

describe('language store', () => {
  it('saves and restores the language picked before sign-up', async () => {
    useLanguageStore.getState().setPreferredLang('KZ');
    expect(await savedState('sayra_preferred_language')).toEqual({ preferredLang: 'KZ' });

    const saved = await AsyncStorage.getItem('sayra_preferred_language');
    useLanguageStore.setState({ preferredLang: null, hasHydrated: false });
    await AsyncStorage.setItem('sayra_preferred_language', saved as string);

    await useLanguageStore.persist.rehydrate();

    expect(useLanguageStore.getState()).toMatchObject({ preferredLang: 'KZ', hasHydrated: true });
  });
});
