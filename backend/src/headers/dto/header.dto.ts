import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { normalizeWhitespace } from '../../common/text.util';
import type { HeaderAlignment } from '../schemas/pdf-header.schema';

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

export class CreateHeaderDto {
  @ApiProperty({ example: 'En-tête Officiel' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeWhitespace(value) : value,
  )
  @IsString()
  @IsNotEmpty({ message: "Le nom de l'en-tête est requis" })
  @MaxLength(80)
  name!: string;

  @ApiProperty({ example: 'SOCIÉTÉ GESTION SARL' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeWhitespace(value) : value,
  )
  @IsString()
  @IsNotEmpty({ message: "Le titre de l'en-tête est requis" })
  @MaxLength(140)
  title!: string;

  @ApiPropertyOptional({ example: 'Direction Administrative & Financière' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeWhitespace(value) : value,
  )
  @IsString()
  @MaxLength(160)
  subtitle?: string;

  @ApiPropertyOptional({
    example: 'Av. Habib Bourguiba, Tunis · MF: 1234567/A · Tél: +216 71 000 000',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(500)
  details?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  showLogo?: boolean;

  @ApiPropertyOptional({ example: '#4F46E5', default: '#4F46E5' })
  @IsOptional()
  @IsString()
  @Matches(HEX_COLOR_REGEX, { message: 'Couleur hexadécimale invalide (ex. #4F46E5)' })
  accentColor?: string;

  @ApiPropertyOptional({ enum: ['left', 'center', 'right'], default: 'left' })
  @IsOptional()
  @IsIn(['left', 'center', 'right'])
  alignment?: HeaderAlignment;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

export class UpdateHeaderDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeWhitespace(value) : value,
  )
  @IsString()
  @IsNotEmpty({ message: "Le nom de l'en-tête ne peut pas être vide" })
  @MaxLength(80)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeWhitespace(value) : value,
  )
  @IsString()
  @IsNotEmpty({ message: "Le titre de l'en-tête ne peut pas être vide" })
  @MaxLength(140)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeWhitespace(value) : value,
  )
  @IsString()
  @MaxLength(160)
  subtitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(500)
  details?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showLogo?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(HEX_COLOR_REGEX, { message: 'Couleur hexadécimale invalide (ex. #4F46E5)' })
  accentColor?: string;

  @ApiPropertyOptional({ enum: ['left', 'center', 'right'] })
  @IsOptional()
  @IsIn(['left', 'center', 'right'])
  alignment?: HeaderAlignment;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}
