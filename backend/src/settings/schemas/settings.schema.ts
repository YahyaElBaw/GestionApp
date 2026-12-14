import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type SettingsDocument = HydratedDocument<Settings>;

@Schema({ timestamps: true, collection: 'settings' })
export class Settings {
  @Prop({ default: 'Mon Entreprise', trim: true, maxlength: 120 })
  companyName!: string;

  @Prop({ default: '', trim: true, maxlength: 255 })
  address!: string;

  @Prop({ default: '', trim: true, maxlength: 60 })
  phone!: string;

  @Prop({ type: String, default: null })
  logoPath!: string | null;

  @Prop({ type: String, default: null })
  logoDataUri?: string | null;

  @Prop({ default: 'TND', trim: true, maxlength: 10 })
  currency!: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export const SettingsSchema = SchemaFactory.createForClass(Settings);
