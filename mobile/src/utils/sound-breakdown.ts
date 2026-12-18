/**
 * Turns the per-sound result from the pronunciation engine (ZIPA) into something a child
 * and a parent can read: the word split into letter groups, one group per sound, each
 * marked "clear" or "practise", plus readable letters for what was heard.
 *
 * For English the engine speaks ARPAbet ("R", "AE1") for the expected sounds and IPA
 * ("w", "tʃ") for what it heard. Neither means anything to a parent, so both are shown as
 * plain letters ("r", "w", "ch"). For Russian and Kazakh each expected sound comes with
 * the letters that spell it ("р", "я"), and heard IPA is shown in Cyrillic ("л").
 * Pure functions, no React, so they can be tested with `node --test`.
 */
import type { Lang, PronunciationFeedback } from '@/types';

export type SoundStatus = 'correct' | 'substituted' | 'deleted';

export interface WordSound {
  /** Position in the expected sounds. */
  index: number;
  /** Engine phone without stress, e.g. "R" or "AE". */
  phone: string;
  /** Readable letters for the sound, e.g. "r", "sh", "ee". */
  label: string;
  status: SoundStatus;
  /** What was heard in its place, as readable letters (null when nothing was heard). */
  heardLabel: string | null;
  /** This is the practice sound (only set when one sound is scored). */
  isTarget: boolean;
  /** Counts for the result: the practice sound, or every sound when the whole word is scored. */
  graded: boolean;
}

/** A piece of the written word and the sound(s) it spells. */
export interface WordChunk {
  text: string;
  soundIndices: number[];
}

export interface SoundBreakdown {
  sounds: WordSound[];
  chunks: WordChunk[];
  /** False when the spelling could not be matched to the sounds; chunks are then sound labels. */
  spelled: boolean;
  /** Sounds heard that match nothing in the word, as readable letters. */
  extra: string[];
  /** Everything heard, sound by sound, as readable letters. */
  heard: string[];
  /** The practice sound id ("r"), when only one sound is scored. */
  targetSound: string | null;
}

export type ChunkTone = 'clear' | 'practice' | 'neutral';

const PHONE_LABEL: Record<string, string> = {
  AA: 'ah', AE: 'a', AH: 'u', AO: 'aw', AW: 'ow', AY: 'i', B: 'b', CH: 'ch', D: 'd',
  DH: 'th', EH: 'e', ER: 'er', EY: 'ay', F: 'f', G: 'g', HH: 'h', IH: 'i', IY: 'ee',
  JH: 'j', K: 'k', L: 'l', M: 'm', N: 'n', NG: 'ng', OW: 'oh', OY: 'oy', P: 'p', R: 'r',
  S: 's', SH: 'sh', T: 't', TH: 'th', UH: 'oo', UW: 'oo', V: 'v', W: 'w', Y: 'y', Z: 'z',
  ZH: 'zh',
};

const VOWELS = new Set(['AA', 'AE', 'AH', 'AO', 'AW', 'AY', 'EH', 'ER', 'EY', 'IH', 'IY', 'OW', 'OY', 'UH', 'UW']);

export function stripStress(phone: string): string {
  return phone.replace(/\d/g, '').toUpperCase();
}

/** "R" -> "r", "AE1" -> "a". Unknown phones come back lower-cased. */
export function phoneLabel(phone: string): string {
  const base = stripStress(phone);
  return PHONE_LABEL[base] ?? base.toLowerCase();
}

// Longest first, so "tʃ" wins over "t".
const IPA_LABEL: [string, string][] = [
  ['tʃ', 'ch'], ['dʒ', 'j'], ['aɪ', 'i'], ['aʊ', 'ow'], ['ɔɪ', 'oy'], ['eɪ', 'ay'],
  ['oʊ', 'oh'], ['əʊ', 'oh'], ['ɪə', 'eer'], ['ʃ', 'sh'], ['ʒ', 'zh'], ['θ', 'th'],
  ['ð', 'th'], ['ŋ', 'ng'], ['ɹ', 'r'], ['ɻ', 'r'], ['ʁ', 'r'], ['ɾ', 'd'], ['ɫ', 'l'],
  ['ɬ', 'l'], ['ʍ', 'wh'], ['j', 'y'], ['ɡ', 'g'], ['x', 'kh'], ['ç', 'h'], ['β', 'v'],
  ['ʔ', '-'], ['æ', 'a'], ['ɑ', 'ah'], ['ɒ', 'o'], ['ɔ', 'aw'], ['ə', 'u'], ['ʌ', 'u'],
  ['ɐ', 'u'], ['ɛ', 'e'], ['ɪ', 'i'], ['ɨ', 'i'], ['i', 'ee'], ['u', 'oo'], ['ʊ', 'oo'],
  ['e', 'ay'], ['o', 'oh'], ['ɚ', 'er'], ['ɝ', 'er'], ['ɜ', 'er'], ['y', 'ü'], ['ø', 'ö'],
];

