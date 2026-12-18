import 'reflect-metadata';
import { Lang } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AnalyzePronunciationDto } from './analyze-pronunciation.dto';

async function soundErrors(targetSound: string) {
  const dto = plainToInstance(AnalyzePronunciationDto, {
    childId: 'c1',
    targetWord: 'word',
    language: Lang.EN,
    targetSound,
  });
  const errors = await validate(dto);
  return errors.filter((error) => error.property === 'targetSound');
}

describe('AnalyzePronunciationDto targetSound', () => {
  it.each(['r', 'sh', 'р', 'ш', 'қ', 'ら', 'し'])(
    'takes the practice sound %s',
    async (sound) => {
      expect(await soundErrors(sound)).toHaveLength(0);
    },
  );

  it.each(['', 'r1', 'abcd', 'р р', '../x'])('rejects %p', async (sound) => {
    expect(await soundErrors(sound)).not.toHaveLength(0);
  });
});
