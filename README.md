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

For English, Russian and Kazakh there is a second, local engine (opt-in): the [ZIPA](https://github.com/lingjzhu/zipa) phone recognizer hears the individual sounds, they are aligned with the word's expected sounds (CMUdict for English, the app's own word lists for Russian and Kazakh), and each sound is marked correct, substituted (e.g. /ɹ/ said as /w/) or missing. It runs on the CPU of the machine that runs the backend, with no paid API. See [Phone-level scoring](#phone-level-scoring-zipa-english-russian-kazakh).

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
- React Native + Expo (SDK 58)
- Expo Router for navigation
- Zustand (state) + TanStack Query (server state)
- i18next for interface localization
- expo-audio for recording and playback

**Admin Panel**
- React + Vite + TypeScript, React Router

---

## Project Structure

```
sayra/
├── backend/          NestJS API — auth, AAC, exercises, pronunciation, AI, progress
│   ├── prisma/       Schema, migrations, seed data
│   └── src/          Feature modules
├── phone-service/    Python service: ZIPA phone recognition + per-sound scoring
│   └── eval/         Accuracy check on speechocean762
├── mobile/           React Native app (Expo)
│   └── src/app/      Expo Router screens
└── admin/            React + Vite admin panel for content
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

# Optional. Without them the server still starts; only the features that
# need a missing key answer 503 (code AI_KEY_MISSING), and a warning is logged.
OPENAI_API_KEY=          # AAC TTS + Whisper scoring (languages not in PRONUNCIATION_ZIPA_LANGUAGES)
ANTHROPIC_API_KEY=       # AI assistant + Whisper scoring (languages not in PRONUNCIATION_ZIPA_LANGUAGES)

# Phone-level scoring (optional, see below). Comma-separated: EN, RU, KZ.
PRONUNCIATION_ZIPA_LANGUAGES=
PHONE_SERVICE_URL=http://127.0.0.1:8001
PHONE_SERVICE_AUTOSTART=true   # npm start also starts phone-service/.venv (false: run it yourself)

# Optional. Picture and video uploads from the admin panel. Without all three
# the server still starts, POST /admin/uploads answers 503 (code UPLOADS_DISABLED)
# and the panel asks for a link instead.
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

### Admin panel

```bash
cd admin
npm install
cp .env.example .env     # VITE_API_URL, http://localhost:3000 by default
npm run dev              # http://localhost:5173
```

Only accounts with the `ADMIN` role can sign in; a parent account is turned away.

**First admin.** `npx prisma db seed` creates `admin@sayra.com` with the password
`admin123`. Change it before the backend is reachable by anyone else:

```bash
node scripts/reset-password.js --email admin@sayra.com --password <new password>
```

To make an existing account an admin (or take the role back with `--revoke`):

```bash
cd backend
node scripts/make-admin.js --email you@example.com
```

The role is inside the access token, so sign in again after the change.

> Running `npx prisma db seed` again deletes and recreates the exercises, exercise
> types, AAC cards and specialists, so edits made in the panel are lost.

What the panel does:

| Section | |
|---|---|
| Specialists | Add, edit and delete the therapist directory, with photo, city, coordinates and specializations |
| Exercises | Edit texts in RU/KZ/JA/EN, media, difficulty and order; answer pictures for Listen & Point; exercise types |
| AAC cards | Edit words in four languages, pictures, category, order and the core-word flag; categories |
| Users | Read-only list of accounts and children, with session counts and a 7-day activity figure |

### Phone-level scoring (ZIPA: English, Russian, Kazakh)

`phone-service/` is a small FastAPI app. It takes the recording and the target word and
returns, sound by sound, what was expected and what was heard:

```json
{"word": "rabbit", "heard": ["w", "æ", "b", "ə", "t"], "score": 80.0, "isCorrect": false,
 "errors": [{"index": 0, "expected": "ɹ", "heard": "w", "type": "substituted"}],
 "feedback": "Nice try! The /ɹ/ sound came out like /w/.", "tips": "Pull your tongue back ..."}
```

How it works: audio (m4a from the phone, wav, webm) → 16 kHz mono → ZIPA-CR small
(64M parameters, ONNX, CC BY 4.0) → IPA symbols → aligned with the CMUdict pronunciation of the
word, allowing normal American variants (flap in "water", weak vowels, r-coloured vowels,
diphthongs written as two symbols). Single-sound targets (`r`, `sh`, `th`, ...) are supported.
Russian and Kazakh work the same way (see [Russian and Kazakh](#russian-and-kazakh) below);
Japanese answers `422 planned` for now. Each language is one module in
`phone-service/sayra_phones/languages/`.

**1. Install (once).** Python 3.11–3.13, works on CPU, about 300 MB on disk.

```bash
cd phone-service
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1     macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python scripts/download_assets.py          # ZIPA model from Hugging Face + CMUdict
```

`download_assets.py --precision int8` downloads a smaller, faster model (slightly less accurate).

**2. Run.** With `PRONUNCIATION_ZIPA_LANGUAGES` set (step 3), `npm start` / `npm run start:dev`
in `backend/` starts the phone service from `phone-service/.venv` too, in the same window
(its lines start with `[zipa]`), and Ctrl+C stops both. If one is already running on
`PHONE_SERVICE_URL`, it is reused. If `.venv` is missing, the backend still starts and prints how
to set it up. To keep running it yourself, set `PHONE_SERVICE_AUTOSTART=false` in `backend/.env`
(`PHONE_SERVICE_PYTHON` points it at another Python). By hand:

```bash
uvicorn app:app --host 127.0.0.1 --port 8001
```

`http://127.0.0.1:8001/health` should say `"status": "ok"`. Try it without the app:

```bash
curl -F "audio=@recording.m4a" -F "word=rabbit" -F "language=en" http://127.0.0.1:8001/analyze
```

**3. Switch the backend to it.** In `backend/.env` set `PRONUNCIATION_ZIPA_LANGUAGES=EN,RU,KZ`
(or only the languages you want) and restart the backend. Recordings in those languages now go to
the phone service; other languages still use Whisper + Claude. The response of `POST /pronunciation/analyze` keeps its shape: `aiFeedback`
still has `accuracy`, `isCorrect`, `feedback` and `tips`, plus new fields `engine`, `expected`,
`heard`, `errors` and `alignment`; `transcript` holds the heard sounds in IPA. If the phone
service is not running, the endpoint answers `503` instead of falling back to paid APIs.

**Practice words.** `GET /pronunciation/words?language=EN&count=5` gives random words taken from
the AAC cards: single words only (no phrases like "Thank you" or either/or cards like "Can/May"),
no pronouns (the list is `EXCLUDED_CARDS` in `backend/src/pronunciation/pronunciation-words.service.ts`).
For a language that goes to ZIPA, only words the phone service can score are kept
(`POST /lexicon/known` on the phone service checks them against its word lists). The app uses it
for English, Russian and Kazakh "Words" practice: 5 new random words each time the screen opens.
Picture and Japanese still use `mobile/src/content/pronunciation-word-bank.ts`.

**Sounds practice.** The child picks a sound (English r, sh, l, s, th; Russian р л с ш ч; Kazakh
р с ш л қ; Japanese ら さ か し) and climbs its ladder one step at a time: syllables ("ra", "ro",
"ru"), closed syllables in Russian and Kazakh ("ар", "ор", "ур"), the sound at the start of a word
("rabbit", "rain", "rose"), in the middle ("carrot") and at the end ("car"). Each step has three
items, and a practice run is 6 tries of the child's current step. A run passes with 5 of 6 right;
two passing runs in a row open the next step, and a run under half right goes one step back, as
speech therapists move a child through a sound. Past the last step the sound is mastered and a run
reviews two items of every step. The server keeps each child's step per sound and language
(`SoundLadder` table, `GET /progress/:childId/sound-ladder?language=RU` and
`POST /progress/:childId/sound-ladder` with `{language, sound, step, correct, total, steps}`; the
rule is in `backend/src/progress/sound-ladder.ts`). The sound picker shows each sound's step.
After pulling this change, run `npx prisma migrate deploy` in `backend` once to add the table.
The lists are in `mobile/src/content/sound-practice.ts`;
the syllables have their own small lexicon in `phone-service/sayra_phones/languages/en.py`
(`SYLLABLES`), because CMUdict lacks some of them. The app sends `targetSound=r` with each
recording, and only that sound is scored: the rest of the word may be said loosely, as when a
speech therapist checks one sound. `aiFeedback.target` says where the sound is in the word
(`start`, `middle`, `end`) and how many of its places were right. On the phone service it is the
optional `target` form field:

```bash
curl -F "audio=@recording.m4a" -F "word=carrot" -F "target=r" -F "language=en" http://127.0.0.1:8001/analyze
```

**Sound check.** The first tile on the Pronunciation screen is a short check: 4 words for each
sound of the language (the sound at the start, in the middle, at the end, and at the start once
more), taken in turn so one sound is not said many times in a row. At the end the app shows a sound
map: "Clear" with at least 3 of 4 right, "Not steady yet" with some right, "Not yet" with none,
and a "Practise" button for each sound that is not clear. For English and Russian the map also
says, from the child's age, whether a sound is still usual at that age or is usually clear by then
(English s 5, sh 5, l 5, r 6, th 7; Russian с 4, ш 5, ч 5, л 5, р 6). Kazakh and Japanese have no
checked age table yet, so their map has no age notes. The map always says it is a hint for
parents, not a diagnosis. The server keeps the checks (`SoundCheck` table,
`GET /progress/:childId/sound-checks?language=RU` returns the last 10, newest first;
`POST /progress/:childId/sound-checks` with `{language, results: [{sound, correct, total}]}`; the
level rule is in `backend/src/progress/sound-check.ts`). The list and the age table are in
`mobile/src/content/sound-check.ts`. After pulling this change, run `npx prisma migrate deploy` in
`backend` once to add the table.

**Today's lesson.** The first tile on the Pronunciation screen is a short daily lesson for one
sound. The app picks the sound: one the child has started on the ladder and not mastered (the
furthest along first), otherwise one the last sound check found "not steady yet", then "not yet",
otherwise the first sound not mastered; the parent can pick another. The lesson is a warm-up of 2
articulation exercises chosen for the sound (for r "Horse" and "Mushroom", for s "Fence" and
"Clock", for sh "Tube" and "Swing"; they also count toward the day's exercise goal), then 2 rounds
of 6 tries on the child's ladder step. Each round moves the ladder as in "Sounds", so round 2 can
be on the next step. At the end the app shows stars for the lesson and the days in a row, counted
in the phone's time zone. The server keeps each lesson (`DailyLesson` table,
`GET /progress/:childId/daily-lessons?language=RU` and `POST /progress/:childId/daily-lessons`
with `{language, sound, correct, total}`). The rules are in `mobile/src/content/daily-lesson.ts`.
A listening game will join the lesson once recorded word pairs are in. After pulling this change,
run `npx prisma migrate deploy` in `backend` once to add the table.

**The usual mistake.** Under each sound in the profile's "Sounds this week" card, the app names
the swap that keeps coming up, in plain words: "In 7 of 10 tries “s” sounded like “sh”", or that
the sound was left out. It shows only with at least 3 tries over the last two weeks and the same
swap in at least 2 of them and at least 30% of them. A tip that fits the swap goes with it (tongue
and lips, no diagnosis; a throat r gently suggests seeing a speech therapist), and "Warm up for
this sound" opens today's lesson on that sound (`/pronunciation/daily?sound=…`). The server adds
`heardInstead` (the 3 most common sounds heard instead, IPA, with counts) and `dropped` to each
entry of `soundProgress` in `GET /progress/:childId`, from the per-sound results of ZIPA (English,
Russian, Kazakh). The rules and tips are in `mobile/src/utils/sound-mistake.ts`. No migration.

**Weekly report.** "Report for a speech therapist" in the profile opens a report for the active
child over the last 7 days: "Today's lessons" done, and per sound the ladder step, how often it
came out right this week and the week before, the usual swap and the last sound check. "Send the
report" shares it as plain text (WhatsApp, Telegram, mail…) through the phone's share sheet, with a
note that these are the app's notes, not a diagnosis. It is built on the phone from data the app
already loads (`mobile/src/utils/parent-report.ts`); no backend change. Recordings are not part of
it yet.

**"It may be worth seeing a speech therapist".** A soft hint on the Pronunciation screen and in
the profile, only when the newest sound check and one at least a week before it both found a sound
not clear that most children of the child's age already say clearly (the age table of the sound
check; Kazakh and Japanese have no checked table yet, so they never get the hint). It names the
sounds, says it is not a diagnosis, and "Find a speech therapist" opens the Therapists tab. The rule
is `specialistHint` in `mobile/src/content/sound-check.ts`; no backend change.

