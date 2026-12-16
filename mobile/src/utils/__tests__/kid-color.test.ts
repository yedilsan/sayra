import { KID_COLOR_NAMES, kidColors } from '@/theme';
import { getKidColor, getKidColorName } from '@/utils/kid-color';

describe('kid colours', () => {
  it('gives the same id the same colour every time', () => {
    expect(getKidColorName('category-food')).toBe(getKidColorName('category-food'));
  });

  it('always picks one of the palette colours', () => {
    for (const id of ['', 'a', 'core', 'category-animals', 'a-very-long-id-0123456789']) {
      expect(KID_COLOR_NAMES).toContain(getKidColorName(id));
    }
  });

  it('spreads different ids across more than one colour', () => {
    const names = new Set(Array.from({ length: 30 }, (_, i) => getKidColorName(`id-${i}`)));
    expect(names.size).toBeGreaterThan(1);
  });

  it('returns the main and soft tint of the picked colour', () => {
    expect(getKidColor('core')).toEqual(kidColors[getKidColorName('core')]);
  });
});
