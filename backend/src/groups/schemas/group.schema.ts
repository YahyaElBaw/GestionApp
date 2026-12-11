import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type GroupScope = 'extract' | 'entry' | 'both';
export type GroupDocument = HydratedDocument<Group>;

@Schema({ timestamps: true, collection: 'groups' })
export class Group {
  @Prop({ required: true, unique: true, lowercase: true, trim: true, maxlength: 60 })
  ref!: string;

  @Prop({ required: true, trim: true, maxlength: 120 })
  name!: string;

  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  nameLower!: string;

  @Prop({ default: '', trim: true, maxlength: 500 })
  description!: string;

  @Prop({
    type: String,
    enum: ['extract', 'entry', 'both'],
    default: 'extract',
  })
  scope!: GroupScope;

  @Prop({ type: Date, required: true, default: () => new Date() })
  createdDate!: Date;

  @Prop({ type: Date, default: null })
  closedAt!: Date | null;

  @Prop({
    type: Number,
    required: true,
    default: 0,
    min: 0,
    validate: {
      validator: (v: number) => Number.isInteger(v) && v >= 0,
      message: 'Group amount must be a non-negative integer in millimes',
    },
  })
  amount!: number;

  @Prop({ default: false })
  isArchived!: boolean;

  createdAt?: Date;
  updatedAt?: Date;
}

export const GroupSchema = SchemaFactory.createForClass(Group);
GroupSchema.index({ createdDate: -1 });
GroupSchema.index({ closedAt: 1 });
