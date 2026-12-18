import { Lang } from '@prisma/client';

const LANGS = new Set<string>(Object.values(Lang));

/**
 * PRONUNCIATION_ZIPA_LANGUAGES=EN,RU,KZ sends recordings in those languages to the local
 * ZIPA phone service instead of Whisper + Claude. Empty (default) keeps the old path
 * everywhere.
 */
export function parseZipaLanguages(value: string | undefined): Set<Lang> {
  return new Set(
    (value ?? '')
      .split(',')
      .map((code) => code.trim().toUpperCase())
      .filter((code): code is Lang => LANGS.has(code)),
  );
}