**Ra as a coach.** After each try in a practice, Ra says one short line under the result: praise
(the lines take turns), a cheer when a word comes out right after a miss, a count every third right
try in a row, or after a miss what came out instead ("Oops, “r” sounded like “w”.") with one tip for
the tongue or lips, picked like the profile's mistake tips. After three misses in a row Ra suggests a
short rest. Only ready phrases in the four languages, no AI and no keys; Ra stays quiet during the
sound check. The rules are in `mobile/src/utils/ra-coach.ts`.

**Listen and pick.** A game for hearing sounds apart, before and alongside saying them. The adult
covers their mouth and says one word of a pair that differs by one sound ("крыса" or "крыша",
"rock" or "lock"); the child taps the picture. Eight words a game, every pair before any repeats;
the end shows each pair of sounds and which ones were mixed up. The parent's voice is the sound, so
there are no recordings and no keys. Word pairs for EN, RU, KZ and JA are in
`mobile/src/content/listening-game.ts`; no backend change.

#### Russian and Kazakh

Every word the app uses (AAC cards, "Words" and "Picture" lists) is in a word list:
`phone-service/sayra_phones/languages/data/ru_words.txt` (stress in capitals, `ракЕта`) and
`kk_words.txt`. Rules in `ru.py` and `kk.py` turn the spelling into IPA: for Russian soft
consonants, vowel reduction (молоко = məlɐˈko), voicing assimilation and final devoicing; for
Kazakh the letters ә ө ұ ү і ы қ ғ ң һ and the glides in и, у. Words the rules get wrong are
written out by hand in the same files, with extra accepted pronunciations where speech varies
(что = ʂto or ʂtə). A new word is one line in the list.

