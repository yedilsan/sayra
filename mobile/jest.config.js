/** Component and logic tests. Run with `npm run test:jest` (or `npm test` for everything). */
module.exports = {
  preset: 'jest-expo',
  // Reanimated 4.7 / Worklets 0.13 (SDK 58) load their JS fallbacks in Jest through this resolver.
  resolver: 'react-native-reanimated/jest/resolver',
  setupFilesAfterEnv: ['<rootDir>/jest/setup.ts'],
  testMatch: ['<rootDir>/src/**/__tests__/**/*.test.{ts,tsx}'],
  moduleNameMapper: {
    '^@/assets/(.*)$': '<rootDir>/assets/$1',
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  // standard-navigation ships ESM only; expo-router's testing library (renderRouter) loads it.
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@sentry/react-native|native-base|react-native-svg|react-native-reanimated|react-native-worklets|standard-navigation)',
  ],
};
