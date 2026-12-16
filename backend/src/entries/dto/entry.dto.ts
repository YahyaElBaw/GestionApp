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

export class CreateEntryDto {
  @ApiProperty({ example: '2026-11-03', description: 'ISO date YYYY-MM-DD' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'La date est requise' })
  @Matches(ISO_DATE_REGEX, {
    message: 'La date doit être au format YYYY-MM-DD',
  })
  date!: string;

  @ApiProperty({ example: '1250.500', description: 'Positive decimal amount string' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Le montant doit être une chaîne décimale (ex. "1250.500")' })
  @Matches(POSITIVE_DECIMAL_REGEX, {
    message: 'Montant invalide (positif, max 3 décimales)',
  })
  amount!: string;

  @ApiProperty({ example: 'Vente comptoir' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeWhitespace(value) : value,
  )
  @IsString({ message: 'La description est requise' })
  @IsNotEmpty({ message: 'La description est requise' })
  @MaxLength(255, { message: 'La description ne peut pas dépasser 255 caractères' })
  description!: string;

  @ApiPropertyOptional({ description: 'Optional Group ObjectId (null if standalone)' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (value === '' ? null : value))
  @IsMongoId({ message: 'Groupe invalide' })
  groupId?: string | null;

  @ApiPropertyOptional({ description: 'Optional Category ObjectId (null if none)' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (value === '' ? null : value))
  @IsMongoId({ message: 'Catégorie invalide' })
  categoryId?: string | null;
}

export class UpdateEntryDto {
  @ApiPropertyOptional({ example: '2026-11-03' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'La date est invalide' })
  @Matches(ISO_DATE_REGEX, {
    message: 'La date doit être au format YYYY-MM-DD',
  })
  date?: string;

  @ApiPropertyOptional({ example: '1250.500' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Le montant doit être une chaîne décimale' })
  @Matches(POSITIVE_DECIMAL_REGEX, {
    message: 'Montant invalide (positif, max 3 décimales)',
  })
  amount?: string;

  @ApiPropertyOptional({ example: 'Vente comptoir modifiée' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeWhitespace(value) : value,
  )
  @IsString({ message: 'La description est invalide' })
  @IsNotEmpty({ message: 'La description ne peut pas être vide' })
  @MaxLength(255, { message: 'La description ne peut pas dépasser 255 caractères' })
  description?: string;

  @ApiPropertyOptional({ description: 'Group ObjectId (or null to detach)', nullable: true })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (value === '' ? null : value))
  @IsMongoId({ message: 'Groupe invalide' })
  groupId?: string | null;

  @ApiPropertyOptional({ description: 'Category ObjectId (or null to detach)', nullable: true })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (value === '' ? null : value))
  @IsMongoId({ message: 'Catégorie invalide' })
  categoryId?: string | null;
}

export class QueryEntriesDto {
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

  @ApiPropertyOptional({ example: 'vente' })
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId({ message: 'Filtre groupe invalide' })
  groupId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId({ message: 'Filtre catégorie invalide' })
  categoryId?: string;

  @ApiPropertyOptional({ description: 'Comma-separated Category ObjectIds' })
  @IsOptional()
  @IsString()
  categoryIds?: string;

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
