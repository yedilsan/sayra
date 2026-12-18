import { Lang } from '@prisma/client';

const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;

/**
 * Sounds whose progress the profile shows, per language, with the phones that make
 * them. English: CMUdict/ARPAbet, stress digits removed, same ids and phones as the
 * "Sounds" practice in phone-service (SOUND_TARGETS for PRACTICE_SOUNDS in languages/en.py).
 * Russian and Kazakh: phone-service IPA, hard and soft counted as one sound (as its
 * "Sounds" scoring does); ids are the letters the app sends (mobile content/sound-practice).
 * Languages missing here have no per-sound data yet (Whisper only scores whole words).
 */
export const TRACKED_SOUNDS: Partial<Record<Lang, Record<string, string[]>>> = {
  EN: {
    r: ['R'],
    sh: ['SH'],
    l: ['L'],
    s: ['S'],
    th: ['TH'],
  },
  RU: {
    р: ['r', 'rʲ'],
    л: ['l', 'lʲ'],
    с: ['s', 'sʲ'],
    ш: ['ʂ'],
    ч: ['tɕ'],
  },
  KZ: {
    р: ['r'],
    с: ['s'],
    ш: ['ʃ'],
    л: ['l'],
    қ: ['q'],
  },
};

export interface SoundWeek {
  /** Attempts where the sound came up (one per recording, even if the word has it twice). */
  attempts: number;
  /** Of those, attempts where every place of the sound was said right. */
  correct: number;
}

export interface SoundProgress {
  sound: string;
  language: Lang;
  /** The last 7 days, up to now. */
  thisWeek: SoundWeek;
  /** The 7 days before that. */
  lastWeek: SoundWeek;
}

export interface SoundProgressSession {
  aiFeedback: string | null;
  targetLang: Lang;
  createdAt: Date;
}

interface StoredAlignment {
  status?: unknown;
  expected?: unknown;
}

interface StoredTarget {
  sound?: unknown;
  correct?: unknown;
  total?: unknown;
}

interface StoredFeedback {
  alignment?: unknown;
  target?: StoredTarget | null;
}

/** Start of the window that the summary reads: two weeks back from `now`. */
export function soundProgressSince(now: Date): Date {
  return new Date(now.getTime() - 2 * WEEK_MS);
}

/** ARPAbet "AE1" -> "AE"; IPA phones (Russian, Kazakh) stay as they are. */
function stripStress(phone: string, language: Lang): string {
  const bare = phone.replace(/\d/g, '');
  return language === Lang.EN ? bare.toUpperCase() : bare;
}

/**
 * Which tracked sounds one recording tried, and whether each was said right.
 * Recordings scored on one sound ("Sounds" practice) count only that sound; whole-word
 * recordings count every tracked sound in the word. Recordings without per-sound data
 * (Whisper, broken JSON) give nothing.
 */
export function soundResults(
  aiFeedback: string | null,
  language: Lang,
): Map<string, boolean> {
  const results = new Map<string, boolean>();
  const sounds = TRACKED_SOUNDS[language];
  if (!aiFeedback || !sounds) {
    return results;
  }

  let parsed: StoredFeedback;
  try {
    parsed = JSON.parse(aiFeedback) as StoredFeedback;
  } catch {
    return results;
  }
  if (!parsed || typeof parsed !== 'object') {
    return results;
  }

  const target = parsed.target;
  if (target && typeof target === 'object') {
    const sound = typeof target.sound === 'string' ? target.sound : null;
    const total = typeof target.total === 'number' ? target.total : 0;
    const correct = typeof target.correct === 'number' ? target.correct : 0;
    if (sound && sounds[sound] && total > 0) {
      results.set(sound, correct >= total);
    }
    return results;
  }

  if (!Array.isArray(parsed.alignment)) {
    return results;
  }
  const soundOfPhone = new Map<string, string>();
  for (const [sound, phones] of Object.entries(sounds)) {
    phones.forEach((phone) => soundOfPhone.set(phone, sound));
  }
  for (const item of parsed.alignment as StoredAlignment[]) {
    if (!item || typeof item.expected !== 'string') {
      continue; // an extra sound the child added, not one of the word's sounds
    }
    const sound = soundOfPhone.get(stripStress(item.expected, language));
    if (!sound) {
      continue;
    }
    const right = item.status === 'correct';
    results.set(sound, (results.get(sound) ?? true) && right);
  }
  return results;
}

/**
 * Share of right attempts per sound for the last 7 days and the 7 days before.
 * Only sounds tried in one of the two weeks are returned, in the practice order.
 */
export function computeSoundProgress(
  sessions: SoundProgressSession[],
  now: Date,
): SoundProgress[] {
  const nowMs = now.getTime();
  const progress = new Map<string, SoundProgress>();

  for (const session of sessions) {
    const age = nowMs - session.createdAt.getTime();
    if (age < 0 || age >= 2 * WEEK_MS) {
      continue;
    }
    const week = age < WEEK_MS ? 'thisWeek' : 'lastWeek';
    soundResults(session.aiFeedback, session.targetLang).forEach(
      (right, sound) => {
        const key = `${session.targetLang}:${sound}`;
        let entry = progress.get(key);
        if (!entry) {
          entry = {
            sound,
            language: session.targetLang,
            thisWeek: { attempts: 0, correct: 0 },
            lastWeek: { attempts: 0, correct: 0 },
          };
          progress.set(key, entry);
        }
        entry[week].attempts += 1;
        if (right) {
          entry[week].correct += 1;
        }
      },
    );
  }

  const order = (entry: SoundProgress): number => {
    const languages = Object.keys(TRACKED_SOUNDS);
    const sounds = Object.keys(TRACKED_SOUNDS[entry.language] ?? {});
    return (
      languages.indexOf(entry.language) * 100 + sounds.indexOf(entry.sound)
    );
  };
  return [...progress.values()].sort((a, b) => order(a) - order(b));
}
