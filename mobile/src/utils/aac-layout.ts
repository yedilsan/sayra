import { AAC_TILE_ROW_HEIGHT } from '@/components/AacTile';
import { spacing } from '@/theme';

export const AAC_MAX_ROWS = 4;
export const AAC_MIN_ROWS = 1;
export const AAC_ROW_GAP = 12;
export const AAC_CAROUSEL_PADDING_Y = spacing.sm;

/** Splits tiles into columns of `rows` tiles each, filled top to bottom. */
export function chunkIntoColumns<T>(items: T[], rows: number): T[][] {
  const columns: T[][] = [];
  for (let i = 0; i < items.length; i += rows) {
    columns.push(items.slice(i, i + rows));
  }
  return columns;
}

/**
 * The carousel is a horizontal strip of fixed-height rows, so on short screens four rows
 * would overflow and push the category row off-screen. Fit as many rows as the measured
 * space allows instead — fewer rows just means more columns to scroll through, and every
 * tile stays reachable.
 */
export function rowsThatFit(measuredHeight: number): number {
  // onLayout reports the zone's border box, so drop its own padding first — counting
  // that as usable space is what lets an extra row in and clips the labels off it.
  const usable = measuredHeight - AAC_CAROUSEL_PADDING_Y * 2;
  const rows = Math.floor((usable + AAC_ROW_GAP) / (AAC_TILE_ROW_HEIGHT + AAC_ROW_GAP));
  return Math.max(AAC_MIN_ROWS, Math.min(AAC_MAX_ROWS, rows));
}