/** IPA as the engine wrote it ("tʃ", "ɹ̩", "ɑ˞") -> readable letters ("ch", "r", "ar"). */
export function ipaLabel(ipa: string): string {
  const rhotic = ipa.includes('˞');
  // Drop length, stress, aspiration and other marks, and combining diacritics.
  let rest = ipa.normalize('NFD').replace(/[̀-ͯːˑˈˌʰʷʲˠˤ˞̩̯]/g, '');
  let out = '';
  while (rest.length > 0) {
    const hit = IPA_LABEL.find(([sym]) => rest.startsWith(sym));
    if (hit) {
      out += hit[1];
      rest = rest.slice(hit[0].length);
    } else if (/^[a-z]/.test(rest)) {
      out += rest[0];
      rest = rest.slice(1);
    } else {
      return `/${ipa}/`;
    }
  }
  if (rhotic && !out.endsWith('r')) {
    out += 'r';
  }
  return out || `/${ipa}/`;
}

// Heard IPA -> Cyrillic letters, for Russian and Kazakh results. Longest first.
const CYRILLIC_COMMON: [string, string][] = [
  ['tʃ', 'ч'], ['tɕ', 'ч'], ['ts', 'ц'], ['dʒ', 'дж'], ['dz', 'дз'],
  ['a', 'а'], ['ɑ', 'а'], ['ɐ', 'а'], ['ʌ', 'а'], ['ɒ', 'а'], ['o', 'о'], ['ɔ', 'о'],
  ['e', 'е'], ['ɛ', 'э'], ['i', 'и'], ['p', 'п'], ['b', 'б'], ['t', 'т'], ['d', 'д'],
  ['k', 'к'], ['c', 'к'], ['g', 'г'], ['ɡ', 'г'], ['ɟ', 'г'], ['f', 'ф'], ['ɸ', 'ф'],
  ['v', 'в'], ['ʋ', 'в'], ['β', 'в'], ['w', 'у'], ['s', 'с'], ['z', 'з'], ['ʃ', 'ш'],
  ['ʂ', 'ш'], ['ʒ', 'ж'], ['ʐ', 'ж'], ['ʑ', 'ж'], ['ɕ', 'щ'], ['m', 'м'], ['n', 'н'],
  ['ɲ', 'нь'], ['l', 'л'], ['ɫ', 'л'], ['ʎ', 'ль'], ['r', 'р'], ['ɾ', 'р'], ['j', 'й'],
  ['ʝ', 'й'], ['ʔ', '-'],
];
const CYRILLIC_LABEL: Partial<Record<Lang, [string, string][]>> = {
  RU: [
    ...CYRILLIC_COMMON,
    ['æ', 'я'], ['ɵ', 'ё'], ['ø', 'ё'], ['u', 'у'], ['ʊ', 'у'], ['ʉ', 'ю'], ['y', 'ю'],
    ['ɨ', 'ы'], ['ɯ', 'ы'], ['ɪ', 'и'], ['ə', 'а'], ['x', 'х'], ['χ', 'х'], ['h', 'х'],
    ['ŋ', 'нг'], ['ʁ', 'горловое р'], ['ʀ', 'горловое р'], ['ɹ', 'английское r'],
    ['θ', 'с'], ['ð', 'з'], ['q', 'к'],
  ],
  KZ: [
    ...CYRILLIC_COMMON,
    ['æ', 'ә'], ['ɵ', 'ө'], ['ø', 'ө'], ['œ', 'ө'], ['u', 'у'], ['ʊ', 'ұ'], ['ʉ', 'ү'],
    ['ʏ', 'ү'], ['y', 'ү'], ['ɨ', 'ы'], ['ɯ', 'ы'], ['ɤ', 'ы'], ['ɘ', 'ы'], ['ə', 'ы'],
    ['ɪ', 'і'], ['q', 'қ'], ['ɢ', 'ғ'], ['ʁ', 'ғ'], ['ɣ', 'ғ'], ['ʀ', 'ғ'], ['χ', 'х'],
    ['x', 'х'], ['ħ', 'х'], ['h', 'һ'], ['ɦ', 'һ'], ['ŋ', 'ң'], ['ɴ', 'ң'],
    ['ɹ', 'ағылшын r'], ['θ', 'с'], ['ð', 'з'],
  ],
};