A word missing from the list still works: Kazakh words are read by the rules, Russian ones when
the stress is certain (one vowel, or ё). For any other new Russian card, write the stress mark in
the card text in the admin panel, `бараба́н` (U+0301 after the vowel); otherwise the card is left
out of "Words" practice.

ZIPA learnt Russian from CharsiuG2P's dictionary and Kazakh from Epitran's rules; the tests
check that every word, written the way ZIPA's training data writes it, scores as all correct.
What is judged loosely, on purpose:

- **Hard and soft consonants** (л/ль, р/рь) count as the same sound.
- **Unstressed Russian vowels** may be said as written or reduced (молоко as "о-о-о" is fine).
- **Kazakh ө, ү, ұ, у** are accepted for each other: ZIPA's training labels write ө and ү
  alike, so it cannot tell them apart. Kazakh consonants (қ/к, ғ/г, ң/н) are judged strictly.

The answer adds `letters` to each expected sound (`{"phone": "j", "letters": "я"}`), so the app
colours the written word sound by sound; feedback and tips are in Russian or Kazakh.
"Sounds" practice goes through the same steps as in English and sends `targetSound=р`. Its
Russian words not in the list carry the stress mark (`ры́ба`); the app, the saved word and the
feedback show them without it. Japanese "Sounds" has the same steps but is scored as whole words
(Whisper + Claude). `phone-service/tests/test_sound_practice.py` checks that every Russian and
Kazakh practice word (and English, when `models/cmudict.dict` is downloaded) can be read and has
its sound exactly once, and that each step has three items.

