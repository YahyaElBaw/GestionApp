import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import { normalizeWhitespace } from '../common/text.util';
import { Extract, ExtractDocument } from '../extracts/schemas/extract.schema';
import { CreateCategoryDto, UpdateCategoryDto } from './dto/category.dto';
import { Category, CategoryDocument } from './schemas/category.schema';

export interface CategoryDtoView {
  id: string;
  name: string;
  color: string;
  isArchived: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export const DEFAULT_CATEGORIES: Array<{ name: string; color: string }> = [
  { name: 'Loyer', color: '#6366f1' },
  { name: 'Salaires', color: '#10b981' },
  { name: 'Fournitures', color: '#f59e0b' },
  { name: 'Transport', color: '#3b82f6' },
  { name: 'Électricité/Eau', color: '#06b6d4' },
  { name: 'Internet/Téléphone', color: '#8b5cf6' },
  { name: 'Maintenance', color: '#f97316' },
  { name: 'Divers', color: '#64748b' },
];

@Injectable()
export class CategoriesService implements OnModuleInit {
  private readonly logger = new Logger(CategoriesService.name);

  constructor(
    @InjectModel(Category.name)
    private readonly categoryModel: Model<CategoryDocument>,
    @InjectModel(Extract.name)
    private readonly extractModel: Model<ExtractDocument>,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.ensureDefaultCategories();
  }

  async ensureDefaultCategories(): Promise<void> {
    const count = await this.categoryModel.countDocuments().exec();
    if (count > 0) {
      return;
    }

    await this.categoryModel.insertMany(
      DEFAULT_CATEGORIES.map((item) => ({
        name: item.name,
        nameLower: item.name.toLowerCase(),
        color: item.color,
        isArchived: false,
      })),
    );
    this.logger.log(`Seeded ${DEFAULT_CATEGORIES.length} default categories`);
  }

  async findAll(includeArchived = false): Promise<{
    items: CategoryDtoView[];
    total: number;
  }> {
    const filter = includeArchived ? {} : { isArchived: false };
    const docs = await this.categoryModel.find(filter).sort({ isArchived: 1, nameLower: 1 }).exec();
    return {
      items: docs.map((d) => this.toView(d)),
      total: docs.length,
    };
  }

  async findAllDocs(session?: ClientSession): Promise<CategoryDocument[]> {
    const query = this.categoryModel.find();
    if (session) {
      query.session(session);
    }
    return query.exec();
  }

  async findByIdDoc(id: string, session?: ClientSession): Promise<CategoryDocument | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    const query = this.categoryModel.findById(id);
    if (session) {
      query.session(session);
    }
    return query.exec();
  }

  async create(dto: CreateCategoryDto, session?: ClientSession): Promise<CategoryDtoView> {
    const cleanName = normalizeWhitespace(dto.name);
    const nameLower = cleanName.toLowerCase();

    const existingQuery = this.categoryModel.findOne({ nameLower });
    if (session) {
      existingQuery.session(session);
    }
    const existing = await existingQuery.exec();
    if (existing) {
      throw new ConflictException('Une catégorie avec ce nom existe déjà');
    }

    const [created] = await this.categoryModel.create(
      [
        {
          name: cleanName,
          nameLower,
          color: dto.color ?? '#64748b',
          isArchived: false,
        },
      ],
      session ? { session } : undefined,
    );

    return this.toView(created);
  }

  async update(id: string, dto: UpdateCategoryDto): Promise<CategoryDtoView> {
    const doc = await this.findByIdDoc(id);
    if (!doc) {
      throw new NotFoundException('Catégorie introuvable');
    }

    if (dto.name !== undefined) {
      const cleanName = normalizeWhitespace(dto.name);
      const nameLower = cleanName.toLowerCase();
      if (nameLower !== doc.nameLower) {
        const conflict = await this.categoryModel
          .findOne({ nameLower, _id: { $ne: doc._id } })
          .exec();
        if (conflict) {
          throw new ConflictException('Une catégorie avec ce nom existe déjà');
        }
        doc.name = cleanName;
        doc.nameLower = nameLower;
      } else {
        doc.name = cleanName;
      }
    }

    if (dto.color !== undefined) {
      doc.color = dto.color;
    }

    await doc.save();
    return this.toView(doc);
  }

  async setArchived(id: string, isArchived: boolean): Promise<CategoryDtoView> {
    const doc = await this.findByIdDoc(id);
    if (!doc) {
      throw new NotFoundException('Catégorie introuvable');
    }
    doc.isArchived = isArchived;
    await doc.save();
    return this.toView(doc);
  }

  async remove(id: string): Promise<{ deleted: true }> {
    const doc = await this.findByIdDoc(id);
    if (!doc) {
      throw new NotFoundException('Catégorie introuvable');
    }

    // Rule R6: Cannot delete a category used by at least one non-deleted extract
    const usedCount = await this.extractModel
      .countDocuments({ categoryId: doc._id, deletedAt: null })
      .exec();
    if (usedCount > 0) {
      throw new ConflictException(
        "Impossible de supprimer cette catégorie car elle est utilisée par au moins une sortie. Vous pouvez l'archiver.",
      );
    }

    await this.categoryModel.deleteOne({ _id: doc._id }).exec();
    return { deleted: true };
  }

  toView(doc: CategoryDocument): CategoryDtoView {
    return {
      id: doc._id.toString(),
      name: doc.name,
      color: doc.color,
      isArchived: doc.isArchived,
      ...(doc.createdAt ? { createdAt: doc.createdAt.toISOString() } : {}),
      ...(doc.updatedAt ? { updatedAt: doc.updatedAt.toISOString() } : {}),
    };
  }
}