/** Languages whose results carry each sound's letters and are labelled in Cyrillic. */
export function usesCyrillicLabels(lang: Lang | undefined): boolean {
  return lang !== undefined && CYRILLIC_LABEL[lang] !== undefined;
}

/** Heard IPA -> Cyrillic for Russian and Kazakh ("ʂ" -> "ш", "lʲ" -> "ль" in Russian). */
export function cyrillicLabel(ipa: string, lang: Lang): string {
  const table = CYRILLIC_LABEL[lang];
  if (!table) return ipaLabel(ipa);
  let rest = ipa.normalize('NFD').replace(/[̀-ͯːˑˈˌʰʷˠˤ˞̩̯]/g, '');
  let out = '';
  while (rest.length > 0) {
    if (rest.startsWith('ʲ')) {
      // Softness is spelled with ь in Russian; Kazakh has no soft pairs.
      if (lang === 'RU' && out && !out.endsWith('ь')) out += 'ь';
      rest = rest.slice(1);
      continue;
    }
    const hit = table.find(([sym]) => rest.startsWith(sym));
    if (!hit) return `/${ipa}/`;
    out += hit[1];
    rest = rest.slice(hit[0].length);
  }
  return out || `/${ipa}/`;
}

/**
 * Letter groups straight from the engine (Russian, Kazakh): each sound brings the letters
 * that spell it; a sound with no letters of its own (the а in я = й + а) shares the group
 * before it. Null when the letters do not spell the word.
 */
export function chunksFromLetters(word: string, letters: string[]): WordChunk[] | null {
  if (letters.join('').toLowerCase() !== word.toLowerCase().replace(/\s+/g, '')) {
    return null;
  }
  const chunks: WordChunk[] = [];
  let pos = 0;
  letters.forEach((text, index) => {
    if (!text) {
      if (chunks.length === 0) chunks.push({ text: '', soundIndices: [] });
      chunks[chunks.length - 1].soundIndices.push(index);
      return;
    }
    while (/\s/.test(word[pos] ?? '')) {
      chunks.push({ text: word[pos], soundIndices: [] });
      pos += 1;
    }
    chunks.push({ text: word.slice(pos, pos + text.length), soundIndices: [index] });
    pos += text.length;
  });
  return chunks;
}

// How each English sound can be spelled. Used to split a word into letter groups.
const SPELLINGS: Record<string, string[]> = {
  AA: ['a', 'o', 'ah', 'al', 'au', 'aw', 'ow'],
  AE: ['a', 'ai', 'au'],
  AH: ['a', 'e', 'i', 'o', 'u', 'ou', 'oo', 'y', 'io'],
  AO: ['o', 'a', 'au', 'aw', 'ou', 'oa', 'al', 'augh', 'ough', 'oo'],
  AW: ['ou', 'ow', 'ough'],
  AY: ['i', 'y', 'ie', 'igh', 'ai', 'ei', 'ye', 'uy', 'eye'],
  B: ['b', 'bb'],
  CH: ['ch', 'tch', 't'],
  D: ['d', 'dd', 'ed'],
  DH: ['th'],
  EH: ['e', 'ea', 'a', 'ai', 'ie', 'ay'],
  ER: ['er', 'ir', 'ur', 'or', 'ear', 'ar', 'our', 'yr', 're', 'r'],
  EY: ['a', 'ai', 'ay', 'ei', 'ey', 'ea', 'eigh', 'aigh'],
  F: ['f', 'ff', 'ph', 'gh'],
  G: ['g', 'gg', 'gu', 'gh'],
  HH: ['h', 'wh'],
  IH: ['i', 'e', 'y', 'ui', 'a', 'ee', 'u'],
  IY: ['e', 'ee', 'ea', 'ie', 'ei', 'y', 'i', 'ey', 'eo'],
  JH: ['j', 'g', 'dg', 'ge', 'dge', 'gg'],
  K: ['k', 'c', 'ck', 'ch', 'cc', 'kk', 'q'],
  L: ['l', 'll'],
  M: ['m', 'mm', 'mb', 'mn'],
  N: ['n', 'nn', 'kn', 'gn', 'pn'],
  NG: ['ng', 'n'],
  OW: ['o', 'oa', 'ow', 'oe', 'ough', 'ou', 'eau'],
  OY: ['oi', 'oy'],
  P: ['p', 'pp'],
  R: ['r', 'rr', 'wr', 'rh'],
  S: ['s', 'ss', 'c', 'sc', 'ce', 'se', 'ps'],
  SH: ['sh', 'ti', 'ci', 's', 'ss', 'ch', 'si', 'ssi'],
  T: ['t', 'tt', 'ed', 'th', 'pt'],
  TH: ['th'],
  UH: ['oo', 'u', 'ou', 'o'],
  UW: ['oo', 'u', 'ew', 'ue', 'o', 'ou', 'ui', 'oe', 'wo'],
  V: ['v', 've', 'f'],
  W: ['w', 'wh', 'u', 'o'],
  Y: ['y', 'i', 'j'],
  Z: ['z', 'zz', 's', 'se', 'ze', 'x'],
  ZH: ['s', 'si', 'g', 'ge', 'z'],
};

