import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import { CategoryDocument } from '../categories/schemas/category.schema';
import { isFutureUtcDate, parseIsoDateToUtc, toIsoDateString } from '../common/date.util';
import { fromMillimes, toMillimes } from '../common/money.util';
import { normalizeWhitespace } from '../common/text.util';
import { Extract, ExtractDocument } from '../extracts/schemas/extract.schema';
import { CreateGroupDto, UpdateGroupDto } from './dto/group.dto';
import { Group, GroupDocument } from './schemas/group.schema';

export interface GroupDtoView {
  id: string;
  name: string;
  createdDate: string;
  closedAt: string | null;
  isClosed: boolean;
  amount: string;
  spentAmount: string;
  remainingAmount: string;
  extractsCount: number;
  isArchived: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface GroupDetailExtractItem {
  id: string;
  date: string;
  description: string;
  amount: string;
  categoryId: string;
  category: {
    id: string;
    name: string;
    color: string;
    isArchived: boolean;
  } | null;
}

export interface GroupDetailView {
  group: GroupDtoView;
  extracts: GroupDetailExtractItem[];
}

interface AggregatedGroupDoc extends Group {
  _id: Types.ObjectId;
  spentMillimes?: number;
  extractsCount?: number;
}

interface LookedUpExtract extends Extract {
  _id: Types.ObjectId;
  categoryDocs?: CategoryDocument[];
}

@Injectable()
export class GroupsService {
  constructor(
    @InjectModel(Group.name)
    private readonly groupModel: Model<GroupDocument>,
    @InjectModel(Extract.name)
    private readonly extractModel: Model<ExtractDocument>,
  ) {}

  private parseGroupDate(isoDate: string, allowFuture = false): Date {
    let parsed: Date;
    try {
      parsed = parseIsoDateToUtc(isoDate);
    } catch {
      throw new BadRequestException('Date invalide (format attendu : YYYY-MM-DD)');
    }
    if (!allowFuture && isFutureUtcDate(parsed)) {
      throw new BadRequestException('La date ne peut pas être dans le futur');
    }
    return parsed;
  }

  private parseNonNegativeAmount(amountStr: string): number {
    let millimes: number;
    try {
      millimes = toMillimes(amountStr);
    } catch {
      throw new BadRequestException('Montant invalide (max 3 décimales)');
    }
    if (millimes < 0) {
      throw new BadRequestException('Le montant ne peut pas être négatif');
    }
    return millimes;
  }

