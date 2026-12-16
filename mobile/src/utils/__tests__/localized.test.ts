import { pickLocalized } from '@/utils/localized';

describe('pickLocalized', () => {
  const card = { textRu: 'мама', textKz: 'ана', textJa: null, textEn: 'mom' };

  it('reads the field in the requested language', () => {
    expect(pickLocalized(card, 'text', 'RU')).toBe('мама');
    expect(pickLocalized(card, 'text', 'KZ')).toBe('ана');
    expect(pickLocalized(card, 'text', 'EN')).toBe('mom');
  });

  it('falls back to English, then Russian, when the language is missing', () => {
    expect(pickLocalized(card, 'text', 'JA')).toBe('mom');
    expect(pickLocalized({ ...card, textEn: '' }, 'text', 'JA')).toBe('мама');
  });

  it('gives an empty string when no language has a value', () => {
    expect(pickLocalized({ nameEn: null }, 'name', 'EN')).toBe('');
    expect(pickLocalized({}, 'name', 'RU')).toBe('');
  });
});
