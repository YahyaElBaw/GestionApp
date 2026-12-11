import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CategoriesModule } from '../categories/categories.module';
import { Entry, EntrySchema } from '../entries/schemas/entry.schema';
import { Extract, ExtractSchema } from '../extracts/schemas/extract.schema';
import { GroupsModule } from '../groups/groups.module';
import { ImportParserService } from './import-parser.service';
import { ImportsController } from './imports.controller';
import { ImportsService } from './imports.service';
import { ImportBatch, ImportBatchSchema } from './schemas/import-batch.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ImportBatch.name, schema: ImportBatchSchema },
      { name: Entry.name, schema: EntrySchema },
      { name: Extract.name, schema: ExtractSchema },
    ]),
    CategoriesModule,
    GroupsModule,
  ],
  controllers: [ImportsController],
  providers: [ImportParserService, ImportsService],
  exports: [ImportParserService, ImportsService],
})
export class ImportsModule {}
