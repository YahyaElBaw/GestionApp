import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { Types } from 'mongoose';
import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let authService: AuthService;
  let usersService: {
    findByEmail: jest.Mock;
    findById: jest.Mock;
    toSafeUser: jest.Mock;
  };

  beforeEach(async () => {
    usersService = {
      findByEmail: jest.fn(),
      findById: jest.fn(),
      toSafeUser: jest.fn((u) => ({
        id: u._id.toString(),
        name: u.name,
        email: u.email,
        role: u.role,
      })),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: usersService },
        {
          provide: JwtService,
          useValue: new JwtService({ secret: 'unit-test-secret' }),
        },
      ],
    }).compile();

    authService = module.get<AuthService>(AuthService);
  });

  it('signs a JWT and returns safe user when credentials match', async () => {
    const userId = new Types.ObjectId();
    const passwordHash = await bcrypt.hash('password', 10);
    usersService.findByEmail.mockResolvedValue({
      _id: userId,
      name: 'Administrateur',
      email: 'admin@gestion.local',
      passwordHash,
      role: 'admin',
    });

    const result = await authService.login({
      email: 'admin@gestion.local',
      password: 'password',
    });

    expect(typeof result.accessToken).toBe('string');
    expect(result.accessToken.split('.')).toHaveLength(3);
    expect(result.user).toEqual({
      id: userId.toString(),
      name: 'Administrateur',
      email: 'admin@gestion.local',
      role: 'admin',
    });
  });

  it('throws UnauthorizedException for unknown email or wrong password', async () => {
    usersService.findByEmail.mockResolvedValue(null);
    await expect(
      authService.login({ email: 'missing@gestion.local', password: 'password' }),
    ).rejects.toThrow(UnauthorizedException);

    const passwordHash = await bcrypt.hash('password', 10);
    usersService.findByEmail.mockResolvedValue({
      _id: new Types.ObjectId(),
      name: 'Administrateur',
      email: 'admin@gestion.local',
      passwordHash,
      role: 'admin',
    });
    await expect(
      authService.login({ email: 'admin@gestion.local', password: 'wrong' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('returns profile for valid userId and throws when user no longer exists', async () => {
    const userId = new Types.ObjectId();
    usersService.findById.mockResolvedValueOnce({
      _id: userId,
      name: 'Administrateur',
      email: 'admin@gestion.local',
      role: 'admin',
    });

    const profile = await authService.getProfile(userId.toString());
    expect(profile.email).toBe('admin@gestion.local');

    usersService.findById.mockResolvedValueOnce(null);
    await expect(authService.getProfile(userId.toString())).rejects.toThrow(UnauthorizedException);
  });
});
