import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDefined,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { FieldMappingConfig } from '../schemas/import-batch.schema';

export class FieldMappingDto implements FieldMappingConfig {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  date?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  amount?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  group?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  type?: string;

  @ApiPropertyOptional({
    description: 'Map custom raw type strings to entry or extract',
    example: { IN: 'entry', OUT: 'extract' },
  })
  @IsOptional()
  @IsObject()
  typeValueMap?: Record<string, 'entry' | 'extract'>;
}

export class PreviewImportDto {
  @ApiProperty({ example: 'export-novembre.json' })
  @IsString({ message: 'Le nom du fichier est requis' })
  @IsNotEmpty({ message: 'Le nom du fichier est requis' })
  @MaxLength(255)
  fileName!: string;

  @ApiPropertyOptional({ example: 'App recettes' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  sourceLabel?: string;

  @ApiProperty({ description: 'Parsed JSON object or array from file' })
  @IsDefined({ message: 'Le contenu JSON est requis' })
  content!: unknown;

  @ApiPropertyOptional({ type: FieldMappingDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => FieldMappingDto)
  fieldMapping?: FieldMappingDto;
}

export interface UnknownEntityResolution {
  action: 'create' | 'map';
  targetId?: string;
  color?: string;
}

export class CommitDefaultsDto {
  @ApiPropertyOptional({ description: 'Default categoryId or name (default: Divers)' })
  @IsOptional()
  @IsString()
  categoryId?: string;

  @ApiPropertyOptional({ description: 'Default groupId or name (default: Exceptionnel)' })
  @IsOptional()
  @IsString()
  groupId?: string;
}

export class CommitImportDto {
  @ApiPropertyOptional({
    description:
      'Resolution map for unknownCategories: { [rawName]: { action: "create" | "map", targetId?, color? } }',
  })
  @IsOptional()
  @IsObject()
  categoryMapping?: Record<string, UnknownEntityResolution>;

  @ApiPropertyOptional({
    description:
      'Resolution map for unknownGroups: { [rawName]: { action: "create" | "map", targetId? } }',
  })
  @IsOptional()
  @IsObject()
  groupMapping?: Record<string, UnknownEntityResolution>;

  @ApiPropertyOptional({ type: CommitDefaultsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CommitDefaultsDto)
  defaults?: CommitDefaultsDto;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  skipErrors?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  skipDuplicates?: boolean;

  @ApiPropertyOptional({
    example: 'Dépenses décembre 2026',
    description: 'Group name created/used for all imported dépenses',
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  groupName?: string;

  @ApiPropertyOptional({
    example: 'Import mensuel depuis application externe',
    description: 'Optional description for the created group',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  groupDescription?: string;

  @ApiPropertyOptional({
    default: false,
    description: 'Also attach imported entries (recettes) to this group (scope=both)',
  })
  @IsOptional()
  @IsBoolean()
  includeEntriesInGroup?: boolean;

  @ApiPropertyOptional({
    example: '2500.000',
    description: 'Optional budget amount (montant) for the created group',
  })
  @IsOptional()
  @IsString()
  groupAmount?: string;

  @ApiPropertyOptional({
    example: '2026-12-01',
    description: 'Optional creation date YYYY-MM-DD for the created group',
  })
  @IsOptional()
  @IsString()
  groupCreatedDate?: string;

  @ApiPropertyOptional({
    description: 'Optional existing active Group ID to attach imported dépenses to',
  })
  @IsOptional()
  @IsString()
  targetGroupId?: string;
}

export class RollbackImportDto {
  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  force?: boolean;
}
