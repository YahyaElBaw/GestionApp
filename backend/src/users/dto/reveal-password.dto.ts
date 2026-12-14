import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class RevealPasswordDto {
  @ApiProperty({ description: 'Current admin password for verification' })
  @IsString({ message: 'Le mot de passe administrateur est requis' })
  @IsNotEmpty({ message: 'Le mot de passe administrateur est requis' })
  adminPassword!: string;
}
