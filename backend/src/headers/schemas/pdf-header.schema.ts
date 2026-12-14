import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type PdfHeaderDocument = HydratedDocument<PdfHeader>;
export type HeaderAlignment = 'left' | 'center' | 'right';

@Schema({
  collection: 'pdf_headers',
  timestamps: true,
})
export class PdfHeader {
  @Prop({ required: true, trim: true, maxlength: 80 })
  name!: string;

  @Prop({ required: true, trim: true, maxlength: 140 })
  title!: string;

  @Prop({ default: '', trim: true, maxlength: 160 })
  subtitle!: string;

  @Prop({ default: '', trim: true, maxlength: 500 })
  details!: string;

  @Prop({ default: true })
  showLogo!: boolean;

  @Prop({ default: '#4F46E5', trim: true })
  accentColor!: string;

  @Prop({ default: 'left', enum: ['left', 'center', 'right'] })
  alignment!: HeaderAlignment;

  @Prop({ default: false })
  isDefault!: boolean;
}

export const PdfHeaderSchema = SchemaFactory.createForClass(PdfHeader);
PdfHeaderSchema.index({ name: 1 });
