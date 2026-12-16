import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, Types } from 'mongoose';
import { CategoriesService } from '../categories/categories.service';
import { CategoryDocument } from '../categories/schemas/category.schema';
import { isFutureUtcDate, parseIsoDateToUtc, toIsoDateString } from '../common/date.util';
import { computeFingerprint } from '../common/fingerprint.util';
import { fromMillimes, toMillimes, toPositiveMillimes } from '../common/money.util';
import { escapeRegex, normalizeWhitespace } from '../common/text.util';
import { GroupsService } from '../groups/groups.service';
import { GroupDocument } from '../groups/schemas/group.schema';
import { CreateEntryDto, QueryEntriesDto, UpdateEntryDto } from './dto/entry.dto';
import { Entry, EntryDocument } from './schemas/entry.schema';

export interface EntryCategorySummary {
  id: string;
  name: string;
  color: string;
  isArchived: boolean;
}

export interface EntryView {
  id: string;
  date: string;
  amount: string;
  description: string;
  categoryId: string | null;
  category: EntryCategorySummary | null;
  groupId: string | null;
  createdBy: string;
  importBatchId: string | null;
  isImported: boolean;
  createdAt?: string;
  updatedAt?: string;
}

interface AggregatedEntryItem extends Entry {
  _id: Types.ObjectId;
  categoryDocs?: CategoryDocument[];
}

export interface PaginatedEntriesView {
  items: EntryView[];
  total: number;
  sumAmount: string;
  page: number;
  limit: number;
}

@Injectable()
export class EntriesService {
  constructor(
    @InjectModel(Entry.name) private readonly entryModel: Model<EntryDocument>,
    private readonly categoriesService: CategoriesService,
    private readonly groupsService: GroupsService,
  ) {}

  private async resolveCategoryForWrite(
    categoryId: string,
    allowAlreadyAssignedId?: string | null,
  ): Promise<CategoryDocument> {
    const category = await this.categoriesService.findByIdDoc(categoryId);
    if (!category) {
      throw new BadRequestException('Catégorie introuvable');
    }
    if (category.isArchived && category._id.toString() !== allowAlreadyAssignedId) {
      throw new BadRequestException('Cette catégorie est archivée et ne peut pas être sélectionnée');
    }
    return category;
  }

  private parseAndValidateDate(isoDate: string): Date {
    let parsed: Date;
    try {
      parsed = parseIsoDateToUtc(isoDate);
    } catch {
      throw new BadRequestException('Date invalide (format attendu : YYYY-MM-DD)');
    }
    if (isFutureUtcDate(parsed)) {
      throw new BadRequestException('La date ne peut pas être dans le futur');
    }
    return parsed;
  }

  private parseAndValidateAmount(amountStr: string): number {
    try {
      return toPositiveMillimes(amountStr);
    } catch {
      throw new BadRequestException(
        'Le montant doit être strictement supérieur à 0 (max 3 décimales)',
      );
    }
  }

  private async resolveGroupForWrite(
    groupId: string,
    allowAlreadyAssignedId?: string | null,
  ): Promise<GroupDocument> {
    const group = await this.groupsService.findByIdDoc(groupId);
    if (!group) {
      throw new BadRequestException('Groupe introuvable');
    }
    if (group.isArchived && group._id.toString() !== allowAlreadyAssignedId) {
      throw new BadRequestException('Ce groupe est archivé et ne peut pas être sélectionné');
    }
    if (
      group.closedAt !== null &&
      group.closedAt !== undefined &&
      group._id.toString() !== allowAlreadyAssignedId
    ) {
      throw new BadRequestException(
        'Ce groupe est clôturé : impossible d’y ajouter une nouvelle entrée',
      );
    }
    if (group.scope === 'extract') {
      throw new BadRequestException(
        'Ce groupe est réservé aux sorties uniquement. Modifiez son type pour y associer des entrées.',
      );
    }
    return group;
  }

  async findAll(query: QueryEntriesDto): Promise<PaginatedEntriesView> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const match: FilterQuery<EntryDocument> = { deletedAt: null };

    if (query.from || query.to) {
      const dateFilter: Record<string, Date> = {};
      if (query.from) {
        try {
          dateFilter.$gte = parseIsoDateToUtc(query.from);
        } catch {
          throw new BadRequestException('Date "from" invalide');
        }
      }
      if (query.to) {
        try {
          dateFilter.$lte = parseIsoDateToUtc(query.to);
        } catch {
          throw new BadRequestException('Date "to" invalide');
        }
      }
      match.date = dateFilter;
    }

    if (query.q && query.q.trim().length > 0) {
      const trimmedQ = query.q.trim();
      const descCond = {
        description: {
          $regex: escapeRegex(trimmedQ),
          $options: 'i',
        },
      };
      let numericMillimes: number | null = null;
      try {
        const parsed = toMillimes(trimmedQ.replace(/\s+/g, ''));
        if (parsed > 0) numericMillimes = parsed;
      } catch {
        numericMillimes = null;
      }
      if (numericMillimes !== null) {
        match.$or = [descCond, { amount: numericMillimes }];
      } else {
        match.description = descCond.description;
      }
    }

    if (query.groupId) {
      match.groupId = new Types.ObjectId(query.groupId);
    }

    if (query.categoryIds && query.categoryIds.trim().length > 0) {
      const ids = query.categoryIds
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      for (const id of ids) {
        if (!Types.ObjectId.isValid(id)) {
          throw new BadRequestException('Filtre catégorie invalide');
        }
      }
      if (ids.length > 0) {
        match.categoryId = { $in: ids.map((id) => new Types.ObjectId(id)) };
      }
    } else if (query.categoryId) {
      match.categoryId = new Types.ObjectId(query.categoryId);
    }

