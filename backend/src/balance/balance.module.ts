import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Entry, EntrySchema } from '../entries/schemas/entry.schema';
import { Extract, ExtractSchema } from '../extracts/schemas/extract.schema';
import { BalanceService } from './balance.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Entry.name, schema: EntrySchema },
      { name: Extract.name, schema: ExtractSchema },
    ]),
  ],
  providers: [BalanceService],
  exports: [BalanceService],
})
export class BalanceModule {}
