import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

export type ImportBatchStatus = 'preview' | 'committed' | 'rolled_back' | 'expired';
export type DetectedImportFormat = 'grouped' | 'flat' | 'custom';

export interface FieldMappingConfig {
  date?: string;
  amount?: string;
  description?: string;
  category?: string;
  group?: string;
  type?: string;
  typeValueMap?: Record<string, 'entry' | 'extract'>;
}

export interface NormalizedImportRowData {
  date: string | null;
  amountMillimes: number | null;
  amount: string | null;
  description: string;
  categoryName: string | null;
  matchedCategoryId: string | null;
  groupName: string | null;
  matchedGroupId: string | null;
  fingerprint: string | null;
}

export interface ImportPreviewRow {
  index: number;
  kind: 'entry' | 'extract';
  raw: Record<string, unknown>;
  normalized: NormalizedImportRowData;
  errors: string[];
  warnings: string[];
  isDuplicate: boolean;
}

export interface ImportBatchStats {
  entries: number;
  extracts: number;
  errors: number;
  duplicates: number;
  imported: number;
  totalEntriesMillimes: number;
  totalExtractsMillimes: number;
}

export type ImportBatchDocument = HydratedDocument<ImportBatch>;

@Schema({ timestamps: { createdAt: true, updatedAt: true }, collection: 'importBatches' })
export class ImportBatch {
  @Prop({ required: true, trim: true, maxlength: 255 })
  fileName!: string;

  @Prop({ default: '', trim: true, maxlength: 120 })
  sourceLabel!: string;

  @Prop({
    type: String,
    enum: ['preview', 'committed', 'rolled_back', 'expired'],
    default: 'preview',
  })
  status!: ImportBatchStatus;

  @Prop({
    type: String,
    enum: ['grouped', 'flat', 'custom'],
    required: true,
  })
  detectedFormat!: DetectedImportFormat;

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  fieldMapping!: FieldMappingConfig;

  @Prop({ type: [String], default: [] })
  availableKeys!: string[];

  @Prop({ type: [String], default: [] })
  sampleTypeValues!: string[];

  @Prop({ type: [MongooseSchema.Types.Mixed], default: [] })
  rows!: ImportPreviewRow[];

  @Prop({ type: [String], default: [] })
  unknownCategories!: string[];

  @Prop({ type: [String], default: [] })
  unknownGroups!: string[];

  @Prop({ type: String, default: '' })
  suggestedGroupRef!: string;

  @Prop({ type: String, default: '' })
  suggestedGroupName!: string;

  @Prop({
    type: MongooseSchema.Types.Mixed,
    default: () => ({
      entries: 0,
      extracts: 0,
      errors: 0,
      duplicates: 0,
      imported: 0,
      totalEntriesMillimes: 0,
      totalExtractsMillimes: 0,
    }),
  })
  stats!: ImportBatchStats;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  createdBy!: Types.ObjectId;

  @Prop({ type: Date, default: null })
  committedAt!: Date | null;

  @Prop({ type: Date, default: null })
  rolledBackAt!: Date | null;

  @Prop({ type: Date, default: null })
  expireAt!: Date | null;

  createdAt?: Date;
  updatedAt?: Date;
}

export const ImportBatchSchema = SchemaFactory.createForClass(ImportBatch);
// Auto-expire preview batches after 24h (expireAt is set to null on commit)
ImportBatchSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });
ImportBatchSchema.index({ createdAt: -1 });
