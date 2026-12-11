import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { normalizeWhitespace } from '../../common/text.util';

export class UpdateSettingsDto {
  @ApiPropertyOptional({ example: 'Société Gestion SARL' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeWhitespace(value) : value,
  )
  @IsString({ message: "Le nom de l'entreprise est invalide" })
  @IsNotEmpty({ message: "Le nom de l'entreprise ne peut pas être vide" })
  @MaxLength(120, {
    message: "Le nom de l'entreprise ne peut pas dépasser 120 caractères",
  })
  companyName?: string;

  @ApiPropertyOptional({ example: 'Avenue Habib Bourguiba, Tunis' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: "L'adresse est invalide" })
  @MaxLength(255, { message: "L'adresse ne peut pas dépasser 255 caractères" })
  address?: string;

  @ApiPropertyOptional({ example: '+216 71 000 000' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Le téléphone est invalide' })
  @MaxLength(60, { message: 'Le téléphone ne peut pas dépasser 60 caractères' })
  phone?: string;

  @ApiPropertyOptional({ example: 'TND' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString({ message: 'La devise est invalide' })
  @IsNotEmpty({ message: 'La devise ne peut pas être vide' })
  @MaxLength(10, { message: 'La devise ne peut pas dépasser 10 caractères' })
  currency?: string;
}
