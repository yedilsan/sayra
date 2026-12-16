import { describe, expect, it } from 'vitest';
import { numberOrNull, splitList, textOrNull } from '../lib/forms';
import { displayName, missingLangs } from '../lib/langs';
import { validateExercise } from '../pages/Exercises';
import { validateSpecialist } from '../pages/Specialists';
import { ageWord } from '../pages/Users';

describe('form helpers', () => {
  it('sends null for empty text so the server clears the field', () => {
    expect(textOrNull('  ')).toBeNull();
    expect(textOrNull(' Мама ')).toBe('Мама');
  });

  it('reads numbers with a comma too', () => {
    expect(numberOrNull('')).toBeNull();
    expect(numberOrNull('43,25')).toBe(43.25);
    expect(numberOrNull('abc')).toBeNaN();
  });

  it('splits specializations and drops duplicates', () => {
    expect(splitList('Дизартрия, Заикание, , Дизартрия')).toEqual(['Дизартрия', 'Заикание']);
  });
});

describe('languages', () => {
  const card = { textRu: 'мама', textKz: 'ана', textJa: null, textEn: ' ' };

  it('finds languages without text', () => {
    expect(missingLangs(card, ['text'])).toEqual(['Ja', 'En']);
  });

  it('shows Russian first in lists', () => {
    expect(displayName(card, 'text')).toBe('мама');
    expect(displayName({ textEn: 'mom' }, 'text')).toBe('mom');
    expect(displayName({}, 'text', 'Без слова')).toBe('Без слова');
  });
});

describe('validateSpecialist', () => {
  const base = {
    name: 'Айгерим',
    photoUrl: '',
    city: '',
    phone: '',
    address: '',
    lat: '',
    lng: '',
    specializations: [],
    bio: '',
  };

  it('accepts a name alone', () => {
    expect(validateSpecialist(base)).toEqual({});
  });

  it('wants both coordinates within range', () => {
    expect(validateSpecialist({ ...base, lat: '43.2' })).toHaveProperty('lng');
    expect(validateSpecialist({ ...base, lat: '95', lng: '76.9' })).toHaveProperty('lat');
  });

  it('wants a link for the photo', () => {
    expect(validateSpecialist({ ...base, photoUrl: 'photo.jpg' })).toHaveProperty('photoUrl');
  });
});

describe('ageWord', () => {
  it('agrees with the number', () => {
    expect([1, 3, 5, 11, 21, 22].map(ageWord)).toEqual(['год', 'года', 'лет', 'лет', 'год', 'года']);
  });
});

describe('validateExercise answer pictures', () => {
  const option = (isCorrect: boolean) => ({
    imageUrl: 'https://x.test/cat.png',
    isCorrect,
    labelRu: 'Кот',
    labelKz: 'Мысық',
    labelJa: 'ねこ',
    labelEn: 'Cat',
  });
  const form = {
    typeId: 't1',
    titleRu: 'Где кот?',
    titleKz: '',
    titleJa: '',
    titleEn: '',
    descriptionRu: '',
    descriptionKz: '',
    descriptionJa: '',
    descriptionEn: '',
    instructionRu: '',
    instructionKz: '',
    instructionJa: '',
    instructionEn: '',
    difficulty: '1',
    durationSeconds: '',
    order: '0',
    mediaUrl: '',
    mediaType: 'IMAGE' as const,
    optionImages: [option(true), option(false)],
  };

  it('accepts one correct answer with all captions', () => {
    expect(validateExercise(form, true)).toEqual({});
  });

  it('wants exactly one correct answer', () => {
    expect(
      validateExercise({ ...form, optionImages: [option(false), option(false)] }, true),
    ).toHaveProperty('options');
  });

  it('wants a caption in every language', () => {
    expect(
      validateExercise({ ...form, optionImages: [{ ...option(true), labelJa: '' }] }, true),
    ).toHaveProperty('option0');
  });

  it('ignores answers for other exercise types', () => {
    expect(
      validateExercise({ ...form, optionImages: [option(false)] }, false),
    ).toEqual({});
  });
});
