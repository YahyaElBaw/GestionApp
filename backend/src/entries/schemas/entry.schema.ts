import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type EntryDocument = HydratedDocument<Entry>;

@Schema({ timestamps: true, collection: 'entries' })
export class Entry {
  @Prop({ type: Date, required: true })
  date!: Date;

  @Prop({
    type: Number,
    required: true,
    min: 1,
    validate: {
      validator: (v: number) => Number.isInteger(v) && v > 0,
      message: 'Amount must be a positive integer in millimes',
    },
  })
  amount!: number;

  @Prop({ required: true, trim: true, maxlength: 255 })
  description!: string;

  @Prop({ type: Types.ObjectId, ref: 'Group', default: null })
  groupId!: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'Category', default: null })
  categoryId!: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  createdBy!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'ImportBatch', default: null })
  importBatchId!: Types.ObjectId | null;

  @Prop({ required: true })
  fingerprint!: string;

  @Prop({ type: Date, default: null })
  deletedAt!: Date | null;

  createdAt?: Date;
  updatedAt?: Date;
}

export const EntrySchema = SchemaFactory.createForClass(Entry);
EntrySchema.index({ date: 1 });
EntrySchema.index({ groupId: 1, date: 1 });
EntrySchema.index({ categoryId: 1, date: 1 });
EntrySchema.index({ deletedAt: 1 });
EntrySchema.index({ fingerprint: 1 });
EntrySchema.index({ importBatchId: 1 });
