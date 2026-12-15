import type { IconName } from '@/components/Icon';
import type { KidColorName } from '@/theme';
import { getKidColorName } from '@/utils/kid-color';

/** Colour + icon for each seeded exercise type, matching the Figma exercises grid. */
const VISUALS_BY_SLUG: Record<string, { color: KidColorName; icon: IconName }> = {
  articulation: { color: 'coral', icon: 'smile' },
  breathing: { color: 'sky', icon: 'wind' },
  'listen-and-point': { color: 'lavender', icon: 'headphones' },
  phrases: { color: 'mint', icon: 'message' },
  'rhythm-syllables': { color: 'sun', icon: 'music' },
};

/** Types added later fall back to a colour derived from their id and a star icon. */
export function getExerciseVisual(type: { id: string; slug: string }): {
  color: KidColorName;
  icon: IconName;
} {
  return VISUALS_BY_SLUG[type.slug] ?? { color: getKidColorName(type.id), icon: 'star' };
}

/** Exercises a child is encouraged to finish per day — drives the "goal of the day" card. */
export const DAILY_GOAL = 3;
