import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { normalizeWhitespace } from '../../common/text.util';

export class CreateGroupDto {
  @ApiProperty({ example: 'Charges fixes' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeWhitespace(value) : value,
  )
  @IsString({ message: 'Le nom du groupe est requis' })
  @IsNotEmpty({ message: 'Le nom du groupe est requis' })
  @MaxLength(80, { message: 'Le nom ne peut pas dépasser 80 caractères' })
  name!: string;
}

export class UpdateGroupDto {
  @ApiPropertyOptional({ example: 'Charges fixes mensuelles' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeWhitespace(value) : value,
  )
  @IsString({ message: 'Le nom du groupe est invalide' })
  @IsNotEmpty({ message: 'Le nom du groupe ne peut pas être vide' })
  @MaxLength(80, { message: 'Le nom ne peut pas dépasser 80 caractères' })
  name?: string;
}

export class ArchiveGroupDto {
  @ApiProperty({ example: true })
  @IsBoolean({ message: 'Le champ isArchived doit être un booléen' })
  isArchived!: boolean;
}
