import { BadRequestException, ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { Types } from 'mongoose';
import { User } from './schemas/user.schema';
import { DEFAULT_ADMIN_EMAIL, DEFAULT_ADMIN_NAME, UsersService } from './users.service';

describe('UsersService', () => {
  let service: UsersService;
  let mockConfigGet: jest.Mock;
  let mockModel: {
    find: jest.Mock;
    findOne: jest.Mock;
    findById: jest.Mock;
    countDocuments: jest.Mock;
    create: jest.Mock;
    deleteOne: jest.Mock;
  };

  beforeEach(async () => {
    mockConfigGet = jest.fn();
    mockModel = {
      find: jest.fn(),
      findOne: jest.fn(),
      findById: jest.fn(),
      countDocuments: jest.fn(),
      create: jest.fn(),
      deleteOne: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: getModelToken(User.name),
          useValue: mockModel,
        },
        {
          provide: ConfigService,
          useValue: { get: mockConfigGet },
        },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('seeds default admin when no users exist', async () => {
    const fakeId = new Types.ObjectId();
    mockModel.findOne.mockReturnValue({ exec: jest.fn().mockResolvedValue(null) });
    mockModel.countDocuments.mockReturnValue({ exec: jest.fn().mockResolvedValue(0) });
    mockModel.create.mockImplementation(async (doc) => ({
      _id: fakeId,
      ...doc,
    }));

    const result = await service.ensureDefaultAdmin();

    expect(mockModel.create).toHaveBeenCalledTimes(1);
    const createdArg = mockModel.create.mock.calls[0][0];
    expect(createdArg.email).toBe(DEFAULT_ADMIN_EMAIL);
    expect(createdArg.name).toBe(DEFAULT_ADMIN_NAME);
    expect(createdArg.role).toBe('admin');
    expect(await bcrypt.compare('password', createdArg.passwordHash)).toBe(true);
    expect(result).toEqual({
      id: fakeId.toString(),
      name: DEFAULT_ADMIN_NAME,
      email: DEFAULT_ADMIN_EMAIL,
      role: 'admin',
    });
  });

  it('seeds configured ADMIN_EMAIL / ADMIN_PASSWORD user as admin', async () => {
    const fakeId = new Types.ObjectId();
    mockConfigGet.mockImplementation((key: string) => {
      if (key === 'ADMIN_EMAIL') return 'custom@example.com';
      if (key === 'ADMIN_PASSWORD') return 'secret123';
      if (key === 'ADMIN_NAME') return 'Custom Admin';
      return undefined;
    });
    mockModel.findOne.mockReturnValue({ exec: jest.fn().mockResolvedValue(null) });
    mockModel.create.mockImplementation(async (doc) => ({
      _id: fakeId,
      ...doc,
    }));

    const result = await service.ensureConfiguredAdmin();

    expect(result).toEqual({
      id: fakeId.toString(),
      name: 'Custom Admin',
      email: 'custom@example.com',
      role: 'admin',
    });
  });

  it('throws ConflictException when creating a user with duplicate email', async () => {
    mockModel.findOne.mockReturnValue({
      exec: jest.fn().mockResolvedValue({ _id: new Types.ObjectId() }),
    });

    await expect(
      service.create({
        name: 'Dup',
        email: 'admin@gestion.local',
        password: 'password123',
        role: 'user',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('prevents self-demotion and self-deletion', async () => {
    const selfId = new Types.ObjectId();
    mockModel.findById.mockReturnValue({
      exec: jest.fn().mockResolvedValue({
        _id: selfId,
        name: 'Admin',
        email: 'admin@gestion.local',
        role: 'admin',
      }),
    });

    await expect(
      service.update(selfId.toString(), { role: 'user' }, selfId.toString()),
    ).rejects.toThrow(BadRequestException);

    await expect(service.remove(selfId.toString(), selfId.toString())).rejects.toThrow(
      BadRequestException,
    );
  });
});
