import { Lang } from '@prisma/client';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class AnalyzePronunciationDto {
  @ApiProperty({ description: 'The child attempting the pronunciation' })
  @IsString()
  childId: string;

  @ApiProperty({
    description: 'The word the user is attempting to pronounce',
    example: 'hello',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  targetWord: string;

  @ApiProperty({
    description: 'Target language of the word',
    enum: Lang,
    example: Lang.EN,
  })
  @IsEnum(Lang)
  language: Lang;

  @ApiPropertyOptional({
    description:
      'Practice sound to score on its own ("Sounds" practice), e.g. "r", "sh", "р" or "қ". ' +
      'Only that sound in the word counts; used by the ZIPA engine.',
    example: 'r',
  })
  @IsOptional()
  @IsString()
  // Letters of any script (Latin, Cyrillic, kana), 1–3 of them.
  @Matches(/^\p{L}{1,3}$/u)
  targetSound?: string;

  @ApiProperty({
    type: 'string',
    format: 'binary',
    description: 'Audio recording of the user speaking the target word',
  })
  audio: Express.Multer.File;
}