A silent recording is not scored. When the loudest 20 ms is quieter than about -50 dBFS (dead or
wrong microphone input), or ZIPA hears no vowel in a word, the phone service answers
`422 {"code": "no_speech"}`, the backend answers `422 {"code": "NO_SPEECH"}` and saves nothing,
and the app asks to check the microphone and say the word again.

**4. Measure accuracy on speechocean762.** speechocean762 is 5,000 English sentences, half of them
by children aged 5–15, with every sound scored by five experts (CC BY 4.0, about 1.2 GB).

```bash
git clone https://github.com/jimbozhang/speechocean762 ../../speechocean762
python eval/eval_speechocean762.py --data ../../speechocean762               # full test set, 2,500 sentences
python eval/eval_speechocean762.py --data ../../speechocean762 --limit 300   # quick check
python eval/eval_speechocean762.py --data ../../speechocean762 --oracle      # pipeline self-check, no model
```

It prints a table for all speakers, children and adults, and saves it to
`eval/results/*-report.md` with per-sentence details next to it. Numbers in the table:
precision and recall for finding sounds the experts marked wrong (average score below 1 of 2),
recall with heavy accent counted too, false alarms on sounds all experts called perfect, and the
correlation with expert scores (phone and sentence level).

**5. Pick the error threshold.** Plain decoding marks a sound wrong whenever ZIPA's top guess is
another sound, even when it was torn between the two, which gives many false alarms. The same run
prints a second table, "Error threshold": a sound counts as wrong only if ZIPA gave the expected
sound less than the threshold's probability. Lower thresholds find fewer mistakes but raise far
fewer false alarms. The script recommends the threshold with the best F1 for children among
those that flag at most 5% of their correctly said sounds (`--max-false-alarms 0.03` for a
stricter limit). To redo the tables from a saved run without the model:

