import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CategoriesModule } from '../categories/categories.module';
import { GroupsModule } from '../groups/groups.module';
import { ExtractsController } from './extracts.controller';
import { ExtractsService } from './extracts.service';
import { Extract, ExtractSchema } from './schemas/extract.schema';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Extract.name, schema: ExtractSchema }]),
    CategoriesModule,
    GroupsModule,
  ],
  controllers: [ExtractsController],
  providers: [ExtractsService],
  exports: [ExtractsService],
})
export class ExtractsModule {}
