export const LANGS = ['Ru', 'Kz', 'Ja', 'En'] as const;
export type LangSuffix = (typeof LANGS)[number];

export const LANG_LABELS: Record<LangSuffix, string> = {
  Ru: 'RU',
  Kz: 'KZ',
  Ja: 'JA',
  En: 'EN',
};

export const LANG_NAMES: Record<LangSuffix, string> = {
  Ru: 'русском',
  Kz: 'казахском',
  Ja: 'японском',
  En: 'английском',
};

type Localized = object;

function filled(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Whether every given field (e.g. "title", "description") has text in a
 * language. Used for the RU/KZ/JA/EN badges and the "no text yet" warning.
 */
export function hasLang(item: Localized, fields: string[], lang: LangSuffix) {
  return fields.every((field) =>
    filled((item as Record<string, unknown>)[`${field}${lang}`]),
  );
}

export function missingLangs(item: Localized, fields: string[]) {
  return LANGS.filter((lang) => !hasLang(item, fields, lang));
}

/** The best name to show in a list: Russian first, then any other language. */
export function displayName(item: Localized, field: string, fallback = '—') {
  for (const lang of LANGS) {
    const value = (item as Record<string, unknown>)[`${field}${lang}`];
    if (filled(value)) {
      return (value as string).trim();
    }
  }
  return fallback;
}

/**
 * The app reads the child's language first, then English, Russian, Kazakh and
 * Japanese in that order (mobile/src/utils/localized.ts).
 */
export function fallbackNote(lang: LangSuffix) {
  return `На ${LANG_NAMES[lang]} текста нет: в приложении вместо него покажется другой язык, сначала английский, потом русский.`;
}
