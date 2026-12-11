import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Extract, ExtractSchema } from '../extracts/schemas/extract.schema';
import { CategoriesController } from './categories.controller';
import { CategoriesService } from './categories.service';
import { Category, CategorySchema } from './schemas/category.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Category.name, schema: CategorySchema },
      { name: Extract.name, schema: ExtractSchema },
    ]),
  ],
  controllers: [CategoriesController],
  providers: [CategoriesService],
  exports: [CategoriesService],
})
export class CategoriesModule {}