  private todayUtc(): Date {
    const now = new Date();
    return new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0),
    );
  }

  async findAll(includeArchived = false): Promise<{
    items: GroupDtoView[];
    total: number;
  }> {
    const match = includeArchived ? {} : { isArchived: false };
    const docs = await this.groupModel
      .aggregate<AggregatedGroupDoc>([
        { $match: match },
        {
          $lookup: {
            from: 'extracts',
            let: { gid: '$_id' },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [{ $eq: ['$groupId', '$$gid'] }, { $eq: ['$deletedAt', null] }],
                  },
                },
              },
              {
                $group: {
                  _id: null,
                  spentMillimes: { $sum: '$amount' },
                  extractsCount: { $sum: 1 },
                },
              },
            ],
            as: 'stats',
          },
        },
        {
          $addFields: {
            spentMillimes: {
              $ifNull: [{ $arrayElemAt: ['$stats.spentMillimes', 0] }, 0],
            },
            extractsCount: {
              $ifNull: [{ $arrayElemAt: ['$stats.extractsCount', 0] }, 0],
            },
          },
        },
        { $sort: { isArchived: 1, closedAt: 1, createdDate: -1, createdAt: -1 } },
      ])
      .exec();

    return {
      items: docs.map((d) => this.toView(d, d.spentMillimes ?? 0, d.extractsCount ?? 0)),
      total: docs.length,
    };
  }

  async findDetail(id: string): Promise<GroupDetailView> {
    const doc = await this.findByIdDoc(id);
    if (!doc) {
      throw new NotFoundException('Groupe introuvable');
    }

    const extractDocs = await this.extractModel
      .aggregate<LookedUpExtract>([
        { $match: { groupId: doc._id, deletedAt: null } },
        { $sort: { date: -1, createdAt: -1, _id: -1 } },
        {
          $lookup: {
            from: 'categories',
            localField: 'categoryId',
            foreignField: '_id',
            as: 'categoryDocs',
          },
        },
      ])
      .exec();

    const [aggStats] = await this.extractModel
      .aggregate<{ spentMillimes: number; count: number }>([
        { $match: { groupId: doc._id, deletedAt: null } },
        {
          $group: {
            _id: null,
            spentMillimes: { $sum: '$amount' },
            count: { $sum: 1 },
          },
        },
      ])
      .exec();

    const spentMillimes = aggStats?.spentMillimes ?? 0;
    const count = aggStats?.count ?? 0;

    return {
      group: this.toView(doc, spentMillimes, count),
      extracts: extractDocs.map((ex) => {
        const cat = ex.categoryDocs?.[0];
        return {
          id: ex._id.toString(),
          date: toIsoDateString(new Date(ex.date)),
          description: ex.description,
          amount: fromMillimes(ex.amount),
          categoryId: ex.categoryId.toString(),
          category: cat
            ? {
                id: cat._id.toString(),
                name: cat.name,
                color: cat.color,
                isArchived: cat.isArchived,
              }
            : null,
        };
      }),
    };
  }

  async findAllDocs(session?: ClientSession): Promise<GroupDocument[]> {
    const query = this.groupModel.find();
    if (session) {
      query.session(session);
    }
    return query.exec();
  }

  async findByIdDoc(id: string, session?: ClientSession): Promise<GroupDocument | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    const query = this.groupModel.findById(id);
    if (session) {
      query.session(session);
    }
    return query.exec();
  }

  async create(dto: CreateGroupDto, session?: ClientSession): Promise<GroupDtoView> {
    const cleanName = normalizeWhitespace(dto.name);
    const nameLower = cleanName.toLowerCase();

    const existingQuery = this.groupModel.findOne({ nameLower });
    if (session) {
      existingQuery.session(session);
    }
    const existing = await existingQuery.exec();
    if (existing) {
      throw new ConflictException('Un groupe avec ce nom existe déjà');
    }

    const createdDate = dto.createdDate
      ? this.parseGroupDate(dto.createdDate, true)
      : this.todayUtc();
    const closedAt = dto.closedAt ? this.parseGroupDate(dto.closedAt, true) : null;
    const amountMillimes = dto.amount !== undefined ? this.parseNonNegativeAmount(dto.amount) : 0;

    const [created] = await this.groupModel.create(
      [
        {
          name: cleanName,
          nameLower,
          createdDate,
          closedAt,
          amount: amountMillimes,
          isArchived: false,
        },
      ],
      session ? { session } : undefined,
    );

    return this.toView(created, 0, 0);
  }

  async update(id: string, dto: UpdateGroupDto): Promise<GroupDtoView> {
    const doc = await this.findByIdDoc(id);
    if (!doc) {
      throw new NotFoundException('Groupe introuvable');
    }

    if (dto.name !== undefined) {
      const cleanName = normalizeWhitespace(dto.name);
      const nameLower = cleanName.toLowerCase();
      if (nameLower !== doc.nameLower) {
        const conflict = await this.groupModel.findOne({ nameLower, _id: { $ne: doc._id } }).exec();
        if (conflict) {
          throw new ConflictException('Un groupe avec ce nom existe déjà');
        }
        doc.name = cleanName;
        doc.nameLower = nameLower;
      } else {
        doc.name = cleanName;
      }
    }

    if (dto.createdDate !== undefined) {
      doc.createdDate = this.parseGroupDate(dto.createdDate, true);
    }

    if (dto.closedAt !== undefined) {
      doc.closedAt = dto.closedAt ? this.parseGroupDate(dto.closedAt, true) : null;
    }

    if (dto.amount !== undefined) {
      doc.amount = this.parseNonNegativeAmount(dto.amount);
    }

    await doc.save();

    const [aggStats] = await this.extractModel
      .aggregate<{ spentMillimes: number; count: number }>([
        { $match: { groupId: doc._id, deletedAt: null } },
        {
          $group: {
            _id: null,
            spentMillimes: { $sum: '$amount' },
            count: { $sum: 1 },
          },
        },
      ])
      .exec();

    return this.toView(doc, aggStats?.spentMillimes ?? 0, aggStats?.count ?? 0);
  }

  async setClosed(id: string, isClosed: boolean): Promise<GroupDtoView> {
    const doc = await this.findByIdDoc(id);
    if (!doc) {
      throw new NotFoundException('Groupe introuvable');
    }
    doc.closedAt = isClosed ? this.todayUtc() : null;
    await doc.save();

    const [aggStats] = await this.extractModel
      .aggregate<{ spentMillimes: number; count: number }>([
        { $match: { groupId: doc._id, deletedAt: null } },
        {
          $group: {
            _id: null,
            spentMillimes: { $sum: '$amount' },
            count: { $sum: 1 },
          },
        },
      ])
      .exec();

    return this.toView(doc, aggStats?.spentMillimes ?? 0, aggStats?.count ?? 0);
  }

  async setArchived(id: string, isArchived: boolean): Promise<GroupDtoView> {
    const doc = await this.findByIdDoc(id);
    if (!doc) {
      throw new NotFoundException('Groupe introuvable');
    }
    doc.isArchived = isArchived;
    await doc.save();

    const [aggStats] = await this.extractModel
      .aggregate<{ spentMillimes: number; count: number }>([
        { $match: { groupId: doc._id, deletedAt: null } },
        {
          $group: {
            _id: null,
            spentMillimes: { $sum: '$amount' },
            count: { $sum: 1 },
          },
        },
      ])
      .exec();

    return this.toView(doc, aggStats?.spentMillimes ?? 0, aggStats?.count ?? 0);
  }

  async remove(id: string): Promise<{ deleted: true }> {
    const doc = await this.findByIdDoc(id);
    if (!doc) {
      throw new NotFoundException('Groupe introuvable');
    }

    // Rule R6: Cannot delete a group used by at least one non-deleted extract
    const usedCount = await this.extractModel
      .countDocuments({ groupId: doc._id, deletedAt: null })
      .exec();
    if (usedCount > 0) {
      throw new ConflictException(
        "Impossible de supprimer ce groupe car il contient au moins une sortie. Vous pouvez le clôturer ou l'archiver.",
      );
    }

    await this.groupModel.deleteOne({ _id: doc._id }).exec();
    return { deleted: true };
  }

  toView(
    doc: Pick<
      Group,
      'name' | 'createdDate' | 'closedAt' | 'amount' | 'isArchived' | 'createdAt' | 'updatedAt'
    > & { _id: Types.ObjectId },
    spentMillimes = 0,
    extractsCount = 0,
  ): GroupDtoView {
    const budgetMillimes = Number.isInteger(doc.amount) ? doc.amount : 0;
    const remainingMillimes = budgetMillimes - spentMillimes;
    const createdDateObj = doc.createdDate
      ? new Date(doc.createdDate)
      : doc.createdAt
        ? new Date(doc.createdAt)
        : new Date();

    return {
      id: doc._id.toString(),
      name: doc.name,
      createdDate: toIsoDateString(createdDateObj),
      closedAt: doc.closedAt ? toIsoDateString(new Date(doc.closedAt)) : null,
      isClosed: doc.closedAt !== null && doc.closedAt !== undefined,
      amount: fromMillimes(budgetMillimes),
      spentAmount: fromMillimes(spentMillimes),
      remainingAmount: fromMillimes(remainingMillimes),
      extractsCount,
      isArchived: doc.isArchived,
      ...(doc.createdAt ? { createdAt: new Date(doc.createdAt).toISOString() } : {}),
      ...(doc.updatedAt ? { updatedAt: new Date(doc.updatedAt).toISOString() } : {}),
    };
  }
}