```bash
python eval/eval_speechocean762.py --rescore eval/results/zipa-cr-small-500k-test-details.jsonl
```

The service uses `ZIPA_ERROR_THRESHOLD=0.01` by default, picked this way on the test set with
`zipa-cr-small-500k`:

| Children (speechocean762 test) | Every mismatch (1.0) | Threshold 0.01 |
|---|---|---|
| Correctly said sounds flagged as wrong | 21.3% | 4.6% |
| Real mistakes found | 84.8% | 41.7% |
| Flagged sounds that really were wrong | 9.3% | 17.0% |
| Sentence score vs experts (PCC) | 0.485 | 0.428 |

Mistakes are forgiven this way only when at least half of the word's sounds were heard right (extra heard sounds count against it)
as decoded. Otherwise the child most likely said another word: nothing is forgiven, and the
feedback says it sounded like a different word (the table above was measured before this rule). For Russian and Kazakh,
typical speech-therapy swaps (с as ш, р as л, қ as к...; `confusions` in `ru.py`, `kk.py`) are
forgiven only when ZIPA gave the expected sound at least 30 %. The same holds for a vowel
said as another one (стол as стул): Russian stressed vowels and all Kazakh vowels (`strict_vowels`);
unstressed Russian vowels stay loose.

Most flagged sounds are still not real mistakes, so the app should word per-sound feedback
softly ("let's practise /ɹ/ again"), not as a verdict. To use another value:

```bash
ZIPA_ERROR_THRESHOLD=1.0 uvicorn app:app --host 127.0.0.1 --port 8001
# Windows PowerShell: $env:ZIPA_ERROR_THRESHOLD="1.0"; uvicorn app:app --host 127.0.0.1 --port 8001
```

`/health` shows the threshold in use, and each sound in `alignment` reports `expectedProb` when
it was flagged.

**Tests:** `pip install -r requirements-dev.txt && python -m pytest tests` (no model needed).

Credits: ZIPA by Jian Zhu et al. (model CC BY 4.0, code MIT); CMUdict (Carnegie Mellon
University, BSD-style licence); speechocean762 by Zhang et al. (CC BY 4.0).

---

## API Overview

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout` |
| Users | `GET /users/me`, `PATCH /users/me` |
| Children | `GET/POST /children`, `GET/PATCH/DELETE /children/:id` |
| AAC | `GET /aac/categories`, `/aac/categories/:id/cards`, `/aac/core-cards`, `POST /aac/tts` |
| Exercises | `GET /exercises/types`, `/exercises`, `/exercises/:id`, `POST /exercises/:id/complete` |
| Pronunciation | `GET /pronunciation/words?language=EN&count=5`, `POST /pronunciation/analyze` |
| AI | `POST /ai/chat` |
| Specialists | `GET /specialists`, `/specialists/:id` |
| Progress | `GET /progress/:childId`, `/progress/:childId/sessions` |
| Admin | CRUD for AAC categories, cards, exercises, exercise types, specialists; `GET /admin/users`, `/admin/stats`; `POST /admin/uploads`, `GET /admin/uploads/status` (ADMIN role only) |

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
- [x] Admin panel for content management
- [ ] Video demonstrations for articulation and breathing exercises
- [ ] Phoneme-level pronunciation scoring (research track — see below); English with ZIPA is in `phone-service/`
- [ ] Docker setup and production deployment

### Research Direction

The current pronunciation pipeline compares Whisper transcription against a target word, which detects errors but cannot diagnose them — Whisper tends to auto-correct mispronunciations toward the nearest valid word. Proper **Mispronunciation Detection and Diagnosis (MDD)** requires phoneme-level analysis: identifying not just *that* a sound was wrong, but *how* (substitution, distortion, omission).

Planned approach: fine-tuning a self-supervised speech model (wav2vec2-XLSR-53 or HuBERT) on expert-annotated Kazakh child speech, with forced alignment for phoneme boundaries. Kazakh serves as a witness case for low-resource speech technology — a methodology transferable to any underrepresented language.

---

## Author

**Yedil Sanatov** — [github.com/yedilsan](https://github.com/yedilsan)

B.Sc. Software Engineering, Astana IT University
