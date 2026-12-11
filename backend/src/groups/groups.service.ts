import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import { normalizeWhitespace } from '../common/text.util';
import { Extract, ExtractDocument } from '../extracts/schemas/extract.schema';
import { CreateGroupDto, UpdateGroupDto } from './dto/group.dto';
import { Group, GroupDocument } from './schemas/group.schema';

export interface GroupDtoView {
  id: string;
  name: string;
  isArchived: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export const DEFAULT_GROUPS: string[] = ['Charges fixes', 'Charges variables', 'Exceptionnel'];

@Injectable()
export class GroupsService implements OnModuleInit {
  private readonly logger = new Logger(GroupsService.name);

  constructor(
    @InjectModel(Group.name)
    private readonly groupModel: Model<GroupDocument>,
    @InjectModel(Extract.name)
    private readonly extractModel: Model<ExtractDocument>,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.ensureDefaultGroups();
  }

  async ensureDefaultGroups(): Promise<void> {
    const count = await this.groupModel.countDocuments().exec();
    if (count > 0) {
      return;
    }

    await this.groupModel.insertMany(
      DEFAULT_GROUPS.map((name) => ({
        name,
        nameLower: name.toLowerCase(),
        isArchived: false,
      })),
    );
    this.logger.log(`Seeded ${DEFAULT_GROUPS.length} default groups`);
  }

  async findAll(includeArchived = false): Promise<{
    items: GroupDtoView[];
    total: number;
  }> {
    const filter = includeArchived ? {} : { isArchived: false };
    const docs = await this.groupModel.find(filter).sort({ isArchived: 1, nameLower: 1 }).exec();
    return {
      items: docs.map((d) => this.toView(d)),
      total: docs.length,
    };
  }

  async findAllDocs(session?: ClientSession): Promise<GroupDocument[]> {
    const query = this.groupModel.find();
    if (session) {
      query.session(session);
    }
    return query.exec();
  }

  async findByIdDoc(id: string, session?: ClientSession): Promise<GroupDocument | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    const query = this.groupModel.findById(id);
    if (session) {
      query.session(session);
    }
    return query.exec();
  }

  async create(dto: CreateGroupDto, session?: ClientSession): Promise<GroupDtoView> {
    const cleanName = normalizeWhitespace(dto.name);
    const nameLower = cleanName.toLowerCase();

    const existingQuery = this.groupModel.findOne({ nameLower });
    if (session) {
      existingQuery.session(session);
    }
    const existing = await existingQuery.exec();
    if (existing) {
      throw new ConflictException('Un groupe avec ce nom existe déjà');
    }

    const [created] = await this.groupModel.create(
      [
        {
          name: cleanName,
          nameLower,
          isArchived: false,
        },
      ],
      session ? { session } : undefined,
    );

    return this.toView(created);
  }

  async update(id: string, dto: UpdateGroupDto): Promise<GroupDtoView> {
    const doc = await this.findByIdDoc(id);
    if (!doc) {
      throw new NotFoundException('Groupe introuvable');
    }

    if (dto.name !== undefined) {
      const cleanName = normalizeWhitespace(dto.name);
      const nameLower = cleanName.toLowerCase();
      if (nameLower !== doc.nameLower) {
        const conflict = await this.groupModel.findOne({ nameLower, _id: { $ne: doc._id } }).exec();
        if (conflict) {
          throw new ConflictException('Un groupe avec ce nom existe déjà');
        }
        doc.name = cleanName;
        doc.nameLower = nameLower;
      } else {
        doc.name = cleanName;
      }
    }

    await doc.save();
    return this.toView(doc);
  }

  async setArchived(id: string, isArchived: boolean): Promise<GroupDtoView> {
    const doc = await this.findByIdDoc(id);
    if (!doc) {
      throw new NotFoundException('Groupe introuvable');
    }
    doc.isArchived = isArchived;
    await doc.save();
    return this.toView(doc);
  }

  async remove(id: string): Promise<{ deleted: true }> {
    const doc = await this.findByIdDoc(id);
    if (!doc) {
      throw new NotFoundException('Groupe introuvable');
    }

    // Rule R6: Cannot delete a group used by at least one non-deleted extract
    const usedCount = await this.extractModel
      .countDocuments({ groupId: doc._id, deletedAt: null })
      .exec();
    if (usedCount > 0) {
      throw new ConflictException(
        "Impossible de supprimer ce groupe car il est utilisé par au moins une sortie. Vous pouvez l'archiver.",
      );
    }

    await this.groupModel.deleteOne({ _id: doc._id }).exec();
    return { deleted: true };
  }

  toView(doc: GroupDocument): GroupDtoView {
    return {
      id: doc._id.toString(),
      name: doc.name,
      isArchived: doc.isArchived,
      ...(doc.createdAt ? { createdAt: doc.createdAt.toISOString() } : {}),
      ...(doc.updatedAt ? { updatedAt: doc.updatedAt.toISOString() } : {}),
    };
  }
}
