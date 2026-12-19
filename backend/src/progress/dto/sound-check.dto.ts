import { Lang } from '@prisma/client';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsString,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class SoundCheckSoundDto {
  @ApiProperty({ description: 'Practice sound, as in "Sounds"', example: 'р' })
  @IsString()
  // Letters of any script (Latin, Cyrillic, kana), 1–3 of them.
  @Matches(/^\p{L}{1,3}$/u)
  sound: string;

  @ApiProperty({
    description: 'Words where the sound came out right',
    example: 3,
  })
  @IsInt()
  @Min(0)
  @Max(20)
  correct: number;

  @ApiProperty({ description: 'Words checked for this sound', example: 4 })
  @IsInt()
  @Min(1)
  @Max(20)
  total: number;
}

export class SoundCheckDto {
  @ApiProperty({ enum: Lang, example: Lang.RU })
  @IsEnum(Lang)
  language: Lang;

  @ApiProperty({ type: [SoundCheckSoundDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => SoundCheckSoundDto)
  results: SoundCheckSoundDto[];
}
