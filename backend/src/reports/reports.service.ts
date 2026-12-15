import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, Types } from 'mongoose';
import { BalanceService } from '../balance/balance.service';
import { CategoriesService } from '../categories/categories.service';
import { CategoryDocument } from '../categories/schemas/category.schema';
import { parseIsoDateToUtc, toIsoDateString } from '../common/date.util';
import { fromMillimes, toMillimes } from '../common/money.util';
import { escapeRegex } from '../common/text.util';
import { Entry, EntryDocument } from '../entries/schemas/entry.schema';
import { Extract, ExtractDocument } from '../extracts/schemas/extract.schema';
import { GroupsService } from '../groups/groups.service';
import { GroupDocument } from '../groups/schemas/group.schema';
import { ReportQueryDto, ReportType } from './dto/report.dto';

export interface ReportEntryRow {
  id: string;
  date: string;
  description: string;
  groupName?: string;
  amount: string;
  amountMillimes: number;
}

export interface ReportExtractRow {
  id: string;
  date: string;
  description: string;
  categoryName: string;
  categoryColor: string;
  groupName: string;
  amount: string;
  amountMillimes: number;
}

export interface CategoryBreakdownItem {
  categoryId: string;
  categoryName: string;
  color: string;
  count: number;
  total: string;
  totalMillimes: number;
  percentage: number;
}

export interface MonthlySubtotalItem {
  month: string; // YYYY-MM
  count: number;
  total: string;
  totalMillimes: number;
}

export interface PeriodReportData {
  type: 'period';
  from: string;
  to: string;
  summary: {
    openingBalance: string;
    openingBalanceMillimes: number;
    totalEntries: string;
    totalEntriesMillimes: number;
    totalExtracts: string;
    totalExtractsMillimes: number;
    netPeriod: string;
    netPeriodMillimes: number;
    closingBalance: string;
    closingBalanceMillimes: number;
  };
  entries: ReportEntryRow[];
  extracts: ReportExtractRow[];
  categoryBreakdown: CategoryBreakdownItem[];
}

export interface CategoryReportData {
  type: 'category';
  from: string | null;
  to: string | null;
  category: {
    id: string;
    name: string;
    color: string;
    isArchived: boolean;
  };
  summary: {
    totalCategoryExtracts: string;
    totalCategoryExtractsMillimes: number;
    allPeriodExtracts: string;
    allPeriodExtractsMillimes: number;
    percentageOfAllExtracts: number;
    count: number;
  };
  extracts: ReportExtractRow[];
  subtotalsByMonth: MonthlySubtotalItem[];
}

export interface GroupReportData {
  type: 'group';
  from: string | null;
  to: string | null;
  group: {
    id: string;
    name: string;
    createdDate: string;
    closedAt: string | null;
    isClosed: boolean;
    amount: string;
    amountMillimes: number;
    entriesAmount: string;
    entriesAmountMillimes: number;
    spentAmount: string;
    spentAmountMillimes: number;
    remainingAmount: string;
    remainingAmountMillimes: number;
    isArchived: boolean;
  };
  summary: {
    totalGroupExtracts: string;
    totalGroupExtractsMillimes: number;
    allPeriodExtracts: string;
    allPeriodExtractsMillimes: number;
    percentageOfAllExtracts: number;
    count: number;
  };
  extracts: ReportExtractRow[];
  entries?: ReportEntryRow[];
  subtotalsByCategory: CategoryBreakdownItem[];
}

export interface EntriesListReportData {
  type: 'entries';
  from: string | null;
  to: string | null;
  q: string | null;
  summary: {
    totalEntries: string;
    totalEntriesMillimes: number;
    count: number;
    average: string;
    averageMillimes: number;
  };
  entries: ReportEntryRow[];
}

export interface ExtractsListReportData {
  type: 'extracts';
  from: string | null;
  to: string | null;
  q: string | null;
  summary: {
    totalExtracts: string;
    totalExtractsMillimes: number;
    count: number;
    average: string;
    averageMillimes: number;
  };
  extracts: ReportExtractRow[];
  categoryBreakdown: CategoryBreakdownItem[];
}

export type ReportData =
  | PeriodReportData
  | CategoryReportData
  | GroupReportData
  | EntriesListReportData
  | ExtractsListReportData;

interface LookedUpExtract extends Extract {
  _id: Types.ObjectId;
  categoryDocs?: CategoryDocument[];
  groupDocs?: GroupDocument[];
}

