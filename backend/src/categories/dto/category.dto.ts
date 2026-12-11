import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { normalizeWhitespace } from '../../common/text.util';

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

export class CreateCategoryDto {
  @ApiProperty({ example: 'Loyer' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeWhitespace(value) : value,
  )
  @IsString({ message: 'Le nom de la catégorie est requis' })
  @IsNotEmpty({ message: 'Le nom de la catégorie est requis' })
  @MaxLength(80, { message: 'Le nom ne peut pas dépasser 80 caractères' })
  name!: string;

  @ApiPropertyOptional({ example: '#6366f1', default: '#64748b' })
  @IsOptional()
  @IsString({ message: 'La couleur doit être une chaîne hexadécimale' })
  @Matches(HEX_COLOR_REGEX, {
    message: 'La couleur doit être au format hexadécimal (#RRGGBB)',
  })
  color?: string;
}

export class UpdateCategoryDto {
  @ApiPropertyOptional({ example: 'Loyer Bureau' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeWhitespace(value) : value,
  )
  @IsString({ message: 'Le nom de la catégorie est invalide' })
  @IsNotEmpty({ message: 'Le nom de la catégorie ne peut pas être vide' })
  @MaxLength(80, { message: 'Le nom ne peut pas dépasser 80 caractères' })
  name?: string;

  @ApiPropertyOptional({ example: '#6366f1' })
  @IsOptional()
  @IsString({ message: 'La couleur doit être une chaîne hexadécimale' })
  @Matches(HEX_COLOR_REGEX, {
    message: 'La couleur doit être au format hexadécimal (#RRGGBB)',
  })
  color?: string;
}

export class ArchiveCategoryDto {
  @ApiProperty({ example: true })
  @IsBoolean({ message: 'Le champ isArchived doit être un booléen' })
  isArchived!: boolean;
}
