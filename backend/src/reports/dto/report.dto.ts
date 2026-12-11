import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsMongoId, IsOptional, Matches } from 'class-validator';

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export type ReportType = 'period' | 'category' | 'group';

export class ReportQueryDto {
  @ApiProperty({ enum: ['period', 'category', 'group'] })
  @IsIn(['period', 'category', 'group'], {
    message: 'Le type de rapport doit être period, category ou group',
  })
  type!: ReportType;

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

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId({ message: 'Identifiant de catégorie invalide' })
  categoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId({ message: 'Identifiant de groupe invalide' })
  groupId?: string;
}
