import { Lang } from '@prisma/client';
import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsInt, IsString, Matches, Max, Min } from 'class-validator';

export class SoundLadderRunDto {
  @ApiProperty({ enum: Lang, example: Lang.RU })
  @IsEnum(Lang)
  language: Lang;

  @ApiProperty({ description: 'Practice sound, as in "Sounds"', example: 'р' })
  @IsString()
  // Letters of any script (Latin, Cyrillic, kana), 1–3 of them.
  @Matches(/^\p{L}{1,3}$/u)
  sound: string;

  @ApiProperty({
    description: 'The step the run was on (0 = first)',
    example: 0,
  })
  @IsInt()
  @Min(0)
  @Max(20)
  step: number;

  @ApiProperty({ description: 'Tries that came out right', example: 5 })
  @IsInt()
  @Min(0)
  @Max(100)
  correct: number;

  @ApiProperty({ description: 'Tries in the run', example: 6 })
  @IsInt()
  @Min(1)
  @Max(100)
  total: number;

  @ApiProperty({
    description: "Number of steps of this sound's ladder",
    example: 5,
  })
  @IsInt()
  @Min(1)
  @Max(20)
  steps: number;
}
