import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsMongoId,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { normalizeWhitespace } from '../../common/text.util';

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const POSITIVE_DECIMAL_REGEX = /^\+?\d+(?:[.,]\d{1,3})?$/;

export class CreateExtractDto {
  @ApiProperty({ example: '2026-11-05', description: 'ISO date YYYY-MM-DD' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'La date est requise' })
  @Matches(ISO_DATE_REGEX, {
    message: 'La date doit être au format YYYY-MM-DD',
  })
  date!: string;

  @ApiProperty({ example: '350.000', description: 'Positive decimal amount string' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Le montant doit être une chaîne décimale (ex. "350.000")' })
  @Matches(POSITIVE_DECIMAL_REGEX, {
    message: 'Montant invalide (positif, max 3 décimales)',
  })
  amount!: string;

  @ApiProperty({ example: 'Loyer novembre' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeWhitespace(value) : value,
  )
  @IsString({ message: 'La description est requise' })
  @IsNotEmpty({ message: 'La description est requise' })
  @MaxLength(255, { message: 'La description ne peut pas dépasser 255 caractères' })
  description!: string;

  @ApiProperty({ description: 'Category ObjectId' })
  @IsMongoId({ message: 'Catégorie invalide' })
  categoryId!: string;

  @ApiPropertyOptional({ description: 'Optional Group ObjectId (null if not in a group)' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (value === '' ? null : value))
  @IsMongoId({ message: 'Groupe invalide' })
  groupId?: string | null;
}

export class UpdateExtractDto {
  @ApiPropertyOptional({ example: '2026-11-05' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'La date est invalide' })
  @Matches(ISO_DATE_REGEX, {
    message: 'La date doit être au format YYYY-MM-DD',
  })
  date?: string;

  @ApiPropertyOptional({ example: '350.000' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Le montant doit être une chaîne décimale' })
  @Matches(POSITIVE_DECIMAL_REGEX, {
    message: 'Montant invalide (positif, max 3 décimales)',
  })
  amount?: string;

  @ApiPropertyOptional({ example: 'Loyer novembre modifié' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeWhitespace(value) : value,
  )
  @IsString({ message: 'La description est invalide' })
  @IsNotEmpty({ message: 'La description ne peut pas être vide' })
  @MaxLength(255, { message: 'La description ne peut pas dépasser 255 caractères' })
  description?: string;

  @ApiPropertyOptional({ description: 'Category ObjectId' })
  @IsOptional()
  @IsMongoId({ message: 'Catégorie invalide' })
  categoryId?: string;

  @ApiPropertyOptional({ description: 'Group ObjectId (or null to detach)', nullable: true })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (value === '' ? null : value))
  @IsMongoId({ message: 'Groupe invalide' })
  groupId?: string | null;
}

export class QueryExtractsDto {
  @ApiPropertyOptional({ example: '2026-11-01' })
  @IsOptional()
  @Matches(ISO_DATE_REGEX, {
    message: 'La date "from" doit être au format YYYY-MM-DD',
  })
  from?: string;

  @ApiPropertyOptional({ example: '2026-11-30' })
  @IsOptional()
  @Matches(ISO_DATE_REGEX, {
    message: 'La date "to" doit être au format YYYY-MM-DD',
  })
  to?: string;

  @ApiPropertyOptional({ example: 'loyer' })
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId({ message: 'Filtre catégorie invalide' })
  categoryId?: string;

  @ApiPropertyOptional({ description: 'Comma-separated category ObjectIds' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (Array.isArray(value)) {
      return value.map((v) => String(v).trim()).filter(Boolean);
    }
    if (typeof value === 'string') {
      return value
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean);
    }
    return value;
  })
  @IsMongoId({ each: true, message: 'Filtre catégories invalide' })
  categoryIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId({ message: 'Filtre groupe invalide' })
  groupId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  importBatchId?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'La page doit être un entier' })
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'La limite doit être un entier' })
  @Min(1)
  @Max(200)
  limit?: number = 20;
}
