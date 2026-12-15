import type { ViewStyle } from 'react-native';

/**
 * Effect styles from Figma. `boxShadow` works across iOS/Android/web on the new
 * architecture; `elevation` stays for older Android rendering paths.
 */
export const shadows = {
  /** Shadow/Card — 0 4 16 rgba(23,36,59,0.08). */
  card: {
    boxShadow: '0px 4px 16px rgba(23, 36, 59, 0.08)',
    elevation: 2,
  } satisfies ViewStyle,

  /** Shadow/Raised — 0 8 24 rgba(23,36,59,0.14). Floating buttons, sheets. */
  raised: {
    boxShadow: '0px 8px 24px rgba(23, 36, 59, 0.14)',
    elevation: 8,
  } satisfies ViewStyle,

  /** Glow under the turquoise primary button. */
  primaryButton: {
    boxShadow: '0px 6px 14px rgba(31, 122, 140, 0.25)',
    elevation: 4,
  } satisfies ViewStyle,

  /** Hard "3D" edge under the yellow kid button. */
  kidButton: {
    boxShadow: '0px 4px 0px #E09E0D',
    elevation: 0,
  } satisfies ViewStyle,
} as const;
