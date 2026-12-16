import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateExerciseDto } from './create-exercise.dto';

async function errorsFor(body: Record<string, unknown>) {
  const dto = plainToInstance(CreateExerciseDto, body);
  const errors = await validate(dto, { whitelist: true });
  return errors.map((e) => e.property);
}

const TYPE_ID = '3f1c2a8e-5b7d-4c9a-9e21-6d4b8a0f7c13';

const answer = {
  imageUrl: 'https://x.test/cat.png',
  isCorrect: true,
  labelRu: 'Кот',
  labelKz: 'Мысық',
  labelJa: 'ねこ',
  labelEn: 'Cat',
};

describe('CreateExerciseDto answer pictures', () => {
  it('accepts a full answer', async () => {
    expect(
      await errorsFor({ typeId: TYPE_ID, optionImages: [answer] }),
    ).toEqual([]);
  });

  it('checks each answer, not only the list', async () => {
    expect(
      await errorsFor({
        typeId: TYPE_ID,
        optionImages: [{ ...answer, imageUrl: 'not a link', labelEn: 5 }],
      }),
    ).toEqual(['optionImages']);
  });

  it('refuses more than six answers', async () => {
    expect(
      await errorsFor({
        typeId: TYPE_ID,
        optionImages: Array.from({ length: 7 }, () => answer),
      }),
    ).toEqual(['optionImages']);
  });
});