// Two sounds written as one letter group: "x" = k+s, "qu" = k+w, "u" in "music" = y+oo.
const PAIR_SPELLINGS: Record<string, string[]> = {
  'K S': ['x'],
  'G Z': ['x'],
  'K W': ['qu'],
  'Y UW': ['u', 'ue', 'ew', 'eu', 'iew'],
  'Y UH': ['u'],
  'Y AH': ['u'],
  'AH L': ['le', 'el', 'al'],
  'AH M': ['m'],
  'AH N': ['n'],
};

/** Letters that are often silent, and how willing we are to call them silent. */
function silentCost(letter: string): number {
  if (letter === 'e') return 0.3;
  if ('hwkgbtul'.includes(letter)) return 1;
  return 1.6;
}

const FALLBACK_COST = 2;
const EMPTY_VOWEL_COST = 1.5;
const MAX_COST = 3;

/**
 * Split a word into letter groups, one per sound (or per pair, as "x" = k+s).
 * Silent letters join the group before them ("cake" -> c, a, ke). Returns null when the
 * spelling does not fit the sounds well enough to be worth showing.
 */
export function spellSounds(word: string, phones: string[]): WordChunk[] | null {
  const lower = word.toLowerCase();
  const n = lower.length;
  const m = phones.length;
  const bases = phones.map(stripStress);
  if (m === 0 || n === 0) {
    return null;
  }

  type Move =
    | { kind: 'phone'; len: number; sounds: number }
    | { kind: 'skip' };
  const INF = Number.POSITIVE_INFINITY;
  const cost: number[][] = Array.from({ length: n + 1 }, () => Array(m + 1).fill(INF));
  const from: (Move | null)[][] = Array.from({ length: n + 1 }, () => Array(m + 1).fill(null));
  cost[0][0] = 0;

  const relax = (i: number, j: number, ni: number, nj: number, c: number, move: Move) => {
    if (ni > n || nj > m) return;
    const next = cost[i][j] + c;
    if (next < cost[ni][nj]) {
      cost[ni][nj] = next;
      from[ni][nj] = move;
    }
  };

  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= m; j++) {
      if (cost[i][j] === INF) continue;
      const letter = lower[i];
      if (i < n) {
        // Spaces, hyphens and apostrophes spell nothing.
        const isLetter = /[a-z]/.test(letter);
        relax(i, j, i + 1, j, isLetter ? silentCost(letter) : 0, { kind: 'skip' });
      }
      if (j >= m) continue;
      const base = bases[j];
      for (const spelling of SPELLINGS[base] ?? []) {
        if (lower.startsWith(spelling, i)) {
          relax(i, j, i + spelling.length, j + 1, 0, { kind: 'phone', len: spelling.length, sounds: 1 });
        }
      }
      if (j + 1 < m) {
        for (const spelling of PAIR_SPELLINGS[`${base} ${bases[j + 1]}`] ?? []) {
          if (lower.startsWith(spelling, i)) {
            relax(i, j, i + spelling.length, j + 2, 0, { kind: 'phone', len: spelling.length, sounds: 2 });
          }
        }
      }
      if (i < n && /[a-z]/.test(letter)) {
        relax(i, j, i + 1, j + 1, FALLBACK_COST, { kind: 'phone', len: 1, sounds: 1 });
      }
      if (VOWELS.has(base)) {
        relax(i, j, i, j + 1, EMPTY_VOWEL_COST, { kind: 'phone', len: 0, sounds: 1 });
      }
    }
  }

  if (cost[n][m] > MAX_COST) {
    return null;
  }

  // Walk back, then build the groups front to back.
  const moves: Move[] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const move = from[i][j];
    if (!move) return null;
    moves.push(move);
    if (move.kind === 'skip') {
      i -= 1;
    } else {
      i -= move.len;
      j -= move.sounds;
    }
  }
  moves.reverse();

  const chunks: WordChunk[] = [];
  let pending = ''; // silent letters before the first group
  let pos = 0;
  let sound = 0;
  for (const move of moves) {
    if (move.kind === 'skip') {
      const ch = word[pos];
      pos += 1;
      if (!/[a-z]/i.test(ch)) {
        // A space or hyphen between words: its own group, spelling no sound.
        chunks.push({ text: ch, soundIndices: [] });
      } else if (chunks.length > 0) {
        chunks[chunks.length - 1].text += ch;
      } else {
        pending += ch;
      }
      continue;
    }
    const indices = Array.from({ length: move.sounds }, (_, k) => sound + k);
    sound += move.sounds;
    const text = word.slice(pos, pos + move.len);
    pos += move.len;
    if (move.len === 0) {
      // A sound with no letters of its own shares the group before it (or after it).
      if (chunks.length > 0) {
        chunks[chunks.length - 1].soundIndices.push(...indices);
      } else {
        chunks.push({ text: pending, soundIndices: indices });
        pending = '';
      }
      continue;
    }
    if (chunks.length > 0 && chunks[chunks.length - 1].text === '') {
      const last = chunks[chunks.length - 1];
      last.text = text;
      last.soundIndices.push(...indices);
      continue;
    }
    chunks.push({ text: pending + text, soundIndices: indices });
    pending = '';
  }
  if (pending) {
    if (chunks.length === 0) return null;
    chunks[0].text = pending + chunks[0].text;
  }
  return chunks.filter((chunk) => chunk.text.length > 0 || chunk.soundIndices.length > 0);
}

