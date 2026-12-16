/**
 * Turns form strings into what the API expects: trimmed text, and null for an
 * empty field so the server clears it instead of failing the length check.
 */
export function textOrNull(value: string | null | undefined) {
  const trimmed = (value ?? '').trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** Parses a number field. Empty gives null; anything else that isn't a number gives NaN. */
export function numberOrNull(value: string) {
  const trimmed = value.trim().replace(',', '.');
  if (trimmed === '') {
    return null;
  }
  return Number(trimmed);
}

export function isHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/** Splits "Дизартрия, Заикание" into a clean list without duplicates. */
export function splitList(value: string) {
  const items = value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return Array.from(new Set(items));
}

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
