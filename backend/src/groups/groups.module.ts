import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Extract, ExtractSchema } from '../extracts/schemas/extract.schema';
import { GroupsController } from './groups.controller';
import { GroupsService } from './groups.service';
import { Group, GroupSchema } from './schemas/group.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Group.name, schema: GroupSchema },
      { name: Extract.name, schema: ExtractSchema },
    ]),
  ],
  controllers: [GroupsController],
  providers: [GroupsService],
  exports: [GroupsService],
})
export class GroupsModule {}
