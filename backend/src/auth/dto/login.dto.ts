import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'admin@gestion.local' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'Adresse e-mail invalide' })
  email!: string;

  @ApiProperty({ example: 'password' })
  @IsString({ message: 'Le mot de passe est requis' })
  @IsNotEmpty({ message: 'Le mot de passe est requis' })
  password!: string;
}
