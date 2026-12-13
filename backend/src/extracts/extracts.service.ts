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
import { CreateExtractDto, QueryExtractsDto, UpdateExtractDto } from './dto/extract.dto';
import { Extract, ExtractDocument } from './schemas/extract.schema';

export interface ExtractCategorySummary {
  id: string;
  name: string;
  color: string;
  isArchived: boolean;
}

export interface ExtractGroupSummary {
  id: string;
  name: string;
  isArchived: boolean;
  isClosed: boolean;
}

export interface ExtractView {
  id: string;
  date: string;
  amount: string;
  description: string;
  categoryId: string;
  category: ExtractCategorySummary | null;
  groupId: string | null;
  group: ExtractGroupSummary | null;
  createdBy: string;
  importBatchId: string | null;
  isImported: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface PaginatedExtractsView {
  items: ExtractView[];
  total: number;
  sumAmount: string;
  page: number;
  limit: number;
}

interface AggregatedExtractItem extends Extract {
  _id: Types.ObjectId;
  categoryDocs?: CategoryDocument[];
  groupDocs?: GroupDocument[];
}

@Injectable()
export class ExtractsService {
  constructor(
    @InjectModel(Extract.name)
    private readonly extractModel: Model<ExtractDocument>,
    private readonly categoriesService: CategoriesService,
    private readonly groupsService: GroupsService,
  ) {}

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

