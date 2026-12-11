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
import { fromMillimes, toMillimes } from '../common/money.util';
import { normalizeKey, normalizeWhitespace } from '../common/text.util';
import { Entry, EntryDocument } from '../entries/schemas/entry.schema';
import { Extract, ExtractDocument } from '../extracts/schemas/extract.schema';
import { GroupsService } from '../groups/groups.service';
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

const FRENCH_MONTHS_SHORT = [
  'jan',
  'fev',
  'mar',
  'avr',
  'mai',
  'juin',
  'juil',
  'aout',
  'sep',
  'oct',
  'nov',
  'dec',
];

const FRENCH_MONTHS_FULL = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

export function buildDefaultBatchGroupInfo(
  rows: ImportPreviewRow[],
  fallbackDate = new Date(),
): { ref: string; name: string } {
  const firstExtractDate = rows.find((r) => r.kind === 'extract' && r.normalized.date)?.normalized
    .date;

  let refDate = fallbackDate;
  if (firstExtractDate) {
    try {
      refDate = parseIsoDateToUtc(firstExtractDate);
    } catch {
      refDate = fallbackDate;
    }
  }

  const m = refDate.getUTCMonth();
  const y = refDate.getUTCFullYear();
  return {
    ref: `dep-${FRENCH_MONTHS_SHORT[m]}-${y}`,
    name: `Dépenses ${FRENCH_MONTHS_FULL[m]} ${y}`,
  };
}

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
  suggestedGroupRef: string;
  suggestedGroupName: string;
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

    const groupInfo =
      extractsCount > 0 ? buildDefaultBatchGroupInfo(parsed.rows) : { ref: '', name: '' };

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
      unknownGroups: [],
      suggestedGroupRef: groupInfo.ref,
      suggestedGroupName: groupInfo.name,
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

  async commit(
    id: string,
    dto: CommitImportDto,
    userId: string,
  ): Promise<{
    batch: ImportBatchView;
    importedEntries: number;
    importedExtracts: number;
    groupId: string | null;
  }> {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException("Lot d'import introuvable");
    }

    const session = await this.connection.startSession();
    let committedBatchView: ImportBatchView | null = null;
    let importedEntries = 0;
    let importedExtracts = 0;
    let resolvedBatchGroupId: string | null = null;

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

        const grpById = new Map<string, (typeof allGroups)[number]>();
        const grpByNameLower = new Map<string, (typeof allGroups)[number]>();
        for (const g of allGroups) {
          grpById.set(g._id.toString(), g);
          grpByNameLower.set(g.nameLower, g);
        }

        // Default category ("Divers")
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

        // Determine the single Group for all imported dépenses (and optionally entries) in this JSON file
        const extractRowsToImport = rowsToImport.filter((r) => r.kind === 'extract');
        const entryRowsToImport = rowsToImport.filter((r) => r.kind === 'entry');
        const attachEntriesToGroup = Boolean(dto.includeEntriesInGroup);
        let batchGroupObjectId: Types.ObjectId | null = null;

        if (
          extractRowsToImport.length > 0 ||
          (attachEntriesToGroup && entryRowsToImport.length > 0)
        ) {
          const defaultInfo = buildDefaultBatchGroupInfo(
            extractRowsToImport.length > 0 ? extractRowsToImport : entryRowsToImport,
          );
          if (dto.targetGroupId && grpById.has(dto.targetGroupId)) {
            const existingTarget = grpById.get(dto.targetGroupId)!;
            if (existingTarget.closedAt !== null && existingTarget.closedAt !== undefined) {
              throw new BadRequestException('Le groupe sélectionné est clôturé');
            }
            batchGroupObjectId = existingTarget._id;
          } else {
            const baseGroupName =
              normalizeWhitespace(dto.groupName || batch.suggestedGroupName || defaultInfo.name) ||
              'Import dépenses';

            let candidateName = baseGroupName;
            let suffix = 2;
            while (grpByNameLower.has(candidateName.toLowerCase())) {
              candidateName = `${baseGroupName} (${suffix++})`;
            }

            const totalExtractMillimes = extractRowsToImport.reduce(
              (acc, r) => acc + (r.normalized.amountMillimes ?? 0),
              0,
            );

            let groupAmountStr = fromMillimes(totalExtractMillimes);
            if (dto.groupAmount !== undefined && dto.groupAmount.trim() !== '') {
              const parsedAmt = toMillimes(dto.groupAmount.trim());
              if (parsedAmt < 0) {
                throw new BadRequestException('Le montant du groupe ne peut pas être négatif');
              }
              groupAmountStr = fromMillimes(parsedAmt);
            }

            const scope = attachEntriesToGroup && entryRowsToImport.length > 0 ? 'both' : 'extract';

            const createdGroup = await this.groupsService.create(
              {
                name: candidateName,
                description:
                  dto.groupDescription?.trim() ||
                  (batch.sourceLabel
                    ? `Import JSON (${batch.sourceLabel})`
                    : `Import JSON (${batch.fileName})`),
                scope,
                amount: groupAmountStr,
                createdDate: dto.groupCreatedDate || undefined,
                closedAt: null,
              },
              session,
              {
                autoRefBase: batch.suggestedGroupRef || defaultInfo.ref,
              },
            );
            batchGroupObjectId = new Types.ObjectId(createdGroup.id);
          }
          resolvedBatchGroupId = batchGroupObjectId.toString();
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
              groupId: attachEntriesToGroup ? batchGroupObjectId : null,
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

            extractsToInsert.push({
              date,
              amount,
              description,
              categoryId,
              groupId: batchGroupObjectId,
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
      groupId: resolvedBatchGroupId,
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
      suggestedGroupRef: doc.suggestedGroupRef ?? '',
      suggestedGroupName: doc.suggestedGroupName ?? '',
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
