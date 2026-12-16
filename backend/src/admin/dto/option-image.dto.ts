import { IsBoolean, IsString, IsUrl, MaxLength } from 'class-validator';

/**
 * One answer picture of a "Listen and Point" exercise. The picture is shared by
 * every language; each language has its own caption. Matches the shape the mobile
 * app reads (ExerciseOptionImage), so captions are strings, possibly empty.
 */
export class OptionImageDto {
  @IsUrl()
  imageUrl: string;

  @IsBoolean()
  isCorrect: boolean;

  @IsString()
  @MaxLength(255)
  labelRu: string;

  @IsString()
  @MaxLength(255)
  labelKz: string;

  @IsString()
  @MaxLength(255)
  labelJa: string;

  @IsString()
  @MaxLength(255)
  labelEn: string;
}