  private async resolveCategoryForWrite(
    categoryId: string,
    allowAlreadyAssignedId?: string,
  ): Promise<CategoryDocument> {
    const category = await this.categoriesService.findByIdDoc(categoryId);
    if (!category) {
      throw new BadRequestException('Catégorie introuvable');
    }
    if (category.isArchived && category._id.toString() !== allowAlreadyAssignedId) {
      throw new BadRequestException(
        'Cette catégorie est archivée et ne peut pas être sélectionnée',
      );
    }
    return category;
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
        'Ce groupe est clôturé : impossible d’y ajouter une nouvelle sortie',
      );
    }
    if (group.scope === 'entry') {
      throw new BadRequestException(
        'Ce groupe est réservé aux entrées uniquement. Modifiez son type pour y associer des sorties.',
      );
    }
    return group;
  }

  async findAll(query: QueryExtractsDto): Promise<PaginatedExtractsView> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const match: FilterQuery<ExtractDocument> = { deletedAt: null };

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

    if (query.categoryIds && query.categoryIds.length > 0) {
      match.categoryId = {
        $in: query.categoryIds.map((id) => new Types.ObjectId(id)),
      };
    } else if (query.categoryId) {
      match.categoryId = new Types.ObjectId(query.categoryId);
    }

    if (query.groupId) {
      match.groupId = new Types.ObjectId(query.groupId);
    }

    if (query.importBatchId) {
      if (!Types.ObjectId.isValid(query.importBatchId)) {
        throw new BadRequestException('Identifiant de lot invalide');
      }
      match.importBatchId = new Types.ObjectId(query.importBatchId);
    }

    const [facetResult] = await this.extractModel
      .aggregate<{
        metadata: Array<{ total: number; sumMillimes: number }>;
        items: AggregatedExtractItem[];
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
              {
                $lookup: {
                  from: 'groups',
                  localField: 'groupId',
                  foreignField: '_id',
                  as: 'groupDocs',
                },
              },
            ],
          },
        },
      ])
      .exec();

    const meta = facetResult?.metadata?.[0] ?? { total: 0, sumMillimes: 0 };
    const items = facetResult?.items ?? [];

    return {
      items: items.map((item) =>
        this.toView(item, item.categoryDocs?.[0] ?? null, item.groupDocs?.[0] ?? null),
      ),
      total: meta.total,
      sumAmount: fromMillimes(meta.sumMillimes),
      page,
      limit,
    };
  }

  async create(dto: CreateExtractDto, userId: string): Promise<ExtractView> {
    const date = this.parseAndValidateDate(dto.date);
    const amountMillimes = this.parseAndValidateAmount(dto.amount);
    const description = normalizeWhitespace(dto.description);
    const category = await this.resolveCategoryForWrite(dto.categoryId);
    const group = dto.groupId ? await this.resolveGroupForWrite(dto.groupId) : null;

    const fingerprint = computeFingerprint(
      'extract',
      toIsoDateString(date),
      amountMillimes,
      description,
    );

    const created = await this.extractModel.create({
      date,
      amount: amountMillimes,
      description,
      categoryId: category._id,
      groupId: group ? group._id : null,
      createdBy: new Types.ObjectId(userId),
      importBatchId: null,
      fingerprint,
      deletedAt: null,
    });

    return this.toView(created, category, group);
  }

  async update(id: string, dto: UpdateExtractDto): Promise<ExtractView> {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Sortie introuvable');
    }

    const doc = await this.extractModel
      .findOne({ _id: new Types.ObjectId(id), deletedAt: null })
      .exec();
    if (!doc) {
      throw new NotFoundException('Sortie introuvable');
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

    let category = await this.categoriesService.findByIdDoc(doc.categoryId.toString());
    if (dto.categoryId !== undefined) {
      category = await this.resolveCategoryForWrite(dto.categoryId, doc.categoryId.toString());
      doc.categoryId = category._id;
    }

    let group = doc.groupId ? await this.groupsService.findByIdDoc(doc.groupId.toString()) : null;
    if (dto.groupId !== undefined) {
      if (dto.groupId === null) {
        doc.groupId = null;
        group = null;
      } else {
        group = await this.resolveGroupForWrite(
          dto.groupId,
          doc.groupId ? doc.groupId.toString() : null,
        );
        doc.groupId = group._id;
      }
    }

    doc.fingerprint = computeFingerprint(
      'extract',
      toIsoDateString(doc.date),
      doc.amount,
      doc.description,
    );

    await doc.save();
    return this.toView(doc, category, group);
  }

  async softDelete(id: string): Promise<{ deleted: true }> {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Sortie introuvable');
    }

    const doc = await this.extractModel
      .findOne({ _id: new Types.ObjectId(id), deletedAt: null })
      .exec();
    if (!doc) {
      throw new NotFoundException('Sortie introuvable');
    }

    doc.deletedAt = new Date();
    await doc.save();
    return { deleted: true };
  }

  toView(
    doc: Pick<
      Extract,
      | 'date'
      | 'amount'
      | 'description'
      | 'categoryId'
      | 'groupId'
      | 'createdBy'
      | 'importBatchId'
      | 'createdAt'
      | 'updatedAt'
    > & { _id: Types.ObjectId },
    category: CategoryDocument | null,
    group: GroupDocument | null,
  ): ExtractView {
    return {
      id: doc._id.toString(),
      date: toIsoDateString(new Date(doc.date)),
      amount: fromMillimes(doc.amount),
      description: doc.description,
      categoryId: doc.categoryId.toString(),
      category: category
        ? {
            id: category._id.toString(),
            name: category.name,
            color: category.color,
            isArchived: category.isArchived,
          }
        : null,
      groupId: doc.groupId ? doc.groupId.toString() : null,
      group: group
        ? {
            id: group._id.toString(),
            name: group.name,
            isArchived: group.isArchived,
            isClosed: group.closedAt !== null && group.closedAt !== undefined,
          }
        : null,
      createdBy: doc.createdBy.toString(),
      importBatchId: doc.importBatchId ? doc.importBatchId.toString() : null,
      isImported: doc.importBatchId !== null && doc.importBatchId !== undefined,
      ...(doc.createdAt ? { createdAt: new Date(doc.createdAt).toISOString() } : {}),
      ...(doc.updatedAt ? { updatedAt: new Date(doc.updatedAt).toISOString() } : {}),
    };
  }
}
