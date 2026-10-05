# Say Ra (セイ・ラ)

A multilingual speech therapy and AAC application for children aged 3–6, supporting **Russian, Kazakh, Japanese, and English**.

Say Ra combines an augmentative and alternative communication (AAC) board, structured speech exercises, AI-assisted pronunciation feedback, and a speech therapist directory — all in a single app a parent and child can use together at home.

---

## Why

Children with speech disorders need consistent daily practice, but access to speech therapists is limited and expensive — especially outside major cities. Existing AAC apps are overwhelmingly English-only; Kazakh is almost entirely unsupported in commercial speech technology.

Say Ra addresses both gaps: a working communication and practice tool for families, built from the ground up as multilingual rather than translated as an afterthought.

---

## Features

### AAC Board
- Sentence-building strip — tap tiles to compose a phrase, then speak it
- 50 core vocabulary words (the high-frequency words that make up most everyday speech) always accessible in a carousel
- 15 categories with 158 total cards — People, Food, Animals, Body, Clothes, Toys, House, Places, Actions, Feelings, Weather, Transport, Colors, Numbers, Time
- Text-to-speech in the child's selected language

### Exercises
Five exercise types, 50 exercises total, all content localized in four languages:

| Type | Description |
|---|---|
| Articulation | Tongue, lip, and cheek exercises to prepare the speech apparatus |
| Breathing | Speech breathing and exhale control |
| Listen & Point | Audio comprehension quiz — hear a word, pick the matching picture |
| Tongue Twisters | Short phrases for connected speech (language-authentic, not translated) |
| Rhythm & Syllables | Syllable structure practice with clapping patterns |

### Pronunciation Analysis
Three practice modes — individual sounds, whole words, and picture naming — all routed through a single analysis pipeline: OpenAI Whisper transcribes the recording, Claude compares it against the target and returns an accuracy score with actionable feedback.

### Additional
- **AI assistant** — a chat helper for parents, answering questions about speech disorders and home practice
- **Speech therapist directory** — searchable by name, specialization, and city
- **Progress tracking** — per-child session history and practice statistics
- **Multiple children per account** — add and switch between child profiles

---

## Tech Stack

**Backend**
- NestJS (TypeScript)
- PostgreSQL + Prisma ORM
- JWT authentication (access + refresh tokens, argon2 hashing)
- OpenAI API (TTS, Whisper), Anthropic Claude API
- Cloudinary for media storage
- Swagger / OpenAPI documentation

**Mobile**
- React Native + Expo (SDK 54)
- Expo Router for navigation
- Zustand (state) + TanStack Query (server state)
- i18next for interface localization
- expo-audio for recording and playback

**Admin Panel** *(planned)*
- React + Vite

---

## Project Structure

```
sayra/
├── backend/          NestJS API — auth, AAC, exercises, pronunciation, AI, progress
│   ├── prisma/       Schema, migrations, seed data
│   └── src/          Feature modules
├── mobile/           React Native app (Expo)
│   └── src/app/      Expo Router screens
└── admin/            React + Vite admin panel (planned)
```

---

## Getting Started

### Prerequisites
- Node.js 20+
- PostgreSQL 15+
- Expo Go app (for mobile testing)

### Backend

```bash
cd backend
npm install
cp .env.example .env     # fill in your credentials
npx prisma migrate dev
npx prisma db seed
npm run start:dev
```

API runs at `http://localhost:3000`, Swagger docs at `http://localhost:3000/api`.

### Environment Variables

```env
DATABASE_URL="postgresql://user:password@localhost:5432/sayra"

JWT_SECRET=
JWT_REFRESH_SECRET=
JWT_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

OPENAI_API_KEY=          # TTS + Whisper
ANTHROPIC_API_KEY=       # AI assistant + pronunciation analysis

CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=

PORT=3000
```

### Mobile

```bash
cd mobile
npm install
cp .env.example .env     # set EXPO_PUBLIC_API_URL to your machine's LAN IP
npx expo start
```

Scan the QR code with Expo Go. Note that `localhost` won't work from a phone — use your computer's local network IP (e.g. `http://192.168.1.5:3000`).

---

## API Overview

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout` |
| Users | `GET /users/me`, `PATCH /users/me` |
| Children | `GET/POST /children`, `GET/PATCH/DELETE /children/:id` |
| AAC | `GET /aac/categories`, `/aac/categories/:id/cards`, `/aac/core-cards`, `POST /aac/tts` |
| Exercises | `GET /exercises/types`, `/exercises`, `/exercises/:id`, `POST /exercises/:id/complete` |
| Pronunciation | `POST /pronunciation/analyze` |
| AI | `POST /ai/chat` |
| Specialists | `GET /specialists`, `/specialists/:id` |
| Progress | `GET /progress/:childId`, `/progress/:childId/sessions` |
| Admin | CRUD for AAC categories, cards, exercises, specialists (ADMIN role only) |

Full interactive documentation available at `/api` when the backend is running.

---

## Localization

Content and interface are localized separately:

- **Content** (AAC cards, exercise titles, categories) is stored per-language in the database — `textRu`, `textKz`, `textJa`, `textEn` — and served based on the user's language setting
- **Interface** (buttons, labels, errors) uses i18next translation files in the mobile app

Language is chosen on first launch and can be changed anytime from the profile screen. Tongue twisters are language-authentic rather than translated — each language uses its own culturally appropriate phrases targeting difficult sounds in that language.

---

## Roadmap

- [ ] ARASAAC pictograms replacing placeholder imagery
- [ ] Admin panel for content management
- [ ] Video demonstrations for articulation and breathing exercises
- [ ] Phoneme-level pronunciation scoring (research track — see below)
- [ ] Docker setup and production deployment

### Research Direction

The current pronunciation pipeline compares Whisper transcription against a target word, which detects errors but cannot diagnose them — Whisper tends to auto-correct mispronunciations toward the nearest valid word. Proper **Mispronunciation Detection and Diagnosis (MDD)** requires phoneme-level analysis: identifying not just *that* a sound was wrong, but *how* (substitution, distortion, omission).

Planned approach: fine-tuning a self-supervised speech model (wav2vec2-XLSR-53 or HuBERT) on expert-annotated Kazakh child speech, with forced alignment for phoneme boundaries. Kazakh serves as a witness case for low-resource speech technology — a methodology transferable to any underrepresented language.

---

## Author

**Yedil Sanatov** — [github.com/yedilsan](https://github.com/yedilsan)

B.Sc. Software Engineering, Astana IT University
