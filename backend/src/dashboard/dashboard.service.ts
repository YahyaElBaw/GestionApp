import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { BalanceService } from '../balance/balance.service';
import { CategoryDocument } from '../categories/schemas/category.schema';
import { toIsoDateString } from '../common/date.util';
import { fromMillimes } from '../common/money.util';
import { Entry, EntryDocument } from '../entries/schemas/entry.schema';
import { Extract, ExtractDocument } from '../extracts/schemas/extract.schema';

export interface DashboardSummaryView {
  currentBalance: string;
  thisMonth: {
    from: string;
    to: string;
    totalEntries: string;
    totalExtracts: string;
    net: string;
  };
  extractsByCategory: Array<{
    categoryId: string;
    categoryName: string;
    color: string;
    amount: string;
    percentage: number;
  }>;
  last12Months: Array<{
    month: string;
    label: string;
    entries: string;
    extracts: string;
  }>;
}

@Injectable()
export class DashboardService {
  constructor(
    @InjectModel(Entry.name) private readonly entryModel: Model<EntryDocument>,
    @InjectModel(Extract.name)
    private readonly extractModel: Model<ExtractDocument>,
    private readonly balanceService: BalanceService,
  ) {}

  async getSummary(referenceNow = new Date()): Promise<DashboardSummaryView> {
    const year = referenceNow.getUTCFullYear();
    const month = referenceNow.getUTCMonth();

    const monthStart = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0));
    const monthEnd = new Date(Date.UTC(year, month + 1, 0, 0, 0, 0));
    const twelveMonthsStart = new Date(Date.UTC(year, month - 11, 1, 0, 0, 0, 0));

    const monthList: Array<{ key: string; label: string }> = [];
    for (let offset = 11; offset >= 0; offset--) {
      const d = new Date(Date.UTC(year, month - offset, 1, 0, 0, 0, 0));
      const y = d.getUTCFullYear();
      const m = String(d.getUTCMonth() + 1).padStart(2, '0');
      monthList.push({
        key: `${y}-${m}`,
        label: `${m}/${y}`,
      });
    }

    const [
      currentBalanceMillimes,
      thisMonthTotals,
      categoryAgg,
      entriesByMonthAgg,
      extractsByMonthAgg,
    ] = await Promise.all([
      this.balanceService.currentBalanceMillimes(),
      this.balanceService.totalsBetweenMillimes(monthStart, monthEnd),
      this.extractModel
        .aggregate<{
          _id: Types.ObjectId;
          totalMillimes: number;
          categoryDocs: CategoryDocument[];
        }>([
          {
            $match: {
              deletedAt: null,
              date: { $gte: monthStart, $lte: monthEnd },
            },
          },
          {
            $group: {
              _id: '$categoryId',
              totalMillimes: { $sum: '$amount' },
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
        .exec(),
      this.entryModel
        .aggregate<{ _id: string; totalMillimes: number }>([
          {
            $match: {
              deletedAt: null,
              date: { $gte: twelveMonthsStart, $lte: monthEnd },
            },
          },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: '%Y-%m',
                  date: '$date',
                  timezone: 'UTC',
                },
              },
              totalMillimes: { $sum: '$amount' },
            },
          },
        ])
        .exec(),
      this.extractModel
        .aggregate<{ _id: string; totalMillimes: number }>([
          {
            $match: {
              deletedAt: null,
              date: { $gte: twelveMonthsStart, $lte: monthEnd },
            },
          },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: '%Y-%m',
                  date: '$date',
                  timezone: 'UTC',
                },
              },
              totalMillimes: { $sum: '$amount' },
            },
          },
        ])
        .exec(),
    ]);

    const entriesMap = new Map(entriesByMonthAgg.map((item) => [item._id, item.totalMillimes]));
    const extractsMap = new Map(extractsByMonthAgg.map((item) => [item._id, item.totalMillimes]));

    const extractsDenominator = thisMonthTotals.extractsMillimes;
    const extractsByCategory = categoryAgg.map((row) => {
      const cat = row.categoryDocs?.[0];
      const percentage =
        extractsDenominator > 0
          ? Math.round((row.totalMillimes * 10000) / extractsDenominator) / 100
          : 0;
      return {
        categoryId: row._id.toString(),
        categoryName: cat ? cat.name : 'Autre',
        color: cat?.color ?? '#64748b',
        amount: fromMillimes(row.totalMillimes),
        percentage,
      };
    });

    const last12Months = monthList.map((m) => ({
      month: m.key,
      label: m.label,
      entries: fromMillimes(entriesMap.get(m.key) ?? 0),
      extracts: fromMillimes(extractsMap.get(m.key) ?? 0),
    }));

    return {
      currentBalance: fromMillimes(currentBalanceMillimes),
      thisMonth: {
        from: toIsoDateString(monthStart),
        to: toIsoDateString(monthEnd),
        totalEntries: fromMillimes(thisMonthTotals.entriesMillimes),
        totalExtracts: fromMillimes(thisMonthTotals.extractsMillimes),
        net: fromMillimes(thisMonthTotals.netMillimes),
      },
      extractsByCategory,
      last12Months,
    };
  }
}