/**
 * The per-sound view of one attempt, or null when the result has no per-sound data
 * (the speech-to-text path, used for languages not sent to ZIPA). `lang` picks Cyrillic
 * labels and the engine's own letter groups for Russian and Kazakh.
 */
export function buildSoundBreakdown(
  word: string,
  feedback: PronunciationFeedback | null | undefined,
  lang?: Lang,
): SoundBreakdown | null {
  const expected = feedback?.expected;
  const alignment = feedback?.alignment;
  if (!feedback || !Array.isArray(expected) || expected.length === 0 || !Array.isArray(alignment)) {
    return null;
  }

  const target = feedback.target ?? null;
  const targetIndices = new Set(target?.indices ?? []);
  const byIndex = new Map<number, (typeof alignment)[number]>();
  for (const entry of alignment) {
    if (typeof entry.index === 'number' && entry.status !== 'inserted') {
      byIndex.set(entry.index, entry);
    }
  }

  const cyrillic = lang !== undefined && usesCyrillicLabels(lang);
  const heardText = (ipa: string) => (cyrillic ? cyrillicLabel(ipa, lang as Lang) : ipaLabel(ipa));
  const letters = cyrillic && expected.every((item) => typeof item.letters === 'string')
    ? expected.map((item) => item.letters as string)
    : null;

  const sounds: WordSound[] = expected.map((item, index) => {
    const entry = byIndex.get(index);
    const status: SoundStatus =
      entry?.status === 'substituted' || entry?.status === 'deleted' ? entry.status : 'correct';
    const isTarget = targetIndices.has(index);
    return {
      index,
      phone: cyrillic ? item.phone : stripStress(item.phone),
      label: cyrillic
        ? (letters?.[index] || cyrillicLabel(item.ipa ?? item.phone, lang as Lang)).toLowerCase()
        : phoneLabel(item.phone),
      status,
      heardLabel: entry?.heard ? heardText(entry.heard) : null,
      isTarget,
      graded: target ? isTarget : true,
    };
  });

  const spelled = letters
    ? chunksFromLetters(word, letters)
    : cyrillic
      ? null
      : spellSounds(word, expected.map((item) => item.phone));
  const chunks =
    spelled ?? sounds.map((s) => ({ text: s.label, soundIndices: [s.index] }));

  const extra = alignment
    .filter((entry) => entry.status === 'inserted' && entry.heard)
    .map((entry) => heardText(entry.heard as string));

  return {
    sounds,
    chunks,
    spelled: spelled !== null,
    extra,
    heard: (feedback.heard ?? []).map(heardText),
    targetSound: target?.sound ?? null,
  };
}

/** Colour of a letter group: green when its scored sounds were clear, orange when not. */
export function chunkTone(chunk: WordChunk, sounds: WordSound[]): ChunkTone {
  const graded = chunk.soundIndices.map((i) => sounds[i]).filter((s) => s?.graded);
  if (graded.length === 0) return 'neutral';
  return graded.every((s) => s.status === 'correct') ? 'clear' : 'practice';
}

/** The scored sounds that need practice, for the parent's details. */
export function soundMistakes(breakdown: SoundBreakdown): WordSound[] {
  return breakdown.sounds.filter((s) => s.graded && s.status !== 'correct');
}
