import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { BalanceModule } from '../balance/balance.module';
import { Entry, EntrySchema } from '../entries/schemas/entry.schema';
import { Extract, ExtractSchema } from '../extracts/schemas/extract.schema';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Entry.name, schema: EntrySchema },
      { name: Extract.name, schema: ExtractSchema },
    ]),
    BalanceModule,
  ],
  controllers: [DashboardController],
  providers: [DashboardService],
  exports: [DashboardService],
})
export class DashboardModule {}
