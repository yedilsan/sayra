import { ConfigService } from '@nestjs/config';
import { Lang } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PhoneServiceClient } from './phone-service.client';
import { PronunciationWordsService } from './pronunciation-words.service';

function card(textEn: string, textRu = textEn) {
  return {
    imageUrl: `https://img/${textEn}`,
    textEn,
    textRu,
    textKz: null,
    textJa: null,
  };
}

const cards = [
  card('Mom', 'Мама'),
  card('I', 'Я'),
  card('You', 'Ты'),
  card('He/She', 'Он/Она'),
  card('We', 'Мы'),
  card('Mine', 'Мой'),
  card('Thank you', 'Спасибо'),
  card('Can/May', 'Можно'),
  card('Rabbit', 'Заяц'),
  card('Fish', 'Рыба'),
  card('Toy car', 'Машинка'),
  card('Sun', 'Солнце'),
  card('Day', 'День'),
  card('Yellow', 'Жёлтый'),
  card('Qwzx', 'Абв'),
];

function build(zipaLanguages: string | undefined, known?: string[] | Error) {
  const config = {
    get: (key: string) =>
      key === 'PRONUNCIATION_ZIPA_LANGUAGES' ? zipaLanguages : undefined,
  } as unknown as ConfigService;
  const findMany = jest.fn().mockResolvedValue(cards);
  const prisma = { aacCard: { findMany } } as unknown as PrismaService;
  const knownWords = jest.fn((words: string[]) =>
    known instanceof Error
      ? Promise.reject(known)
      : Promise.resolve(known ?? words),
  );
  const phone = { knownWords } as unknown as PhoneServiceClient;
  const service = new PronunciationWordsService(prisma, phone, config);
  return { service, knownWords };
}

describe('PronunciationWordsService', () => {
  it('keeps single AAC words and drops pronouns, phrases and either/or cards', async () => {
    const { service } = build(undefined);
    const words = (await service.candidates(Lang.EN)).map((w) => w.word);
    expect(words).toEqual([
      'Mom',
      'Rabbit',
      'Fish',
      'Sun',
      'Day',
      'Yellow',
      'Qwzx',
    ]);
  });

  it('drops pronouns by their English card in other languages too', async () => {
    const { service } = build(undefined);
    const words = (await service.candidates(Lang.RU)).map((w) => w.word);
    expect(words).not.toContain('Я');
    expect(words).not.toContain('Мой');
    // "Можно" is one word in Russian, so it stays there.
    expect(words).toContain('Можно');
    expect(words).toContain('Мама');
  });

  it('keeps only words ZIPA can score when the language goes to ZIPA', async () => {
    const { service, knownWords } = build('EN', [
      'Mom',
      'Rabbit',
      'Fish',
      'Sun',
      'Day',
      'Yellow',
    ]);
    const words = (await service.candidates(Lang.EN)).map((w) => w.word);
    expect(knownWords).toHaveBeenCalledWith(
      ['Mom', 'Rabbit', 'Fish', 'Sun', 'Day', 'Yellow', 'Qwzx'],
      Lang.EN,
    );
    expect(words).not.toContain('Qwzx');
  });

  it('still gives words when the phone service is not running', async () => {
    const { service } = build('EN', new Error('down'));
    const words = await service.candidates(Lang.EN);
    expect(words).toHaveLength(7);
  });

  it('picks five different random words with their pictures', async () => {
    const { service } = build(undefined);
    const words = await service.pick(Lang.EN);
    expect(words).toHaveLength(5);
    expect(new Set(words.map((w) => w.word)).size).toBe(5);
    for (const w of words) {
      expect(w.imageUrl).toBe(`https://img/${w.word}`);
    }
  });

  it('shuffles, so the order follows the random numbers', async () => {
    const { service } = build(undefined);
    service.random = () => 0;
    const first = (await service.pick(Lang.EN, 3)).map((w) => w.word);
    service.random = () => 0.999;
    const second = (await service.pick(Lang.EN, 3)).map((w) => w.word);
    expect(first).not.toEqual(second);
    expect(second).toEqual(['Mom', 'Rabbit', 'Fish']);
  });
});
