/** Corner radii from the Figma "radius/*" variables, plus a few component-specific ones. */
export const radii = {
  sm: 12,
  md: 16,
  /** Tiles, chips inside cards, avatar squares. */
  tile: 20,
  lg: 24,
  /** Big kid answer cards and picture boxes. */
  xl: 32,
  pill: 999,
} as const;
