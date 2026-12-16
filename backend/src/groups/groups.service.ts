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
import { Entry, EntryDocument } from '../entries/schemas/entry.schema';
import { Extract, ExtractDocument } from '../extracts/schemas/extract.schema';
import { CreateGroupDto, UpdateGroupDto } from './dto/group.dto';
import { Group, GroupDocument, GroupScope } from './schemas/group.schema';

export interface GroupDtoView {
  id: string;
  ref: string;
  name: string;
  description: string;
  scope: GroupScope;
  createdDate: string;
  closedAt: string | null;
  isClosed: boolean;
  amount: string;
  entriesAmount: string;
  spentAmount: string;
  remainingAmount: string;
  entriesCount: number;
  extractsCount: number;
  isArchived: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface GroupDetailEntryItem {
  id: string;
  date: string;
  description: string;
  amount: string;
  categoryId: string | null;
  category: {
    id: string;
    name: string;
    color: string;
    isArchived: boolean;
  } | null;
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
  entries: GroupDetailEntryItem[];
  extracts: GroupDetailExtractItem[];
}

interface AggregatedGroupDoc extends Group {
  _id: Types.ObjectId;
  spentMillimes?: number;
  extractsCount?: number;
  entriesMillimes?: number;
  entriesCount?: number;
}

interface LookedUpExtract extends Extract {
  _id: Types.ObjectId;
  categoryDocs?: CategoryDocument[];
}

export interface CreateGroupOptions {
  autoRefBase?: string;
}

@Injectable()
export class GroupsService {
  constructor(
    @InjectModel(Group.name)
    private readonly groupModel: Model<GroupDocument>,
    @InjectModel(Extract.name)
    private readonly extractModel: Model<ExtractDocument>,
    @InjectModel(Entry.name)
    private readonly entryModel: Model<EntryDocument>,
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

  private async generateUniqueRef(
    createdDate: Date,
    autoRefBase: string | undefined,
    session?: ClientSession,
  ): Promise<string> {
    if (autoRefBase && autoRefBase.trim().length > 0) {
      const base = autoRefBase.trim().toLowerCase();
      let candidate = base;
      let suffix = 2;
      while (true) {
        const q = this.groupModel.exists({ ref: candidate });
        if (session) q.session(session);
        const exists = await q.exec();
        if (!exists) {
          return candidate;
        }
        candidate = `${base}-${suffix++}`;
      }
    }

    const year = createdDate.getUTCFullYear();
    const countQuery = this.groupModel.countDocuments();
    if (session) countQuery.session(session);
    let seq = (await countQuery.exec()) + 1;

    while (true) {
      const candidate = `grp-${String(seq).padStart(4, '0')}-${year}`;
      const q = this.groupModel.exists({ ref: candidate });
      if (session) q.session(session);
      const exists = await q.exec();
      if (!exists) {
        return candidate;
      }
      seq++;
    }
  }

  private async aggregateGroupStats(groupId: Types.ObjectId): Promise<{
    spentMillimes: number;
    extractsCount: number;
    entriesMillimes: number;
    entriesCount: number;
  }> {
    const [extractStats, entryStats] = await Promise.all([
      this.extractModel
        .aggregate<{ spentMillimes: number; count: number }>([
          { $match: { groupId, deletedAt: null } },
          {
            $group: {
              _id: null,
              spentMillimes: { $sum: '$amount' },
              count: { $sum: 1 },
            },
          },
        ])
        .exec(),
      this.entryModel
        .aggregate<{ entriesMillimes: number; count: number }>([
          { $match: { groupId, deletedAt: null } },
          {
            $group: {
              _id: null,
              entriesMillimes: { $sum: '$amount' },
              count: { $sum: 1 },
            },
          },
        ])
        .exec(),
    ]);

    return {
      spentMillimes: extractStats[0]?.spentMillimes ?? 0,
      extractsCount: extractStats[0]?.count ?? 0,
      entriesMillimes: entryStats[0]?.entriesMillimes ?? 0,
      entriesCount: entryStats[0]?.count ?? 0,
    };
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
            as: 'extractStats',
          },
        },
        {
          $lookup: {
            from: 'entries',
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
                  entriesMillimes: { $sum: '$amount' },
                  entriesCount: { $sum: 1 },
                },
              },
            ],
            as: 'entryStats',
          },
        },
        {
          $addFields: {
            spentMillimes: {
              $ifNull: [{ $arrayElemAt: ['$extractStats.spentMillimes', 0] }, 0],
            },
            extractsCount: {
              $ifNull: [{ $arrayElemAt: ['$extractStats.extractsCount', 0] }, 0],
            },
            entriesMillimes: {
              $ifNull: [{ $arrayElemAt: ['$entryStats.entriesMillimes', 0] }, 0],
            },
            entriesCount: {
              $ifNull: [{ $arrayElemAt: ['$entryStats.entriesCount', 0] }, 0],
            },
          },
        },
        { $sort: { isArchived: 1, closedAt: 1, createdDate: -1, createdAt: -1 } },
      ])
      .exec();

    return {
      items: docs.map((d) =>
        this.toView(
          d,
          d.spentMillimes ?? 0,
          d.extractsCount ?? 0,
          d.entriesMillimes ?? 0,
          d.entriesCount ?? 0,
        ),
      ),
      total: docs.length,
    };
  }

  async findDetail(id: string): Promise<GroupDetailView> {
    const doc = await this.findByIdDoc(id);
    if (!doc) {
      throw new NotFoundException('Groupe introuvable');
    }

    const [extractDocs, entryDocs, stats] = await Promise.all([
      this.extractModel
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
        .exec(),
      this.entryModel
        .aggregate<Entry & { _id: Types.ObjectId; categoryDocs?: CategoryDocument[] }>([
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
        .exec(),
      this.aggregateGroupStats(doc._id),
    ]);

    return {
      group: this.toView(
        doc,
        stats.spentMillimes,
        stats.extractsCount,
        stats.entriesMillimes,
        stats.entriesCount,
      ),
      entries: entryDocs.map((en) => {
        const cat = en.categoryDocs?.[0];
        return {
          id: en._id.toString(),
          date: toIsoDateString(new Date(en.date)),
          description: en.description,
          amount: fromMillimes(en.amount),
          categoryId: en.categoryId ? en.categoryId.toString() : null,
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

  async create(
    dto: CreateGroupDto,
    session?: ClientSession,
    options?: CreateGroupOptions,
  ): Promise<GroupDtoView> {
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

    const ref = await this.generateUniqueRef(createdDate, options?.autoRefBase, session);

    const [created] = await this.groupModel.create(
      [
        {
          ref,
          name: cleanName,
          nameLower,
          description: dto.description?.trim() ?? '',
          scope: dto.scope ?? 'extract',
          createdDate,
          closedAt,
          amount: amountMillimes,
          isArchived: false,
        },
      ],
      session ? { session } : undefined,
    );

    return this.toView(created, 0, 0, 0, 0);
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

    if (dto.description !== undefined) {
      doc.description = dto.description.trim();
    }

    if (dto.scope !== undefined) {
      doc.scope = dto.scope;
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

    const stats = await this.aggregateGroupStats(doc._id);
    return this.toView(
      doc,
      stats.spentMillimes,
      stats.extractsCount,
      stats.entriesMillimes,
      stats.entriesCount,
    );
  }

  async setClosed(id: string, isClosed: boolean): Promise<GroupDtoView> {
    const doc = await this.findByIdDoc(id);
    if (!doc) {
      throw new NotFoundException('Groupe introuvable');
    }
    doc.closedAt = isClosed ? this.todayUtc() : null;
    await doc.save();

    const stats = await this.aggregateGroupStats(doc._id);
    return this.toView(
      doc,
      stats.spentMillimes,
      stats.extractsCount,
      stats.entriesMillimes,
      stats.entriesCount,
    );
  }

  async setArchived(id: string, isArchived: boolean): Promise<GroupDtoView> {
    const doc = await this.findByIdDoc(id);
    if (!doc) {
      throw new NotFoundException('Groupe introuvable');
    }
    doc.isArchived = isArchived;
    await doc.save();

    const stats = await this.aggregateGroupStats(doc._id);
    return this.toView(
      doc,
      stats.spentMillimes,
      stats.extractsCount,
      stats.entriesMillimes,
      stats.entriesCount,
    );
  }

  async remove(id: string): Promise<{ deleted: true }> {
    const doc = await this.findByIdDoc(id);
    if (!doc) {
      throw new NotFoundException('Groupe introuvable');
    }

    // Rule R6: Cannot delete a group used by at least one non-deleted extract or entry
    const [usedExtracts, usedEntries] = await Promise.all([
      this.extractModel.countDocuments({ groupId: doc._id, deletedAt: null }).exec(),
      this.entryModel.countDocuments({ groupId: doc._id, deletedAt: null }).exec(),
    ]);
    if (usedExtracts > 0 || usedEntries > 0) {
      throw new ConflictException(
        "Impossible de supprimer ce groupe car il contient des opérations. Vous pouvez le clôturer ou l'archiver.",
      );
    }

    await this.groupModel.deleteOne({ _id: doc._id }).exec();
    return { deleted: true };
  }

  toView(
    doc: Pick<
      Group,
      | 'ref'
      | 'name'
      | 'description'
      | 'scope'
      | 'createdDate'
      | 'closedAt'
      | 'amount'
      | 'isArchived'
      | 'createdAt'
      | 'updatedAt'
    > & { _id: Types.ObjectId },
    spentMillimes = 0,
    extractsCount = 0,
    entriesMillimes = 0,
    entriesCount = 0,
  ): GroupDtoView {
    const budgetMillimes = Number.isInteger(doc.amount) ? doc.amount : 0;
    const remainingMillimes = budgetMillimes + entriesMillimes - spentMillimes;
    const createdDateObj = doc.createdDate
      ? new Date(doc.createdDate)
      : doc.createdAt
        ? new Date(doc.createdAt)
        : new Date();

    return {
      id: doc._id.toString(),
      ref: doc.ref || `grp-${doc._id.toString().slice(-4)}-${createdDateObj.getUTCFullYear()}`,
      name: doc.name,
      description: doc.description ?? '',
      scope: doc.scope ?? 'extract',
      createdDate: toIsoDateString(createdDateObj),
      closedAt: doc.closedAt ? toIsoDateString(new Date(doc.closedAt)) : null,
      isClosed: doc.closedAt !== null && doc.closedAt !== undefined,
      amount: fromMillimes(budgetMillimes),
      entriesAmount: fromMillimes(entriesMillimes),
      spentAmount: fromMillimes(spentMillimes),
      remainingAmount: fromMillimes(remainingMillimes),
      entriesCount,
      extractsCount,
      isArchived: doc.isArchived,
      ...(doc.createdAt ? { createdAt: new Date(doc.createdAt).toISOString() } : {}),
      ...(doc.updatedAt ? { updatedAt: new Date(doc.updatedAt).toISOString() } : {}),
    };
  }
}
