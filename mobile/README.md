# Say Ra — mobile app

React Native (**Expo SDK 58**) app for Say Ra, a multilingual (RU/KZ/JA/EN) speech-therapy
app for children. Ported from the interactive HTML prototype in `design-reference/`,
wired to the NestJS API in `../backend`.

> On SDK 58 (RN 0.88, React 19.3). Expo Go from the App Store / Google Play runs only the
> newest SDK, so the app has to follow it to keep opening in Expo Go. Before moving to a new
> SDK, check that the store Expo Go supports it, then follow https://docs.expo.dev/workflow/upgrading-expo-sdk-walkthrough/.

## Setup

```bash
npm install
cp .env.example .env   # then point EXPO_PUBLIC_API_URL at your backend
npx expo start
```

`EXPO_PUBLIC_API_URL` must be reachable **from the device running the app**:

| Target              | Value                       |
| ------------------- | --------------------------- |
| Web / iOS simulator | `http://localhost:3000`     |
| Android emulator    | `http://10.0.2.2:3000`      |
| Physical device     | `http://<your-LAN-IP>:3000` |

The backend must be running (`cd ../backend && npm run start:dev`) and seeded
(`npx prisma db seed`).

**Tests:** `npm test` runs everything (Node 22.13 or newer):

- `npm run test:jest` — screens and app logic with [jest-expo](https://docs.expo.dev/develop/unit-testing/)
  and React Native Testing Library: the AAC board, exercise screens and the listen-and-point
  quiz, pronunciation practice (recording is mocked), the profile with sound progress, the Ra
  assistant, the stores, the API client's token refresh, text-to-speech playback and the utils.
  Tests sit next to the code in `__tests__/` folders; screen tests are in `src/__tests__/screens/`
  (not under `src/app/`, where every file becomes a route). Shared helpers are in `src/test-utils/`.
- `npm run test:node` — the pronunciation result logic (`src/utils/sound-breakdown.ts`,
  `src/utils/sound-progress.ts`) with Node's built-in test runner.

`npm run typecheck` runs `tsc --noEmit`.

## Building with EAS

Cloud builds go through [EAS Build](https://docs.expo.dev/build/introduction/). Profiles live
in `eas.json`:

| Profile      | Output                                     | Use                          |
| ------------ | ------------------------------------------ | ---------------------------- |
| `preview`    | Android `.apk`, internal distribution      | install on your own phone    |
| `production` | Android `.aab` / iOS store build           | Google Play / App Store      |

One-time setup (from `mobile/`):

```bash
npm install -g eas-cli
eas login
eas init          # creates the project in your Expo account and writes extra.eas.projectId to app.json
```

The `.env` file is not uploaded, so set the backend URL for the build in Expo instead:

```bash
eas env:set --environment preview --name EXPO_PUBLIC_API_URL --value http://<your-LAN-IP>:3000 --visibility plaintext
```

Then build and install:

```bash
eas build --platform android --profile preview
```

Non-production Android builds allow plain `http://` (see `plugins/with-cleartext-traffic.js`)
so the APK can reach a backend on your LAN. `production` keeps Android's default and needs
an `https://` backend.

## Structure

```
src/
  app/            expo-router routes
    (auth)/       login + signup
    (onboarding)/ add-child, who-is-practicing
    (tabs)/       aac, exercises, pronunciation, therapists, profile
  api/            axios client (auth header + 401 refresh retry) and per-domain modules
  components/     shared UI (Button, ListCard, AvatarCircle, sheets, …)
  content/        client-side content the backend doesn't serve
  hooks/          TanStack Query wrappers + shared screen logic
  i18n/           i18next setup + RU/KZ/JA/EN string catalogs
  store/          zustand: auth session (SecureStore), active child (AsyncStorage)
  theme/          design tokens taken from the prototype
  types/          client mirrors of the Prisma models
  utils/          localized-field picker, tint/avatar derivation, week bucketing
```

## Notes on behavior

- **Language** — `user.language` drives both the UI locale (i18next) and which
  `{field}{Lang}` column is read from API content. Changing it in Profile does both.
- **Auth** — access/refresh tokens are stored in the OS keychain via `expo-secure-store`
  on native; web falls back to AsyncStorage since SecureStore has no web implementation.
  A 401 triggers one refresh + retry, then forces logout.
- **Listen and Point** — each `Exercise` under the `listen-and-point` type is one quiz
  question (with `optionImages`), so the quiz runs them in `order` as a 10-question round.
- **Not implemented** (no backend support): therapist booking, password change, push
  notifications, and dark mode. The Settings toggles for notifications/theme are
  deliberate visual stubs.
- **Icons** — the prototype had no icon assets, so flat colored blocks
  (`IconPlaceholder`) stand in until real artwork is supplied.

## External API keys

TTS (`/aac/tts`) and pronunciation transcription need a working `OPENAI_API_KEY`, and the
AI assistant + pronunciation grading need a valid `ANTHROPIC_API_KEY` — both in the
**backend's** `.env`. Without them those three features return 500s from the server; the
app surfaces an error state rather than crashing.
