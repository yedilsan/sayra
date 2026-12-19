import { Lang } from '@prisma/client';

const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;
const HEARD_INSTEAD_LIMIT = 3;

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

/** What came out in place of the sound, over both weeks. */
export interface SoundSlip {
  /** The sound heard instead, in IPA ("w", "ʂ"), as the engine wrote it. */
  heard: string;
  /** Attempts where it was heard instead (once per attempt). */
  count: number;
}

export interface SoundProgress {
  sound: string;
  language: Lang;
  /** The last 7 days, up to now. */
  thisWeek: SoundWeek;
  /** The 7 days before that. */
  lastWeek: SoundWeek;
  /** The most common sounds heard instead, most frequent first (up to 3), both weeks. */
  heardInstead: SoundSlip[];
  /** Attempts, both weeks, where the sound was left out. */
  dropped: number;
}

export interface SoundProgressSession {
  aiFeedback: string | null;
  targetLang: Lang;
  createdAt: Date;
}

interface StoredAlignment {
  status?: unknown;
  expected?: unknown;
  heard?: unknown;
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

/** How a tracked sound went wrong in one recording: what was heard instead, or left out. */
export interface RecordingSlip {
  heard: Set<string>;
  dropped: boolean;
}

/**
 * For each tracked sound in one recording that was not said right: what was heard in its
 * place (IPA, once per recording) and whether it was left out. Recordings scored on one
 * sound only report that sound.
 */
export function soundSlips(
  aiFeedback: string | null,
  language: Lang,
): Map<string, RecordingSlip> {
  const slips = new Map<string, RecordingSlip>();
  const sounds = TRACKED_SOUNDS[language];
  if (!aiFeedback || !sounds) {
    return slips;
  }
  let parsed: StoredFeedback;
  try {
    parsed = JSON.parse(aiFeedback) as StoredFeedback;
  } catch {
    return slips;
  }
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !Array.isArray(parsed.alignment)
  ) {
    return slips;
  }
  const onlySound =
    parsed.target && typeof parsed.target.sound === 'string'
      ? parsed.target.sound
      : null;
  const soundOfPhone = new Map<string, string>();
  for (const [sound, phones] of Object.entries(sounds)) {
    phones.forEach((phone) => soundOfPhone.set(phone, sound));
  }
  for (const item of parsed.alignment as StoredAlignment[]) {
    if (!item || typeof item.expected !== 'string') {
      continue;
    }
    const sound = soundOfPhone.get(stripStress(item.expected, language));
    if (!sound || (onlySound && sound !== onlySound)) {
      continue;
    }
    if (item.status !== 'substituted' && item.status !== 'deleted') {
      continue;
    }
    const slip = slips.get(sound) ?? {
      heard: new Set<string>(),
      dropped: false,
    };
    if (item.status === 'deleted') {
      slip.dropped = true;
    } else if (typeof item.heard === 'string' && item.heard) {
      slip.heard.add(item.heard);
    }
    slips.set(sound, slip);
  }
  return slips;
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
  const heardCounts = new Map<SoundProgress, Map<string, number>>();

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
            heardInstead: [],
            dropped: 0,
          };
          progress.set(key, entry);
        }
        entry[week].attempts += 1;
        if (right) {
          entry[week].correct += 1;
        }
      },
    );
    soundSlips(session.aiFeedback, session.targetLang).forEach(
      (slip, sound) => {
        const entry = progress.get(`${session.targetLang}:${sound}`);
        if (!entry) {
          return;
        }
        if (slip.dropped) {
          entry.dropped += 1;
        }
        const counts = heardCounts.get(entry) ?? new Map<string, number>();
        slip.heard.forEach((heard) =>
          counts.set(heard, (counts.get(heard) ?? 0) + 1),
        );
        heardCounts.set(entry, counts);
      },
    );
  }

  heardCounts.forEach((counts, entry) => {
    entry.heardInstead = [...counts.entries()]
      .map(([heard, count]) => ({ heard, count }))
      .sort((a, b) => b.count - a.count || a.heard.localeCompare(b.heard))
      .slice(0, HEARD_INSTEAD_LIMIT);
  });

  const order = (entry: SoundProgress): number => {
    const languages = Object.keys(TRACKED_SOUNDS);
    const sounds = Object.keys(TRACKED_SOUNDS[entry.language] ?? {});
    return (
      languages.indexOf(entry.language) * 100 + sounds.indexOf(entry.sound)
    );
  };
  return [...progress.values()].sort((a, b) => order(a) - order(b));
}
