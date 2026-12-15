import { KID_COLOR_NAMES, kidColors, type KidColorName } from '@/theme';

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash;
}

/**
 * The backend stores no colour for children, AAC categories or exercise types, so every
 * colour in the app is derived deterministically from the entity's id: stable across
 * renders and devices without needing its own storage.
 */
export function getKidColorName(id: string): KidColorName {
  return KID_COLOR_NAMES[hashString(id) % KID_COLOR_NAMES.length];
}

export function getKidColor(id: string): { main: string; soft: string } {
  return kidColors[getKidColorName(id)];
}
