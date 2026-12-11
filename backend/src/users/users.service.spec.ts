import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { Types } from 'mongoose';
import { User } from './schemas/user.schema';
import { DEFAULT_ADMIN_EMAIL, DEFAULT_ADMIN_NAME, UsersService } from './users.service';

describe('UsersService', () => {
  let service: UsersService;
  let mockModel: {
    findOne: jest.Mock;
    findById: jest.Mock;
    countDocuments: jest.Mock;
    create: jest.Mock;
  };

  beforeEach(async () => {
    mockModel = {
      findOne: jest.fn(),
      findById: jest.fn(),
      countDocuments: jest.fn(),
      create: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: getModelToken(User.name),
          useValue: mockModel,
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

  it('does not seed default admin when users already exist', async () => {
    mockModel.findOne.mockReturnValue({ exec: jest.fn().mockResolvedValue(null) });
    mockModel.countDocuments.mockReturnValue({ exec: jest.fn().mockResolvedValue(1) });

    const result = await service.ensureDefaultAdmin();

    expect(mockModel.create).not.toHaveBeenCalled();
    expect(result).toBeNull();
  });

  it('normalizes email in findByEmail and validates ObjectId in findById', async () => {
    mockModel.findOne.mockReturnValue({ exec: jest.fn().mockResolvedValue(null) });
    await service.findByEmail('  ADMIN@Gestion.Local ');
    expect(mockModel.findOne).toHaveBeenCalledWith({ email: 'admin@gestion.local' });

    const invalidResult = await service.findById('not-an-object-id');
    expect(invalidResult).toBeNull();
    expect(mockModel.findById).not.toHaveBeenCalled();
  });
});
