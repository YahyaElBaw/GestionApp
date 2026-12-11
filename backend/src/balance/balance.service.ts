import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model } from 'mongoose';
import { Entry, EntryDocument } from '../entries/schemas/entry.schema';
import { Extract, ExtractDocument } from '../extracts/schemas/extract.schema';

export interface PeriodTotalsMillimes {
  entriesMillimes: number;
  extractsMillimes: number;
  netMillimes: number;
}

@Injectable()
export class BalanceService {
  constructor(
    @InjectModel(Entry.name) private readonly entryModel: Model<EntryDocument>,
    @InjectModel(Extract.name)
    private readonly extractModel: Model<ExtractDocument>,
  ) {}

  async sumEntriesMillimes(extraFilter: FilterQuery<EntryDocument> = {}): Promise<number> {
    const [res] = await this.entryModel
      .aggregate<{ total: number }>([
        { $match: { ...extraFilter, deletedAt: null } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ])
      .exec();
    return res?.total ?? 0;
  }

  async sumExtractsMillimes(extraFilter: FilterQuery<ExtractDocument> = {}): Promise<number> {
    const [res] = await this.extractModel
      .aggregate<{ total: number }>([
        { $match: { ...extraFilter, deletedAt: null } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ])
      .exec();
    return res?.total ?? 0;
  }

  /**
   * Current global balance: SUM(entries) - SUM(extracts) (excluding soft-deleted rows, Rule R5).
   */
  async currentBalanceMillimes(): Promise<number> {
    const [entries, extracts] = await Promise.all([
      this.sumEntriesMillimes(),
      this.sumExtractsMillimes(),
    ]);
    return entries - extracts;
  }

  /**
   * Rule R3: Balance at date D = SUM(entries.date <= D) - SUM(extracts.date <= D).
   */
  async balanceAtMillimes(inclusiveDate: Date): Promise<number> {
    const filter = { date: { $lte: inclusiveDate } };
    const [entries, extracts] = await Promise.all([
      this.sumEntriesMillimes(filter),
      this.sumExtractsMillimes(filter),
    ]);
    return entries - extracts;
  }

  /**
   * Rule R4: Opening balance strictly before "from" date (date < exclusiveFromDate).
   */
  async balanceBeforeMillimes(exclusiveFromDate: Date): Promise<number> {
    const filter = { date: { $lt: exclusiveFromDate } };
    const [entries, extracts] = await Promise.all([
      this.sumEntriesMillimes(filter),
      this.sumExtractsMillimes(filter),
    ]);
    return entries - extracts;
  }

  /**
   * Aggregated entries, extracts, and net totals within an optional [fromDate, toDate] range.
   */
  async totalsBetweenMillimes(fromDate?: Date, toDate?: Date): Promise<PeriodTotalsMillimes> {
    const dateFilter: Record<string, Date> = {};
    if (fromDate) {
      dateFilter.$gte = fromDate;
    }
    if (toDate) {
      dateFilter.$lte = toDate;
    }
    const filter = Object.keys(dateFilter).length > 0 ? { date: dateFilter } : {};

    const [entriesMillimes, extractsMillimes] = await Promise.all([
      this.sumEntriesMillimes(filter),
      this.sumExtractsMillimes(filter),
    ]);

    return {
      entriesMillimes,
      extractsMillimes,
      netMillimes: entriesMillimes - extractsMillimes,
    };
  }
}