function computePercentage(partMillimes: number, wholeMillimes: number): number {
  if (wholeMillimes <= 0 || partMillimes <= 0) {
    return 0;
  }
  return Math.round((partMillimes * 10000) / wholeMillimes) / 100;
}

@Injectable()
export class ReportsService {
  constructor(
    @InjectModel(Entry.name) private readonly entryModel: Model<EntryDocument>,
    @InjectModel(Extract.name)
    private readonly extractModel: Model<ExtractDocument>,
    private readonly balanceService: BalanceService,
    private readonly categoriesService: CategoriesService,
    private readonly groupsService: GroupsService,
  ) {}

  private parseOptionalDateRange(
    from?: string,
    to?: string,
  ): {
    fromDate?: Date;
    toDate?: Date;
  } {
    let fromDate: Date | undefined;
    let toDate: Date | undefined;

    if (from) {
      try {
        fromDate = parseIsoDateToUtc(from);
      } catch {
        throw new BadRequestException('Date "from" invalide');
      }
    }
    if (to) {
      try {
        toDate = parseIsoDateToUtc(to);
      } catch {
        throw new BadRequestException('Date "to" invalide');
      }
    }
    if (fromDate && toDate && fromDate.getTime() > toDate.getTime()) {
      throw new BadRequestException(
        'La date de début doit être antérieure ou égale à la date de fin',
      );
    }

    return { fromDate, toDate };
  }

  async buildReport(query: ReportQueryDto): Promise<ReportData> {
    const type: ReportType = query.type;
    if (type === 'period') {
      return this.buildPeriodReport(query);
    }
    if (type === 'category') {
      return this.buildCategoryReport(query);
    }
    if (type === 'entries') {
      return this.buildEntriesReport(query);
    }
    if (type === 'extracts') {
      return this.buildExtractsReport(query);
    }
    return this.buildGroupReport(query);
  }

