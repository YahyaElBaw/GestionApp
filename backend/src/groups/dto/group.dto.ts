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
import { GroupScope } from '../schemas/group.schema';

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const NON_NEGATIVE_DECIMAL_REGEX = /^\+?\d+(?:[.,]\d{1,3})?$/;

export class CreateGroupDto {
  @ApiProperty({ example: 'Dépenses décembre 2026' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeWhitespace(value) : value,
  )
  @IsString({ message: 'Le nom du groupe est requis' })
  @IsNotEmpty({ message: 'Le nom du groupe est requis' })
  @MaxLength(120, { message: 'Le nom ne peut pas dépasser 120 caractères' })
  name!: string;

  @ApiPropertyOptional({ example: 'Factures et achats du mois de décembre' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'La description est invalide' })
  @MaxLength(500, { message: 'La description ne peut pas dépasser 500 caractères' })
  description?: string;

  @ApiPropertyOptional({ enum: ['extract', 'entry', 'both'], default: 'extract' })
  @IsOptional()
  @IsIn(['extract', 'entry', 'both'], {
    message: 'Le type de groupe doit être extract, entry ou both',
  })
  scope?: GroupScope;

  @ApiPropertyOptional({ example: '2026-12-01', description: 'ISO date YYYY-MM-DD' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'La date de création est invalide' })
  @Matches(ISO_DATE_REGEX, {
    message: 'La date de création doit être au format YYYY-MM-DD',
  })
  createdDate?: string;

  @ApiPropertyOptional({
    example: '2026-12-31',
    nullable: true,
    description: 'ISO date YYYY-MM-DD if closed, or null when active',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @Matches(ISO_DATE_REGEX, {
    message: 'La date de clôture doit être au format YYYY-MM-DD',
  })
  closedAt?: string | null;

  @ApiPropertyOptional({ example: '2500.000', default: '0.000' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Le montant doit être une chaîne décimale' })
  @Matches(NON_NEGATIVE_DECIMAL_REGEX, {
    message: 'Montant invalide (positif ou nul, max 3 décimales)',
  })
  amount?: string;
}

export class UpdateGroupDto {
  @ApiPropertyOptional({ example: 'Dépenses décembre 2026' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeWhitespace(value) : value,
  )
  @IsString({ message: 'Le nom du groupe est invalide' })
  @IsNotEmpty({ message: 'Le nom du groupe ne peut pas être vide' })
  @MaxLength(120, { message: 'Le nom ne peut pas dépasser 120 caractères' })
  name?: string;

  @ApiPropertyOptional({ example: 'Description mise à jour' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'La description est invalide' })
  @MaxLength(500, { message: 'La description ne peut pas dépasser 500 caractères' })
  description?: string;

  @ApiPropertyOptional({ enum: ['extract', 'entry', 'both'] })
  @IsOptional()
  @IsIn(['extract', 'entry', 'both'], {
    message: 'Le type de groupe doit être extract, entry ou both',
  })
  scope?: GroupScope;

  @ApiPropertyOptional({ example: '2026-12-01' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'La date de création est invalide' })
  @Matches(ISO_DATE_REGEX, {
    message: 'La date de création doit être au format YYYY-MM-DD',
  })
  createdDate?: string;

  @ApiPropertyOptional({ example: '2026-12-31', nullable: true })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @Matches(ISO_DATE_REGEX, {
    message: 'La date de clôture doit être au format YYYY-MM-DD',
  })
  closedAt?: string | null;

  @ApiPropertyOptional({ example: '3000.000' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Le montant doit être une chaîne décimale' })
  @Matches(NON_NEGATIVE_DECIMAL_REGEX, {
    message: 'Montant invalide (positif ou nul, max 3 décimales)',
  })
  amount?: string;
}

export class ArchiveGroupDto {
  @ApiProperty({ example: true })
  @IsBoolean({ message: 'Le champ isArchived doit être un booléen' })
  isArchived!: boolean;
}

export class CloseGroupDto {
  @ApiProperty({ example: true })
  @IsBoolean({ message: 'Le champ isClosed doit être un booléen' })
  isClosed!: boolean;
}
