import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { Model, Types } from 'mongoose';
import { UserRole } from '../common/decorators/current-user.decorator';
import { resolveJwtSecret } from '../common/secret.util';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { User, UserDocument } from './schemas/user.schema';

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt?: string;
  updatedAt?: string;
}

export const DEFAULT_ADMIN_EMAIL = 'admin@gestion.local';
export const DEFAULT_ADMIN_PASSWORD = 'password';
export const DEFAULT_ADMIN_NAME = 'Administrateur';

@Injectable()
export class UsersService implements OnModuleInit {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @Optional() private readonly configService?: ConfigService,
  ) {}

  private getVaultKey(): Buffer {
    const secret = resolveJwtSecret(this.configService);
    return crypto.createHash('sha256').update(secret).digest();
  }

  private encryptPassword(plain: string): string {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.getVaultKey(), iv);
    const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
  }

  private decryptPassword(payload: string): string {
    const [ivHex, tagHex, dataHex] = payload.split(':');
    if (!ivHex || !tagHex || !dataHex) {
      throw new BadRequestException('Format de mot de passe chiffré invalide');
    }
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      this.getVaultKey(),
      Buffer.from(ivHex, 'hex'),
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  }

  async onModuleInit(): Promise<void> {
    await this.ensureDefaultAdmin();
    await this.ensureConfiguredAdmin();
  }

  async ensureDefaultAdmin(): Promise<SafeUser | null> {
    const existingDefault = await this.userModel.findOne({ email: DEFAULT_ADMIN_EMAIL }).exec();
    if (existingDefault) {
      if (!existingDefault.passwordEncrypted) {
        const matchesDefault = await bcrypt.compare(
          DEFAULT_ADMIN_PASSWORD,
          existingDefault.passwordHash,
        );
        if (matchesDefault) {
          existingDefault.passwordEncrypted = this.encryptPassword(DEFAULT_ADMIN_PASSWORD);
          await existingDefault.save();
        }
      }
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
      passwordEncrypted: this.encryptPassword(DEFAULT_ADMIN_PASSWORD),
      role: 'admin',
    });

    this.logger.log(`Seeded default admin user (${DEFAULT_ADMIN_EMAIL})`);
    return this.toSafeUser(created);
  }

  async ensureConfiguredAdmin(): Promise<SafeUser | null> {
    const rawEmail = this.configService?.get<string>('ADMIN_EMAIL');
    const rawPassword = this.configService?.get<string>('ADMIN_PASSWORD');
    const rawName = this.configService?.get<string>('ADMIN_NAME');

    if (!rawEmail || !rawPassword) {
      return null;
    }

    const email = rawEmail.trim().toLowerCase();
    const name = rawName?.trim() || 'Administrateur';

    const existing = await this.userModel.findOne({ email }).exec();
    if (existing) {
      let dirty = false;
      if (existing.role !== 'admin') {
        existing.role = 'admin';
        dirty = true;
        this.logger.log(`Promoted configured user to admin (${email})`);
      }
      if (!existing.passwordEncrypted) {
        const matchesConfigured = await bcrypt.compare(rawPassword, existing.passwordHash);
        if (matchesConfigured) {
          existing.passwordEncrypted = this.encryptPassword(rawPassword);
          dirty = true;
        }
      }
      if (dirty) {
        await existing.save();
      }
      return this.toSafeUser(existing);
    }

    const passwordHash = await bcrypt.hash(rawPassword, 10);
    const created = await this.userModel.create({
      name,
      email,
      passwordHash,
      passwordEncrypted: this.encryptPassword(rawPassword),
      role: 'admin',
    });

    this.logger.log(`Seeded configured admin user (${email})`);
    return this.toSafeUser(created);
  }

  async findAll(): Promise<{ items: SafeUser[]; total: number }> {
    const docs = await this.userModel.find().sort({ createdAt: -1 }).exec();
    return {
      items: docs.map((doc) => this.toSafeUser(doc)),
      total: docs.length,
    };
  }

  async create(dto: CreateUserDto): Promise<SafeUser> {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const existing = await this.userModel.findOne({ email: normalizedEmail }).exec();
    if (existing) {
      throw new ConflictException('Cette adresse e-mail est déjà utilisée');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const created = await this.userModel.create({
      name: dto.name.trim(),
      email: normalizedEmail,
      passwordHash,
      passwordEncrypted: this.encryptPassword(dto.password),
      role: dto.role ?? 'user',
    });

    return this.toSafeUser(created);
  }

  async update(id: string, dto: UpdateUserDto, actorUserId: string): Promise<SafeUser> {
    const user = await this.findById(id);
    if (!user) {
      throw new NotFoundException('Utilisateur introuvable');
    }

    if (dto.email && dto.email.trim().toLowerCase() !== user.email) {
      const normalizedEmail = dto.email.trim().toLowerCase();
      const conflict = await this.userModel
        .findOne({ email: normalizedEmail, _id: { $ne: user._id } })
        .exec();
      if (conflict) {
        throw new ConflictException('Cette adresse e-mail est déjà utilisée');
      }
      user.email = normalizedEmail;
    }

    if (dto.role && dto.role !== user.role) {
      if (user.role === 'admin' && dto.role === 'user') {
        if (user._id.toString() === actorUserId) {
          throw new BadRequestException(
            'Vous ne pouvez pas retirer vos propres droits administrateur',
          );
        }
        const adminCount = await this.userModel.countDocuments({ role: 'admin' }).exec();
        if (adminCount <= 1) {
          throw new BadRequestException('Il doit rester au moins un administrateur');
        }
      }
      user.role = dto.role;
    }

    if (dto.name !== undefined) {
      user.name = dto.name.trim();
    }

    if (dto.password) {
      user.passwordHash = await bcrypt.hash(dto.password, 10);
      user.passwordEncrypted = this.encryptPassword(dto.password);
    }

    await user.save();
    return this.toSafeUser(user);
  }

  async revealPassword(
    targetUserId: string,
    adminPassword: string,
    actorUserId: string,
  ): Promise<{ password: string }> {
    const actor = await this.findById(actorUserId);
    if (!actor || actor.role !== 'admin') {
      throw new ForbiddenException('Accès refusé');
    }

    const validAdmin = await bcrypt.compare(adminPassword, actor.passwordHash);
    if (!validAdmin) {
      throw new ForbiddenException('Mot de passe administrateur incorrect');
    }

    const target = await this.findById(targetUserId);
    if (!target) {
      throw new NotFoundException('Utilisateur introuvable');
    }

    if (!target.passwordEncrypted) {
      throw new BadRequestException(
        'Mot de passe non disponible pour cet utilisateur. Réinitialisez-le via Modifier.',
      );
    }

    return { password: this.decryptPassword(target.passwordEncrypted) };
  }

  async revealAllPasswords(
    adminPassword: string,
    actorUserId: string,
  ): Promise<{ passwords: Record<string, string | null> }> {
    const actor = await this.findById(actorUserId);
    if (!actor || actor.role !== 'admin') {
      throw new ForbiddenException('Accès refusé');
    }

    const validAdmin = await bcrypt.compare(adminPassword, actor.passwordHash);
    if (!validAdmin) {
      throw new ForbiddenException('Mot de passe administrateur incorrect');
    }

    const users = await this.userModel.find().exec();
    const passwords: Record<string, string | null> = {};
    for (const u of users) {
      if (u.passwordEncrypted) {
        try {
          passwords[u._id.toString()] = this.decryptPassword(u.passwordEncrypted);
        } catch {
          passwords[u._id.toString()] = null;
        }
      } else {
        passwords[u._id.toString()] = null;
      }
    }

    return { passwords };
  }

  async remove(id: string, actorUserId: string): Promise<{ deleted: true }> {
    const user = await this.findById(id);
    if (!user) {
      throw new NotFoundException('Utilisateur introuvable');
    }

    if (user._id.toString() === actorUserId) {
      throw new BadRequestException('Vous ne pouvez pas supprimer votre propre compte');
    }

    if (user.role === 'admin') {
      const adminCount = await this.userModel.countDocuments({ role: 'admin' }).exec();
      if (adminCount <= 1) {
        throw new BadRequestException('Impossible de supprimer le dernier administrateur');
      }
    }

    await this.userModel.deleteOne({ _id: user._id }).exec();
    return { deleted: true };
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
    const safe: SafeUser = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
    };
    if (user.createdAt) {
      safe.createdAt = user.createdAt.toISOString();
    }
    if (user.updatedAt) {
      safe.updatedAt = user.updatedAt.toISOString();
    }
    return safe;
  }
}
