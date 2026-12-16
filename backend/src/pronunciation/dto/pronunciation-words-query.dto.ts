import { Lang } from '@prisma/client';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';

export class PronunciationWordsQueryDto {
  @ApiProperty({
    description: 'Language of the words',
    enum: Lang,
    example: Lang.EN,
  })
  @IsEnum(Lang)
  language: Lang;

  @ApiPropertyOptional({
    description: 'How many words to return',
    example: 5,
    default: 5,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  count?: number;
}
