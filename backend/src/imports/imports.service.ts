import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import * as fs from 'fs';
import { ClientSession, Connection, Model, Types } from 'mongoose';
import * as path from 'path';
import { CategoriesService } from '../categories/categories.service';
import { CategoryDocument } from '../categories/schemas/category.schema';
import { parseIsoDateToUtc, toIsoDateString } from '../common/date.util';
import { fromMillimes } from '../common/money.util';
import { normalizeKey, normalizeWhitespace } from '../common/text.util';
import { Entry, EntryDocument } from '../entries/schemas/entry.schema';
import { Extract, ExtractDocument } from '../extracts/schemas/extract.schema';
import { GroupsService } from '../groups/groups.service';
import { GroupDocument } from '../groups/schemas/group.schema';
import {
  CommitImportDto,
  PreviewImportDto,
  RollbackImportDto,
  UnknownEntityResolution,
} from './dto/import.dto';
import { ImportParserService } from './import-parser.service';
import {
  DetectedImportFormat,
  FieldMappingConfig,
  ImportBatch,
  ImportBatchDocument,
  ImportBatchStatus,
  ImportPreviewRow,
} from './schemas/import-batch.schema';

const PREVIEW_TTL_MS = 24 * 60 * 60 * 1000;

export interface ImportBatchView {
  id: string;
  fileName: string;
  sourceLabel: string;
  status: ImportBatchStatus;
  detectedFormat: DetectedImportFormat;
  fieldMapping: FieldMappingConfig;
  availableKeys: string[];
  sampleTypeValues: string[];
  unknownCategories: string[];
  unknownGroups: string[];
  stats: {
    entries: number;
    extracts: number;
    errors: number;
    duplicates: number;
    imported: number;
    totalEntriesAmount: string;
    totalExtractsAmount: string;
  };
  rows?: ImportPreviewRow[];
  createdAt?: string;
  committedAt: string | null;
  rolledBackAt: string | null;
}

export interface EditedImportedRowSummary {
  id: string;
  kind: 'entry' | 'extract';
  date: string;
  description: string;
  amount: string;
}

