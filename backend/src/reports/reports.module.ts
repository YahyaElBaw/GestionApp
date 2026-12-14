import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { BalanceModule } from '../balance/balance.module';
import { CategoriesModule } from '../categories/categories.module';
import { Entry, EntrySchema } from '../entries/schemas/entry.schema';
import { Extract, ExtractSchema } from '../extracts/schemas/extract.schema';
import { GroupsModule } from '../groups/groups.module';
import { HeadersModule } from '../headers/headers.module';
import { SettingsModule } from '../settings/settings.module';
import { PdfService } from './pdf.service';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Entry.name, schema: EntrySchema },
      { name: Extract.name, schema: ExtractSchema },
    ]),
    BalanceModule,
    CategoriesModule,
    GroupsModule,
    HeadersModule,
    SettingsModule,
  ],
  controllers: [ReportsController],
  providers: [ReportsService, PdfService],
  exports: [ReportsService, PdfService],
})
export class ReportsModule {}
