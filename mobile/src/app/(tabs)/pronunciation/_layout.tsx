import { Stack } from 'expo-router';

import { colors } from '@/theme';

export default function PronunciationLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="sounds" />
      <Stack.Screen name="daily" />
      <Stack.Screen name="session" />
      <Stack.Screen name="listen" />
    </Stack>
  );
}