@Injectable()
export class ImportsService {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(ImportBatch.name)
    private readonly importBatchModel: Model<ImportBatchDocument>,
    @InjectModel(Entry.name)
    private readonly entryModel: Model<EntryDocument>,
    @InjectModel(Extract.name)
    private readonly extractModel: Model<ExtractDocument>,
    private readonly categoriesService: CategoriesService,
    private readonly groupsService: GroupsService,
    private readonly importParserService: ImportParserService,
  ) {}

  async preview(dto: PreviewImportDto, userId: string): Promise<ImportBatchView> {
    const [catRes, grpRes] = await Promise.all([
      this.categoriesService.findAll(true),
      this.groupsService.findAll(true),
    ]);

    const parsed = this.importParserService.parse({
      content: dto.content,
      sourceLabel: dto.sourceLabel,
      fieldMapping: dto.fieldMapping,
      existingCategories: catRes.items.map((c) => ({ id: c.id, name: c.name })),
      existingGroups: grpRes.items.map((g) => ({ id: g.id, name: g.name })),
    });

    // Duplicate detection against existing DB rows and within the same file (Rule R10)
    const entryFingerprints = parsed.rows
      .filter((r) => r.kind === 'entry' && r.normalized.fingerprint)
      .map((r) => r.normalized.fingerprint!);
    const extractFingerprints = parsed.rows
      .filter((r) => r.kind === 'extract' && r.normalized.fingerprint)
      .map((r) => r.normalized.fingerprint!);

    const [existingEntryFps, existingExtractFps] = await Promise.all([
      entryFingerprints.length > 0
        ? this.entryModel
            .distinct('fingerprint', {
              deletedAt: null,
              fingerprint: { $in: entryFingerprints },
            })
            .exec()
        : Promise.resolve([] as string[]),
      extractFingerprints.length > 0
        ? this.extractModel
            .distinct('fingerprint', {
              deletedAt: null,
              fingerprint: { $in: extractFingerprints },
            })
            .exec()
        : Promise.resolve([] as string[]),
    ]);

    const dbEntryFpSet = new Set<string>(existingEntryFps);
    const dbExtractFpSet = new Set<string>(existingExtractFps);
    const seenInFile = new Set<string>();

    let entriesCount = 0;
    let extractsCount = 0;
    let errorsCount = 0;
    let duplicatesCount = 0;
    let totalEntriesMillimes = 0;
    let totalExtractsMillimes = 0;

    for (const row of parsed.rows) {
      if (row.kind === 'entry') {
        entriesCount++;
      } else {
        extractsCount++;
      }

      if (row.errors.length > 0) {
        errorsCount++;
        continue;
      }

      const fp = row.normalized.fingerprint;
      if (fp) {
        const fileKey = `${row.kind}:${fp}`;
        const inDb = row.kind === 'entry' ? dbEntryFpSet.has(fp) : dbExtractFpSet.has(fp);
        if (inDb || seenInFile.has(fileKey)) {
          row.isDuplicate = true;
          duplicatesCount++;
        } else {
          seenInFile.add(fileKey);
        }
      }

      if (row.normalized.amountMillimes !== null) {
        if (row.kind === 'entry') {
          totalEntriesMillimes += row.normalized.amountMillimes;
        } else {
          totalExtractsMillimes += row.normalized.amountMillimes;
        }
      }
    }

    const batch = await this.importBatchModel.create({
      fileName: dto.fileName.trim(),
      sourceLabel: dto.sourceLabel?.trim() ?? '',
      status: 'preview',
      detectedFormat: parsed.detectedFormat,
      fieldMapping: parsed.resolvedFieldMapping,
      availableKeys: parsed.availableKeys,
      sampleTypeValues: parsed.sampleTypeValues,
      rows: parsed.rows,
      unknownCategories: parsed.unknownCategories,
      unknownGroups: parsed.unknownGroups,
      stats: {
        entries: entriesCount,
        extracts: extractsCount,
        errors: errorsCount,
        duplicates: duplicatesCount,
        imported: 0,
        totalEntriesMillimes,
        totalExtractsMillimes,
      },
      createdBy: new Types.ObjectId(userId),
      committedAt: null,
      rolledBackAt: null,
      expireAt: new Date(Date.now() + PREVIEW_TTL_MS),
    });

    return this.toView(batch, true);
  }

  async findAllHistory(): Promise<{
    items: ImportBatchView[];
    total: number;
  }> {
    const docs = await this.importBatchModel
      .find({ status: { $in: ['committed', 'rolled_back'] } })
      .select('-rows')
      .sort({ createdAt: -1 })
      .exec();

    return {
      items: docs.map((d) => this.toView(d, false)),
      total: docs.length,
    };
  }

  async findById(id: string): Promise<ImportBatchView> {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException("Lot d'import introuvable");
    }
    const doc = await this.importBatchModel.findById(id).exec();
    if (!doc) {
      throw new NotFoundException("Lot d'import introuvable");
    }
    return this.toView(doc, true);
  }

  private async ensureCategoryByNameInSession(
    rawName: string,
    color: string | undefined,
    catMapByNorm: Map<string, CategoryDocument>,
    session: ClientSession,
  ): Promise<Types.ObjectId> {
    const clean = normalizeWhitespace(rawName);
    const norm = normalizeKey(clean);
    const existing = catMapByNorm.get(norm);
    if (existing) {
      return existing._id;
    }
    const createdView = await this.categoriesService.create(
      { name: clean, color: color ?? '#64748b' },
      session,
    );
    const createdDoc = await this.categoriesService.findByIdDoc(createdView.id, session);
    if (createdDoc) {
      catMapByNorm.set(norm, createdDoc);
    }
    return new Types.ObjectId(createdView.id);
  }

  private async ensureGroupByNameInSession(
    rawName: string,
    grpMapByNorm: Map<string, GroupDocument>,
    session: ClientSession,
  ): Promise<Types.ObjectId> {
    const clean = normalizeWhitespace(rawName);
    const norm = normalizeKey(clean);
    const existing = grpMapByNorm.get(norm);
    if (existing) {
      return existing._id;
    }
    const createdView = await this.groupsService.create({ name: clean }, session);
    const createdDoc = await this.groupsService.findByIdDoc(createdView.id, session);
    if (createdDoc) {
      grpMapByNorm.set(norm, createdDoc);
    }
    return new Types.ObjectId(createdView.id);
  }

  async commit(
    id: string,
    dto: CommitImportDto,
    userId: string,
  ): Promise<{
    batch: ImportBatchView;
    importedEntries: number;
    importedExtracts: number;
  }> {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException("Lot d'import introuvable");
    }

    const session = await this.connection.startSession();
    let committedBatchView: ImportBatchView | null = null;
    let importedEntries = 0;
    let importedExtracts = 0;

    try {
      await session.withTransaction(async () => {
        const batch = await this.importBatchModel.findById(id).session(session).exec();
        if (!batch) {
          throw new NotFoundException("Lot d'import introuvable");
        }
        if (batch.status === 'committed') {
          throw new ConflictException('Cet import a déjà été validé');
        }
        if (batch.status !== 'preview') {
          throw new BadRequestException(`Impossible de valider un lot au statut "${batch.status}"`);
        }
        if (batch.detectedFormat === 'custom' && batch.rows.length === 0) {
          throw new BadRequestException(
            'Veuillez compléter le mappage des colonnes avant de valider.',
          );
        }

        const hasErrors = batch.rows.some((r) => r.errors.length > 0);
        if (hasErrors && !dto.skipErrors) {
          throw new BadRequestException(
            'Le fichier contient des lignes en erreur. Cochez « Ignorer les lignes en erreur » pour continuer.',
          );
        }

        const skipDuplicates = dto.skipDuplicates ?? true;
        const rowsToImport = batch.rows.filter(
          (r) => r.errors.length === 0 && (!skipDuplicates || !r.isDuplicate),
        );

        const [allCategories, allGroups] = await Promise.all([
          this.categoriesService.findAllDocs(session),
          this.groupsService.findAllDocs(session),
        ]);

        const catByNorm = new Map<string, CategoryDocument>();
        const catById = new Map<string, CategoryDocument>();
        for (const c of allCategories) {
          catByNorm.set(normalizeKey(c.name), c);
          catById.set(c._id.toString(), c);
        }

        const grpByNorm = new Map<string, GroupDocument>();
        const grpById = new Map<string, GroupDocument>();
        for (const g of allGroups) {
          grpByNorm.set(normalizeKey(g.name), g);
          grpById.set(g._id.toString(), g);
        }

        // Default category ("Divers") & default group ("Exceptionnel")
        let defaultCategoryId: Types.ObjectId;
        if (dto.defaults?.categoryId && catById.has(dto.defaults.categoryId)) {
          defaultCategoryId = catById.get(dto.defaults.categoryId)!._id;
        } else {
          defaultCategoryId = await this.ensureCategoryByNameInSession(
            'Divers',
            '#64748b',
            catByNorm,
            session,
          );
        }

        let defaultGroupId: Types.ObjectId;
        if (dto.defaults?.groupId && grpById.has(dto.defaults.groupId)) {
          defaultGroupId = grpById.get(dto.defaults.groupId)!._id;
        } else {
          defaultGroupId = await this.ensureGroupByNameInSession(
            'Exceptionnel',
            grpByNorm,
            session,
          );
        }

        // Resolve categoryMapping for unknown category names
        const resolvedCatMapping = new Map<string, Types.ObjectId>();
        const catMappingInput: Record<string, UnknownEntityResolution> = dto.categoryMapping ?? {};
        for (const [rawKey, resolution] of Object.entries(catMappingInput)) {
          const normKey = normalizeKey(rawKey);
          if (resolution.action === 'create') {
            const newId = await this.ensureCategoryByNameInSession(
              rawKey,
              resolution.color,
              catByNorm,
              session,
            );
            resolvedCatMapping.set(normKey, newId);
          } else if (resolution.action === 'map' && resolution.targetId) {
            const target = catById.get(resolution.targetId);
            if (!target) {
              throw new BadRequestException(`Catégorie cible introuvable pour "${rawKey}"`);
            }
            resolvedCatMapping.set(normKey, target._id);
          }
        }

        // Resolve groupMapping for unknown group names
        const resolvedGrpMapping = new Map<string, Types.ObjectId>();
        const grpMappingInput: Record<string, UnknownEntityResolution> = dto.groupMapping ?? {};
        for (const [rawKey, resolution] of Object.entries(grpMappingInput)) {
          const normKey = normalizeKey(rawKey);
          if (resolution.action === 'create') {
            const newId = await this.ensureGroupByNameInSession(rawKey, grpByNorm, session);
            resolvedGrpMapping.set(normKey, newId);
          } else if (resolution.action === 'map' && resolution.targetId) {
            const target = grpById.get(resolution.targetId);
            if (!target) {
              throw new BadRequestException(`Groupe cible introuvable pour "${rawKey}"`);
            }
            resolvedGrpMapping.set(normKey, target._id);
          }
        }

        const actorObjectId = new Types.ObjectId(userId);
        const entriesToInsert: Array<Partial<Entry>> = [];
        const extractsToInsert: Array<Partial<Extract>> = [];

        for (const row of rowsToImport) {
          const date = parseIsoDateToUtc(row.normalized.date!);
          const amount = row.normalized.amountMillimes!;
          const description = row.normalized.description;
          const fingerprint = row.normalized.fingerprint!;

          if (row.kind === 'entry') {
            entriesToInsert.push({
              date,
              amount,
              description,
              createdBy: actorObjectId,
              importBatchId: batch._id,
              fingerprint,
              deletedAt: null,
            });
          } else {
            let categoryId: Types.ObjectId;
            if (row.normalized.matchedCategoryId && catById.has(row.normalized.matchedCategoryId)) {
              categoryId = catById.get(row.normalized.matchedCategoryId)!._id;
            } else if (row.normalized.categoryName) {
              const normCat = normalizeKey(row.normalized.categoryName);
              const mapped = resolvedCatMapping.get(normCat) ?? catByNorm.get(normCat)?._id;
              if (!mapped) {
                throw new BadRequestException(
                  `Catégorie inconnue non résolue : "${row.normalized.categoryName}"`,
                );
              }
              categoryId = mapped;
            } else {
              categoryId = defaultCategoryId;
            }

            let groupId: Types.ObjectId;
            if (row.normalized.matchedGroupId && grpById.has(row.normalized.matchedGroupId)) {
              groupId = grpById.get(row.normalized.matchedGroupId)!._id;
            } else if (row.normalized.groupName) {
              const normGrp = normalizeKey(row.normalized.groupName);
              const mapped = resolvedGrpMapping.get(normGrp) ?? grpByNorm.get(normGrp)?._id;
              if (!mapped) {
                throw new BadRequestException(
                  `Groupe inconnu non résolu : "${row.normalized.groupName}"`,
                );
              }
              groupId = mapped;
            } else {
              groupId = defaultGroupId;
            }

            extractsToInsert.push({
              date,
              amount,
              description,
              categoryId,
              groupId,
              createdBy: actorObjectId,
              importBatchId: batch._id,
              fingerprint,
              deletedAt: null,
            });
          }
        }

        if (entriesToInsert.length > 0) {
          await this.entryModel.insertMany(entriesToInsert, { session });
        }
        if (extractsToInsert.length > 0) {
          await this.extractModel.insertMany(extractsToInsert, { session });
        }

        importedEntries = entriesToInsert.length;
        importedExtracts = extractsToInsert.length;

        batch.status = 'committed';
        batch.committedAt = new Date();
        batch.expireAt = null;
        batch.stats = {
          ...batch.stats,
          imported: importedEntries + importedExtracts,
        };
        batch.markModified('stats');
        batch.rows = [];
        await batch.save({ session });

        committedBatchView = this.toView(batch, false);
      });
    } finally {
      await session.endSession();
    }

    return {
      batch: committedBatchView!,
      importedEntries,
      importedExtracts,
    };
  }

  async rollback(
    id: string,
    dto: RollbackImportDto,
  ): Promise<{
    batch: ImportBatchView;
    rolledBackEntries: number;
    rolledBackExtracts: number;
  }> {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException("Lot d'import introuvable");
    }

    const batchPreCheck = await this.importBatchModel.findById(id).exec();
    if (!batchPreCheck) {
      throw new NotFoundException("Lot d'import introuvable");
    }
    if (batchPreCheck.status === 'rolled_back') {
      throw new ConflictException('Cet import a déjà été annulé');
    }
    if (batchPreCheck.status !== 'committed') {
      throw new BadRequestException('Seul un import validé peut être annulé (rollback)');
    }

    // Rule R12: Check if any imported entry or extract was edited after import (updatedAt != createdAt)
    const [activeEntries, activeExtracts] = await Promise.all([
      this.entryModel.find({ importBatchId: batchPreCheck._id, deletedAt: null }).exec(),
      this.extractModel.find({ importBatchId: batchPreCheck._id, deletedAt: null }).exec(),
    ]);

    const editedRows: EditedImportedRowSummary[] = [];
    for (const e of activeEntries) {
      if (e.createdAt && e.updatedAt && e.updatedAt.getTime() !== e.createdAt.getTime()) {
        editedRows.push({
          id: e._id.toString(),
          kind: 'entry',
          date: toIsoDateString(new Date(e.date)),
          description: e.description,
          amount: fromMillimes(e.amount),
        });
      }
    }
    for (const ex of activeExtracts) {
      if (ex.createdAt && ex.updatedAt && ex.updatedAt.getTime() !== ex.createdAt.getTime()) {
        editedRows.push({
          id: ex._id.toString(),
          kind: 'extract',
          date: toIsoDateString(new Date(ex.date)),
          description: ex.description,
          amount: fromMillimes(ex.amount),
        });
      }
    }

    if (editedRows.length > 0 && !dto.force) {
      throw new ConflictException({
        message:
          "Certaines lignes de cet import ont été modifiées depuis l'importation. Confirmez pour forcer l'annulation.",
        requiresConfirmation: true,
        editedRows,
      });
    }

    const session = await this.connection.startSession();
    let rolledBackBatchView: ImportBatchView | null = null;
    let rolledBackEntries = 0;
    let rolledBackExtracts = 0;

    try {
      await session.withTransaction(async () => {
        const batch = await this.importBatchModel.findById(id).session(session).exec();
        if (!batch || batch.status !== 'committed') {
          throw new BadRequestException('Lot invalide pour annulation');
        }

        const now = new Date();
        const [entryUpdate, extractUpdate] = await Promise.all([
          this.entryModel
            .updateMany(
              { importBatchId: batch._id, deletedAt: null },
              { $set: { deletedAt: now } },
              { session },
            )
            .exec(),
          this.extractModel
            .updateMany(
              { importBatchId: batch._id, deletedAt: null },
              { $set: { deletedAt: now } },
              { session },
            )
            .exec(),
        ]);

        rolledBackEntries = entryUpdate.modifiedCount;
        rolledBackExtracts = extractUpdate.modifiedCount;

        batch.status = 'rolled_back';
        batch.rolledBackAt = now;
        await batch.save({ session });
        rolledBackBatchView = this.toView(batch, false);
      });
    } finally {
      await session.endSession();
    }

    return {
      batch: rolledBackBatchView!,
      rolledBackEntries,
      rolledBackExtracts,
    };
  }

  getSampleImportJson(): Record<string, unknown> {
    const candidates = [
      path.resolve(process.cwd(), 'docs', 'sample-import.json'),
      path.resolve(process.cwd(), '..', 'docs', 'sample-import.json'),
      path.resolve(__dirname, '..', '..', '..', 'docs', 'sample-import.json'),
    ];

    for (const filePath of candidates) {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf8');
        return JSON.parse(raw) as Record<string, unknown>;
      }
    }

    throw new NotFoundException('Fichier exemple sample-import.json introuvable');
  }

  toView(doc: ImportBatchDocument, includeRows: boolean): ImportBatchView {
    return {
      id: doc._id.toString(),
      fileName: doc.fileName,
      sourceLabel: doc.sourceLabel,
      status: doc.status,
      detectedFormat: doc.detectedFormat,
      fieldMapping: doc.fieldMapping ?? {},
      availableKeys: doc.availableKeys ?? [],
      sampleTypeValues: doc.sampleTypeValues ?? [],
      unknownCategories: doc.unknownCategories ?? [],
      unknownGroups: doc.unknownGroups ?? [],
      stats: {
        entries: doc.stats?.entries ?? 0,
        extracts: doc.stats?.extracts ?? 0,
        errors: doc.stats?.errors ?? 0,
        duplicates: doc.stats?.duplicates ?? 0,
        imported: doc.stats?.imported ?? 0,
        totalEntriesAmount: fromMillimes(doc.stats?.totalEntriesMillimes ?? 0),
        totalExtractsAmount: fromMillimes(doc.stats?.totalExtractsMillimes ?? 0),
      },
      ...(includeRows ? { rows: doc.rows ?? [] } : {}),
      ...(doc.createdAt ? { createdAt: doc.createdAt.toISOString() } : {}),
      committedAt: doc.committedAt ? doc.committedAt.toISOString() : null,
      rolledBackAt: doc.rolledBackAt ? doc.rolledBackAt.toISOString() : null,
    };
  }
}
