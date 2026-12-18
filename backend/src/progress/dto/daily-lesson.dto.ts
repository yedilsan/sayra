import { Lang } from '@prisma/client';
import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsInt, IsString, Matches, Max, Min } from 'class-validator';

export class DailyLessonDto {
  @ApiProperty({ enum: Lang, example: Lang.RU })
  @IsEnum(Lang)
  language: Lang;

  @ApiProperty({ description: 'The sound the lesson practised', example: 'р' })
  @IsString()
  // Letters of any script (Latin, Cyrillic, kana), 1–3 of them.
  @Matches(/^\p{L}{1,3}$/u)
  sound: string;

  @ApiProperty({ description: 'Tries that came out right', example: 9 })
  @IsInt()
  @Min(0)
  @Max(60)
  correct: number;

  @ApiProperty({ description: 'Tries in the lesson', example: 12 })
  @IsInt()
  @Min(1)
  @Max(60)
  total: number;
}
