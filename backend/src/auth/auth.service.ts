import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { SafeUser, UsersService } from '../users/users.service';
import { LoginDto } from './dto/login.dto';
import { JwtPayload } from './jwt.strategy';

export interface LoginResult {
  accessToken: string;
  user: SafeUser;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
  ) {}

  async login(dto: LoginDto): Promise<LoginResult> {
    const userDoc = await this.usersService.findByEmail(dto.email);
    if (!userDoc) {
      throw new UnauthorizedException('Identifiants invalides');
    }

    const passwordValid = await bcrypt.compare(dto.password, userDoc.passwordHash);
    if (!passwordValid) {
      throw new UnauthorizedException('Identifiants invalides');
    }

    const safeUser = this.usersService.toSafeUser(userDoc);
    const payload: JwtPayload = {
      sub: safeUser.id,
      email: safeUser.email,
      role: safeUser.role,
    };

    const accessToken = await this.jwtService.signAsync(payload);
    return { accessToken, user: safeUser };
  }

  async getProfile(userId: string): Promise<SafeUser> {
    const userDoc = await this.usersService.findById(userId);
    if (!userDoc) {
      throw new UnauthorizedException('Utilisateur introuvable');
    }
    return this.usersService.toSafeUser(userDoc);
  }
}
