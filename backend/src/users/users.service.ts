import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcrypt';
import { Model, Types } from 'mongoose';
import { UserRole } from '../common/decorators/current-user.decorator';
import { User, UserDocument } from './schemas/user.schema';

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export const DEFAULT_ADMIN_EMAIL = 'admin@gestion.local';
export const DEFAULT_ADMIN_PASSWORD = 'password';
export const DEFAULT_ADMIN_NAME = 'Administrateur';

@Injectable()
export class UsersService implements OnModuleInit {
  private readonly logger = new Logger(UsersService.name);

  constructor(@InjectModel(User.name) private readonly userModel: Model<UserDocument>) {}

  async onModuleInit(): Promise<void> {
    await this.ensureDefaultAdmin();
  }

  async ensureDefaultAdmin(): Promise<SafeUser | null> {
    const existingDefault = await this.userModel.findOne({ email: DEFAULT_ADMIN_EMAIL }).exec();
    if (existingDefault) {
      return this.toSafeUser(existingDefault);
    }

    const totalUsers = await this.userModel.countDocuments().exec();
    if (totalUsers > 0) {
      return null;
    }

    const passwordHash = await bcrypt.hash(DEFAULT_ADMIN_PASSWORD, 10);
    const created = await this.userModel.create({
      name: DEFAULT_ADMIN_NAME,
      email: DEFAULT_ADMIN_EMAIL,
      passwordHash,
      role: 'admin',
    });

    this.logger.log(`Seeded default admin user (${DEFAULT_ADMIN_EMAIL})`);
    return this.toSafeUser(created);
  }

  async findByEmail(email: string): Promise<UserDocument | null> {
    const normalizedEmail = email.trim().toLowerCase();
    return this.userModel.findOne({ email: normalizedEmail }).exec();
  }

  async findById(id: string): Promise<UserDocument | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    return this.userModel.findById(id).exec();
  }

  toSafeUser(user: UserDocument): SafeUser {
    return {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
    };
  }
}