  private buildSearchFilter(q?: string): {
    $or?: Record<string, unknown>[];
    description?: unknown;
  } {
    if (!q || !q.trim()) return {};
    const trimmedQ = q.trim();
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
      return { $or: [descCond, { amount: numericMillimes }] };
    }
    return { description: descCond.description };
  }

  private async fetchEntryRows(match: FilterQuery<EntryDocument>): Promise<ReportEntryRow[]> {
    const docs = await this.entryModel
      .aggregate<Entry & { _id: Types.ObjectId; groupDocs?: GroupDocument[] }>([
        { $match: match },
        { $sort: { date: 1, createdAt: 1, _id: 1 } },
        {
          $lookup: {
            from: 'groups',
            localField: 'groupId',
            foreignField: '_id',
            as: 'groupDocs',
          },
        },
      ])
      .exec();

    return docs.map((d) => {
      const grp = d.groupDocs?.[0];
      return {
        id: d._id.toString(),
        date: toIsoDateString(new Date(d.date)),
        description: d.description,
        groupName: grp ? `${grp.name}${grp.isArchived ? ' (archivé)' : ''}` : '—',
        amount: fromMillimes(d.amount),
        amountMillimes: d.amount,
      };
    });
  }

  private async buildEntriesReport(query: ReportQueryDto): Promise<EntriesListReportData> {
    const { fromDate, toDate } = this.parseOptionalDateRange(query.from, query.to);
    const match: FilterQuery<EntryDocument> = { deletedAt: null };
    if (fromDate || toDate) {
      const dateCond: Record<string, Date> = {};
      if (fromDate) dateCond.$gte = fromDate;
      if (toDate) dateCond.$lte = toDate;
      match.date = dateCond;
    }
    if (query.groupId) {
      match.groupId = new Types.ObjectId(query.groupId);
    }
    if (query.importBatchId) {
      match.importBatchId = new Types.ObjectId(query.importBatchId);
    }
    Object.assign(match, this.buildSearchFilter(query.q));

    const [totalEntriesMillimes, entries] = await Promise.all([
      this.balanceService.sumEntriesMillimes(match),
      this.fetchEntryRows(match),
    ]);

    const averageMillimes =
      entries.length > 0 ? Math.round(totalEntriesMillimes / entries.length) : 0;

    return {
      type: 'entries',
      from: query.from ?? null,
      to: query.to ?? null,
      q: query.q?.trim() || null,
      summary: {
        totalEntries: fromMillimes(totalEntriesMillimes),
        totalEntriesMillimes,
        count: entries.length,
        average: fromMillimes(averageMillimes),
        averageMillimes,
      },
      entries,
    };
  }

  private async buildExtractsReport(query: ReportQueryDto): Promise<ExtractsListReportData> {
    const { fromDate, toDate } = this.parseOptionalDateRange(query.from, query.to);
    const match: FilterQuery<ExtractDocument> = { deletedAt: null };
    if (fromDate || toDate) {
      const dateCond: Record<string, Date> = {};
      if (fromDate) dateCond.$gte = fromDate;
      if (toDate) dateCond.$lte = toDate;
      match.date = dateCond;
    }
    if (query.categoryIds && query.categoryIds.length > 0) {
      match.categoryId = { $in: query.categoryIds.map((id) => new Types.ObjectId(id)) };
    } else if (query.categoryId) {
      match.categoryId = new Types.ObjectId(query.categoryId);
    }
    if (query.groupId) {
      match.groupId = new Types.ObjectId(query.groupId);
    }
    if (query.importBatchId) {
      match.importBatchId = new Types.ObjectId(query.importBatchId);
    }
    Object.assign(match, this.buildSearchFilter(query.q));

    const [totalExtractsMillimes, extracts] = await Promise.all([
      this.balanceService.sumExtractsMillimes(match),
      this.fetchExtractRows(match),
    ]);

    const categoryBreakdown = await this.aggregateCategoryBreakdown(match, totalExtractsMillimes);
    const averageMillimes =
      extracts.length > 0 ? Math.round(totalExtractsMillimes / extracts.length) : 0;

    return {
      type: 'extracts',
      from: query.from ?? null,
      to: query.to ?? null,
      q: query.q?.trim() || null,
      summary: {
        totalExtracts: fromMillimes(totalExtractsMillimes),
        totalExtractsMillimes,
        count: extracts.length,
        average: fromMillimes(averageMillimes),
        averageMillimes,
      },
      extracts,
      categoryBreakdown,
    };
  }

  private async fetchExtractRows(match: FilterQuery<ExtractDocument>): Promise<ReportExtractRow[]> {
    const docs = await this.extractModel
      .aggregate<LookedUpExtract>([
        { $match: match },
        { $sort: { date: 1, createdAt: 1, _id: 1 } },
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
      ])
      .exec();

    return docs.map((d) => {
      const cat = d.categoryDocs?.[0];
      const grp = d.groupDocs?.[0];
      return {
        id: d._id.toString(),
        date: toIsoDateString(new Date(d.date)),
        description: d.description,
        categoryName: cat ? `${cat.name}${cat.isArchived ? ' (archivé)' : ''}` : '—',
        categoryColor: cat?.color ?? '#64748b',
        groupName: grp ? `${grp.name}${grp.isArchived ? ' (archivé)' : ''}` : '—',
        amount: fromMillimes(d.amount),
        amountMillimes: d.amount,
      };
    });
  }

  private async aggregateCategoryBreakdown(
    match: FilterQuery<ExtractDocument>,
    denominatorMillimes: number,
  ): Promise<CategoryBreakdownItem[]> {
    const rows = await this.extractModel
      .aggregate<{
        _id: Types.ObjectId;
        totalMillimes: number;
        count: number;
        categoryDocs: CategoryDocument[];
      }>([
        { $match: match },
        {
          $group: {
            _id: '$categoryId',
            totalMillimes: { $sum: '$amount' },
            count: { $sum: 1 },
          },
        },
        {
          $lookup: {
            from: 'categories',
            localField: '_id',
            foreignField: '_id',
            as: 'categoryDocs',
          },
        },
        { $sort: { totalMillimes: -1 } },
      ])
      .exec();

    return rows.map((row) => {
      const cat = row.categoryDocs?.[0];
      return {
        categoryId: row._id.toString(),
        categoryName: cat
          ? `${cat.name}${cat.isArchived ? ' (archivé)' : ''}`
          : 'Catégorie inconnue',
        color: cat?.color ?? '#64748b',
        count: row.count,
        total: fromMillimes(row.totalMillimes),
        totalMillimes: row.totalMillimes,
        percentage: computePercentage(row.totalMillimes, denominatorMillimes),
      };
    });
  }

  private async buildPeriodReport(query: ReportQueryDto): Promise<PeriodReportData> {
    if (!query.from || !query.to) {
      throw new BadRequestException(
        'Les dates "from" et "to" sont obligatoires pour un rapport par période',
      );
    }

    const { fromDate, toDate } = this.parseOptionalDateRange(query.from, query.to);
    const periodDateFilter = { $gte: fromDate!, $lte: toDate! };

    // Rule R4 & R9: All totals via BalanceService MongoDB aggregations
    const [openingBalanceMillimes, periodTotals, entryDocs, extracts] = await Promise.all([
      this.balanceService.balanceBeforeMillimes(fromDate!),
      this.balanceService.totalsBetweenMillimes(fromDate!, toDate!),
      this.entryModel
        .find({ deletedAt: null, date: periodDateFilter })
        .sort({ date: 1, createdAt: 1, _id: 1 })
        .exec(),
      this.fetchExtractRows({ deletedAt: null, date: periodDateFilter }),
    ]);

    const closingBalanceMillimes =
      openingBalanceMillimes + periodTotals.entriesMillimes - periodTotals.extractsMillimes;

    const categoryBreakdown = await this.aggregateCategoryBreakdown(
      { deletedAt: null, date: periodDateFilter },
      periodTotals.extractsMillimes,
    );

    return {
      type: 'period',
      from: query.from,
      to: query.to,
      summary: {
        openingBalance: fromMillimes(openingBalanceMillimes),
        openingBalanceMillimes,
        totalEntries: fromMillimes(periodTotals.entriesMillimes),
        totalEntriesMillimes: periodTotals.entriesMillimes,
        totalExtracts: fromMillimes(periodTotals.extractsMillimes),
        totalExtractsMillimes: periodTotals.extractsMillimes,
        netPeriod: fromMillimes(periodTotals.netMillimes),
        netPeriodMillimes: periodTotals.netMillimes,
        closingBalance: fromMillimes(closingBalanceMillimes),
        closingBalanceMillimes,
      },
      entries: entryDocs.map((e) => ({
        id: e._id.toString(),
        date: toIsoDateString(new Date(e.date)),
        description: e.description,
        amount: fromMillimes(e.amount),
        amountMillimes: e.amount,
      })),
      extracts,
      categoryBreakdown,
    };
  }

  private async buildCategoryReport(query: ReportQueryDto): Promise<CategoryReportData> {
    if (!query.categoryId) {
      throw new BadRequestException(
        'Le paramètre "categoryId" est obligatoire pour un rapport par catégorie',
      );
    }

    const categoryDoc = await this.categoriesService.findByIdDoc(query.categoryId);
    if (!categoryDoc) {
      throw new NotFoundException('Catégorie introuvable');
    }

    const { fromDate, toDate } = this.parseOptionalDateRange(query.from, query.to);
    const periodMatch: FilterQuery<ExtractDocument> = { deletedAt: null };
    if (fromDate || toDate) {
      const dateCond: Record<string, Date> = {};
      if (fromDate) dateCond.$gte = fromDate;
      if (toDate) dateCond.$lte = toDate;
      periodMatch.date = dateCond;
    }

    const categoryMatch: FilterQuery<ExtractDocument> = {
      ...periodMatch,
      categoryId: categoryDoc._id,
    };

    const [totalCategoryExtractsMillimes, allPeriodExtractsMillimes, extracts, monthlyAgg] =
      await Promise.all([
        this.balanceService.sumExtractsMillimes(categoryMatch),
        this.balanceService.sumExtractsMillimes(periodMatch),
        this.fetchExtractRows(categoryMatch),
        this.extractModel
          .aggregate<{ _id: string; count: number; totalMillimes: number }>([
            { $match: categoryMatch },
            {
              $group: {
                _id: {
                  $dateToString: {
                    format: '%Y-%m',
                    date: '$date',
                    timezone: 'UTC',
                  },
                },
                count: { $sum: 1 },
                totalMillimes: { $sum: '$amount' },
              },
            },
            { $sort: { _id: 1 } },
          ])
          .exec(),
      ]);

    return {
      type: 'category',
      from: query.from ?? null,
      to: query.to ?? null,
      category: {
        id: categoryDoc._id.toString(),
        name: categoryDoc.name,
        color: categoryDoc.color,
        isArchived: categoryDoc.isArchived,
      },
      summary: {
        totalCategoryExtracts: fromMillimes(totalCategoryExtractsMillimes),
        totalCategoryExtractsMillimes,
        allPeriodExtracts: fromMillimes(allPeriodExtractsMillimes),
        allPeriodExtractsMillimes,
        percentageOfAllExtracts: computePercentage(
          totalCategoryExtractsMillimes,
          allPeriodExtractsMillimes,
        ),
        count: extracts.length,
      },
      extracts,
      subtotalsByMonth: monthlyAgg.map((m) => ({
        month: m._id,
        count: m.count,
        total: fromMillimes(m.totalMillimes),
        totalMillimes: m.totalMillimes,
      })),
    };
  }

  private async buildGroupReport(query: ReportQueryDto): Promise<GroupReportData> {
    if (!query.groupId) {
      throw new BadRequestException(
        'Le paramètre "groupId" est obligatoire pour un rapport par groupe',
      );
    }

    const groupDoc = await this.groupsService.findByIdDoc(query.groupId);
    if (!groupDoc) {
      throw new NotFoundException('Groupe introuvable');
    }

    const { fromDate, toDate } = this.parseOptionalDateRange(query.from, query.to);
    const periodMatch: FilterQuery<ExtractDocument> = { deletedAt: null };
    if (fromDate || toDate) {
      const dateCond: Record<string, Date> = {};
      if (fromDate) dateCond.$gte = fromDate;
      if (toDate) dateCond.$lte = toDate;
      periodMatch.date = dateCond;
    }

    const groupMatch: FilterQuery<ExtractDocument> = {
      ...periodMatch,
      groupId: groupDoc._id,
    };

    const entryGroupMatch: FilterQuery<EntryDocument> = {
      deletedAt: null,
      groupId: groupDoc._id,
    };
    if (fromDate || toDate) {
      const dateCond: Record<string, Date> = {};
      if (fromDate) dateCond.$gte = fromDate;
      if (toDate) dateCond.$lte = toDate;
      entryGroupMatch.date = dateCond;
    }

    const [
      totalGroupExtractsMillimes,
      allPeriodExtractsMillimes,
      allTimeGroupEntriesMillimes,
      allTimeGroupSpentMillimes,
      extracts,
      entries,
    ] = await Promise.all([
      this.balanceService.sumExtractsMillimes(groupMatch),
      this.balanceService.sumExtractsMillimes(periodMatch),
      this.balanceService.sumEntriesMillimes({ groupId: groupDoc._id }),
      this.balanceService.sumExtractsMillimes({ groupId: groupDoc._id }),
      this.fetchExtractRows(groupMatch),
      this.fetchEntryRows(entryGroupMatch),
    ]);

    const subtotalsByCategory = await this.aggregateCategoryBreakdown(
      groupMatch,
      totalGroupExtractsMillimes,
    );

    const budgetMillimes = Number.isInteger(groupDoc.amount) ? groupDoc.amount : 0;
    const remainingMillimes =
      budgetMillimes + allTimeGroupEntriesMillimes - allTimeGroupSpentMillimes;

    return {
      type: 'group',
      from: query.from ?? null,
      to: query.to ?? null,
      group: {
        id: groupDoc._id.toString(),
        name: groupDoc.name,
        createdDate: groupDoc.createdDate
          ? toIsoDateString(new Date(groupDoc.createdDate))
          : toIsoDateString(new Date()),
        closedAt: groupDoc.closedAt ? toIsoDateString(new Date(groupDoc.closedAt)) : null,
        isClosed: groupDoc.closedAt !== null && groupDoc.closedAt !== undefined,
        amount: fromMillimes(budgetMillimes),
        amountMillimes: budgetMillimes,
        entriesAmount: fromMillimes(allTimeGroupEntriesMillimes),
        entriesAmountMillimes: allTimeGroupEntriesMillimes,
        spentAmount: fromMillimes(allTimeGroupSpentMillimes),
        spentAmountMillimes: allTimeGroupSpentMillimes,
        remainingAmount: fromMillimes(remainingMillimes),
        remainingAmountMillimes: remainingMillimes,
        isArchived: groupDoc.isArchived,
      },
      summary: {
        totalGroupExtracts: fromMillimes(totalGroupExtractsMillimes),
        totalGroupExtractsMillimes,
        allPeriodExtracts: fromMillimes(allPeriodExtractsMillimes),
        allPeriodExtractsMillimes,
        percentageOfAllExtracts: computePercentage(
          totalGroupExtractsMillimes,
          allPeriodExtractsMillimes,
        ),
        count: extracts.length,
      },
      extracts,
      entries,
      subtotalsByCategory,
    };
  }
}
