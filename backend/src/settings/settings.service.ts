import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import * as fs from 'fs';
import { Model } from 'mongoose';
import * as path from 'path';
import { UpdateSettingsDto } from './dto/settings.dto';
import { Settings, SettingsDocument } from './schemas/settings.schema';

export interface SettingsView {
  id: string;
  companyName: string;
  address: string;
  phone: string;
  logoUrl: string | null;
  currency: string;
  updatedAt?: string;
}

export interface UploadedLogoFile {
  mimetype: string;
  size: number;
  buffer: Buffer;
  originalname: string;
}

const MAX_LOGO_BYTES = 1024 * 1024; // 1 MB

function detectImageType(buffer: Buffer): 'png' | 'jpg' | null {
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'png';
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }
  return null;
}

@Injectable()
export class SettingsService {
  private readonly uploadsDir: string;

  constructor(
    @InjectModel(Settings.name)
    private readonly settingsModel: Model<SettingsDocument>,
  ) {
    this.uploadsDir = path.resolve(process.cwd(), 'uploads');
  }

  async getOrCreateDoc(): Promise<SettingsDocument> {
    let doc = await this.settingsModel.findOne().exec();
    if (!doc) {
      doc = await this.settingsModel.create({
        companyName: 'Gestion',
        address: '',
        phone: '',
        logoPath: null,
        currency: 'TND',
      });
    }
    return doc;
  }

  async getSettings(): Promise<SettingsView> {
    const doc = await this.getOrCreateDoc();
    return this.toView(doc);
  }

  async updateSettings(dto: UpdateSettingsDto): Promise<SettingsView> {
    const doc = await this.getOrCreateDoc();

    if (dto.companyName !== undefined) {
      doc.companyName = dto.companyName;
    }
    if (dto.address !== undefined) {
      doc.address = dto.address;
    }
    if (dto.phone !== undefined) {
      doc.phone = dto.phone;
    }
    if (dto.currency !== undefined) {
      doc.currency = dto.currency;
    }

    await doc.save();
    return this.toView(doc);
  }

  async saveLogo(file?: UploadedLogoFile): Promise<SettingsView> {
    if (!file || !file.buffer) {
      throw new BadRequestException('Aucun fichier logo fourni');
    }
    if (file.size > MAX_LOGO_BYTES || file.buffer.length > MAX_LOGO_BYTES) {
      throw new BadRequestException('Le logo ne doit pas dépasser 1 Mo');
    }

    const allowedMimes = ['image/png', 'image/jpeg', 'image/jpg'];
    const detectedType = detectImageType(file.buffer);
    if (!allowedMimes.includes(file.mimetype) || !detectedType) {
      throw new BadRequestException('Format de logo invalide (PNG ou JPG uniquement)');
    }

    const mimeType = detectedType === 'png' ? 'image/png' : 'image/jpeg';
    const dataUri = `data:${mimeType};base64,${file.buffer.toString('base64')}`;

    const doc = await this.getOrCreateDoc();
    doc.logoDataUri = dataUri;
    doc.logoPath = null;
    await doc.save();

    return this.toView(doc);
  }

  async getLogoBuffer(): Promise<{ buffer: Buffer; mimeType: string } | null> {
    const doc = await this.getOrCreateDoc();
    if (doc.logoDataUri) {
      const match = /^data:(image\/(?:png|jpeg));base64,(.+)$/.exec(doc.logoDataUri);
      if (match) {
        return {
          mimeType: match[1],
          buffer: Buffer.from(match[2], 'base64'),
        };
      }
    }
    if (!doc.logoPath || !fs.existsSync(doc.logoPath)) {
      return null;
    }
    const buffer = fs.readFileSync(doc.logoPath);
    const detected = detectImageType(buffer);
    const mimeType = detected === 'png' ? 'image/png' : 'image/jpeg';
    return { buffer, mimeType };
  }

  async getLogoDataUri(): Promise<string | null> {
    const doc = await this.getOrCreateDoc();
    if (doc.logoDataUri) {
      return doc.logoDataUri;
    }
    const logo = await this.getLogoBuffer();
    if (!logo) {
      return null;
    }
    return `data:${logo.mimeType};base64,${logo.buffer.toString('base64')}`;
  }

  toView(doc: SettingsDocument): SettingsView {
    const hasLogo = Boolean(doc.logoDataUri || (doc.logoPath && fs.existsSync(doc.logoPath)));
    const versionParam = doc.updatedAt ? `?v=${doc.updatedAt.getTime()}` : '';
    return {
      id: doc._id.toString(),
      companyName: doc.companyName,
      address: doc.address,
      phone: doc.phone,
      logoUrl: hasLogo ? `/settings/logo-file${versionParam}` : null,
      currency: doc.currency || 'TND',
      ...(doc.updatedAt ? { updatedAt: doc.updatedAt.toISOString() } : {}),
    };
  }
}
