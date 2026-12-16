import {
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateExerciseTypeDto {
  /** The app opens a section by this code, e.g. "listen-and-point". */
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'slug must be lowercase letters, digits and single dashes',
  })
  @MaxLength(64)
  slug: string;

  /** Icon name the mobile app knows, e.g. "mouth", "ear". */
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  icon: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  nameRu?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  nameKz?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  nameJa?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  nameEn?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  descriptionRu?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  descriptionKz?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  descriptionJa?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  descriptionEn?: string;
}
