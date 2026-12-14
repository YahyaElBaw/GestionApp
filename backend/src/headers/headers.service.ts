import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CreateHeaderDto, UpdateHeaderDto } from './dto/header.dto';
import { HeaderAlignment, PdfHeader, PdfHeaderDocument } from './schemas/pdf-header.schema';

export interface PdfHeaderView {
  id: string;
  name: string;
  title: string;
  subtitle: string;
  details: string;
  showLogo: boolean;
  accentColor: string;
  alignment: HeaderAlignment;
  isDefault: boolean;
}

@Injectable()
export class HeadersService {
  constructor(
    @InjectModel(PdfHeader.name)
    private readonly headerModel: Model<PdfHeaderDocument>,
  ) {}

  toView(doc: PdfHeaderDocument): PdfHeaderView {
    return {
      id: doc._id.toString(),
      name: doc.name,
      title: doc.title,
      subtitle: doc.subtitle ?? '',
      details: doc.details ?? '',
      showLogo: doc.showLogo ?? true,
      accentColor: doc.accentColor ?? '#4F46E5',
      alignment: doc.alignment ?? 'left',
      isDefault: doc.isDefault ?? false,
    };
  }

  async findAll(): Promise<{ items: PdfHeaderView[] }> {
    const docs = await this.headerModel.find().sort({ isDefault: -1, name: 1 }).exec();
    return { items: docs.map((d) => this.toView(d)) };
  }

  async findById(id: string): Promise<PdfHeaderView | null> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException("Identifiant d'en-tête invalide");
    }
    const doc = await this.headerModel.findById(id).exec();
    return doc ? this.toView(doc) : null;
  }

  async create(dto: CreateHeaderDto): Promise<PdfHeaderView> {
    if (dto.isDefault) {
      await this.headerModel.updateMany({}, { $set: { isDefault: false } }).exec();
    }
    const created = await this.headerModel.create({
      name: dto.name,
      title: dto.title,
      subtitle: dto.subtitle ?? '',
      details: dto.details ?? '',
      showLogo: dto.showLogo ?? true,
      accentColor: dto.accentColor ?? '#4F46E5',
      alignment: dto.alignment ?? 'left',
      isDefault: dto.isDefault ?? false,
    });
    return this.toView(created);
  }

  async update(id: string, dto: UpdateHeaderDto): Promise<PdfHeaderView> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException("Identifiant d'en-tête invalide");
    }
    if (dto.isDefault) {
      await this.headerModel
        .updateMany({ _id: { $ne: new Types.ObjectId(id) } }, { $set: { isDefault: false } })
        .exec();
    }
    const updated = await this.headerModel
      .findByIdAndUpdate(id, { $set: dto }, { new: true })
      .exec();
    if (!updated) {
      throw new NotFoundException('En-tête introuvable');
    }
    return this.toView(updated);
  }

  async remove(id: string): Promise<{ deleted: true; id: string }> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException("Identifiant d'en-tête invalide");
    }
    const res = await this.headerModel.findByIdAndDelete(id).exec();
    if (!res) {
      throw new NotFoundException('En-tête introuvable');
    }
    return { deleted: true, id };
  }
}