    if (query.importBatchId) {
      if (!Types.ObjectId.isValid(query.importBatchId)) {
        throw new BadRequestException('Identifiant de lot invalide');
      }
      match.importBatchId = new Types.ObjectId(query.importBatchId);
    }

    const [facetResult] = await this.entryModel
      .aggregate<{
        metadata: Array<{ total: number; sumMillimes: number }>;
        items: AggregatedEntryItem[];
      }>([
        { $match: match },
        {
          $facet: {
            metadata: [
              {
                $group: {
                  _id: null,
                  total: { $sum: 1 },
                  sumMillimes: { $sum: '$amount' },
                },
              },
            ],
            items: [
              { $sort: { date: -1, createdAt: -1, _id: -1 } },
              { $skip: (page - 1) * limit },
              { $limit: limit },
              {
                $lookup: {
                  from: 'categories',
                  localField: 'categoryId',
                  foreignField: '_id',
                  as: 'categoryDocs',
                },
              },
            ],
          },
        },
      ])
      .exec();

    const meta = facetResult?.metadata?.[0] ?? { total: 0, sumMillimes: 0 };
    const docs = facetResult?.items ?? [];

    return {
      items: docs.map((d) => this.toView(d, d.categoryDocs?.[0] ?? null)),
      total: meta.total,
      sumAmount: fromMillimes(meta.sumMillimes),
      page,
      limit,
    };
  }

  async create(dto: CreateEntryDto, userId: string): Promise<EntryView> {
    const date = this.parseAndValidateDate(dto.date);
    const amountMillimes = this.parseAndValidateAmount(dto.amount);
    const description = normalizeWhitespace(dto.description);
    const group = dto.groupId ? await this.resolveGroupForWrite(dto.groupId) : null;
    const category = dto.categoryId ? await this.resolveCategoryForWrite(dto.categoryId) : null;

    const fingerprint = computeFingerprint(
      'entry',
      toIsoDateString(date),
      amountMillimes,
      description,
    );

    const created = await this.entryModel.create({
      date,
      amount: amountMillimes,
      description,
      categoryId: category ? category._id : null,
      groupId: group ? group._id : null,
      createdBy: new Types.ObjectId(userId),
      importBatchId: null,
      fingerprint,
      deletedAt: null,
    });

    return this.toView(created, category);
  }

  async update(id: string, dto: UpdateEntryDto): Promise<EntryView> {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Entrée introuvable');
    }

    const doc = await this.entryModel
      .findOne({ _id: new Types.ObjectId(id), deletedAt: null })
      .exec();
    if (!doc) {
      throw new NotFoundException('Entrée introuvable');
    }

    if (dto.date !== undefined) {
      doc.date = this.parseAndValidateDate(dto.date);
    }
    if (dto.amount !== undefined) {
      doc.amount = this.parseAndValidateAmount(dto.amount);
    }
    if (dto.description !== undefined) {
      doc.description = normalizeWhitespace(dto.description);
    }
    if (dto.groupId !== undefined) {
      if (dto.groupId === null) {
        doc.groupId = null;
      } else {
        const group = await this.resolveGroupForWrite(
          dto.groupId,
          doc.groupId ? doc.groupId.toString() : null,
        );
        doc.groupId = group._id;
      }
    }

    let resolvedCategory: CategoryDocument | null = null;
    if (dto.categoryId !== undefined) {
      if (dto.categoryId === null) {
        doc.categoryId = null;
      } else {
        resolvedCategory = await this.resolveCategoryForWrite(
          dto.categoryId,
          doc.categoryId ? doc.categoryId.toString() : null,
        );
        doc.categoryId = resolvedCategory._id;
      }
    } else if (doc.categoryId) {
      resolvedCategory = await this.categoriesService.findByIdDoc(doc.categoryId.toString());
    }

    doc.fingerprint = computeFingerprint(
      'entry',
      toIsoDateString(doc.date),
      doc.amount,
      doc.description,
    );

    await doc.save();
    return this.toView(doc, resolvedCategory);
  }

  async softDelete(id: string): Promise<{ deleted: true }> {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Entrée introuvable');
    }

    const doc = await this.entryModel
      .findOne({ _id: new Types.ObjectId(id), deletedAt: null })
      .exec();
    if (!doc) {
      throw new NotFoundException('Entrée introuvable');
    }

    doc.deletedAt = new Date();
    await doc.save();
    return { deleted: true };
  }

  toView(
    doc: EntryDocument | AggregatedEntryItem,
    categoryDoc?: CategoryDocument | null,
  ): EntryView {
    const cat = categoryDoc ?? null;
    return {
      id: doc._id.toString(),
      date: toIsoDateString(new Date(doc.date)),
      amount: fromMillimes(doc.amount),
      description: doc.description,
      categoryId: doc.categoryId ? doc.categoryId.toString() : null,
      category: cat
        ? {
            id: cat._id.toString(),
            name: cat.name,
            color: cat.color,
            isArchived: cat.isArchived,
          }
        : null,
      groupId: doc.groupId ? doc.groupId.toString() : null,
      createdBy: doc.createdBy.toString(),
      importBatchId: doc.importBatchId ? doc.importBatchId.toString() : null,
      isImported: doc.importBatchId !== null && doc.importBatchId !== undefined,
      ...(doc.createdAt ? { createdAt: new Date(doc.createdAt).toISOString() } : {}),
      ...(doc.updatedAt ? { updatedAt: new Date(doc.updatedAt).toISOString() } : {}),
    };
  }
}
