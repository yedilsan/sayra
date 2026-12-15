/**
 * Say Ra palette — mirrors the variables in the Figma file "Say Ra — новый дизайн"
 * (brand / neutral / kid / status collections).
 *
 * Rules from the design system:
 * - Parent screens: white cards on `bg`, turquoise `primary` for the main action.
 * - Kid screens: bright `kid.*` fills, the yellow 3D "Kid" button, big tiles.
 * - Coral and sun yellow are fills only — always put dark `ink` text on them.
 */
const palette = {
  primary: '#1F7A8C',
  primaryDark: '#155E6D',
  primarySoft: '#E2F1F3',

  ink: '#17233B',
  inkMuted: '#5B6678',
  inkFaint: '#8A94A6',
  line: '#E3E8EF',
  bg: '#F4F7FA',
  surface: '#FFFFFF',

  success: '#1F9D6A',
  warning: '#E59A1A',
  error: '#D9483B',
} as const;

/** Bright child-friendly colours. Each has a solid `main` and a pale `soft` fill. */
export const kidColors = {
  sun: { main: '#FFC83D', soft: '#FFF3D1', shadow: '#E09E0D' },
  coral: { main: '#FF7A6B', soft: '#FFE6E2' },
  mint: { main: '#2FB98F', soft: '#DDF5EC' },
  lavender: { main: '#7C6CF0', soft: '#ECE9FD' },
  sky: { main: '#3D9BF0', soft: '#E1F0FD' },
} as const;

export type KidColorName = keyof typeof kidColors;
export const KID_COLOR_NAMES = Object.keys(kidColors) as KidColorName[];

export const colors = {
  ...palette,
  kid: kidColors,

  // Semantic aliases used across the app.
  background: palette.bg,
  card: palette.surface,
  text: palette.ink,
  textMuted: palette.inkMuted,
  textFaint: palette.inkFaint,
  placeholder: palette.inkFaint,
  border: palette.line,
  disabled: '#C9D1DC',
  barEmpty: palette.primarySoft,

  white: '#FFFFFF',
  black: '#000000',
  scrim: 'rgba(23,35,59,0.4)',
} as const;

export type Colors = typeof colors;
