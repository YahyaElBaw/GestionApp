import { BadRequestException, Injectable } from '@nestjs/common';
import { isFutureUtcDate, parseIsoDateToUtc, toIsoDateString } from '../common/date.util';
import { computeFingerprint } from '../common/fingerprint.util';
import { fromMillimes, toMillimes } from '../common/money.util';
import { normalizeKey, normalizeWhitespace } from '../common/text.util';
import {
  DetectedImportFormat,
  FieldMappingConfig,
  ImportPreviewRow,
} from './schemas/import-batch.schema';

export const MAX_IMPORT_ROWS = 10_000;

const ENTRY_ARRAY_KEY_SET = new Set(
  ['recettes', 'recette', 'entries', 'entrees', 'entrées', 'income', 'incomes', 'revenus'].map(
    normalizeKey,
  ),
);

const EXTRACT_ARRAY_KEY_SET = new Set(
  ['depenses', 'dépenses', 'depense', 'extracts', 'sorties', 'expenses', 'charges'].map(
    normalizeKey,
  ),
);

const ENTRY_TYPE_VALUE_SET = new Set(
  ['recette', 'entree', 'entrée', 'entry', 'income', 'in', 'credit'].map(normalizeKey),
);

const EXTRACT_TYPE_VALUE_SET = new Set(
  ['depense', 'dépense', 'sortie', 'extract', 'expense', 'out', 'debit'].map(normalizeKey),
);

const FIELD_KEY_ALIASES: Record<
  'date' | 'amount' | 'description' | 'category' | 'group' | 'type',
  Set<string>
> = {
  date: new Set(
    ['date', 'date_operation', 'dateOperation', 'jour', 'day', 'created_at'].map(normalizeKey),
  ),
  amount: new Set(
    ['montant', 'amount', 'somme', 'total', 'prix', 'valeur', 'value'].map(normalizeKey),
  ),
  description: new Set(
    ['description', 'libelle', 'libellé', 'designation', 'label', 'note', 'motif'].map(
      normalizeKey,
    ),
  ),
  category: new Set(['categorie', 'catégorie', 'category', 'cat'].map(normalizeKey)),
  group: new Set(['groupe', 'group', 'famille', 'type_charge'].map(normalizeKey)),
  type: new Set(['type'].map(normalizeKey)),
};

export interface KnownLookupItem {
  id: string;
  name: string;
}

export interface ParseImportOptions {
  content: unknown;
  sourceLabel?: string;
  fieldMapping?: FieldMappingConfig;
  existingCategories: KnownLookupItem[];
  existingGroups: KnownLookupItem[];
  referenceNow?: Date;
}

export interface ParsedImportResult {
  detectedFormat: DetectedImportFormat;
  resolvedFieldMapping: FieldMappingConfig;
  availableKeys: string[];
  sampleTypeValues: string[];
  rows: ImportPreviewRow[];
  unknownCategories: string[];
  unknownGroups: string[];
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

/**
 * Unwraps optional `{ data: ... }` container (Section 5.2).
 */
export function unwrapImportContent(content: unknown): unknown {
  if (isPlainRecord(content) && 'data' in content) {
    const inner = content.data;
    if (Array.isArray(inner) || isPlainRecord(inner)) {
      return inner;
    }
  }
  return content;
}

/**
 * Pure date parser for Section 5.3:
 * Accepts YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, ISO datetime, Unix timestamp (s or ms).
 * Rejects invalid dates and future dates (Rule R8).
 */
export function parseImportDate(
  rawDate: unknown,
  referenceNow: Date = new Date(),
): { isoDate: string } | { error: string } {
  if (rawDate === null || rawDate === undefined || rawDate === '') {
    return { error: 'Date manquante' };
  }

  let parsedDate: Date | null = null;

  if (typeof rawDate === 'number') {
    if (!Number.isFinite(rawDate) || rawDate <= 0) {
      return { error: 'Timestamp de date invalide' };
    }
    const ms = rawDate < 1e11 ? Math.trunc(rawDate * 1000) : Math.trunc(rawDate);
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) {
      return { error: 'Timestamp de date invalide' };
    }
    parsedDate = new Date(
      Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0),
    );
  } else if (typeof rawDate === 'string') {
    const trimmed = rawDate.trim();
    if (!trimmed) {
      return { error: 'Date manquante' };
    }

    // Numeric string Unix timestamp (9 to 13 digits)
    if (/^\d{9,13}$/.test(trimmed)) {
      const num = Number(trimmed);
      const ms = num < 1e11 ? num * 1000 : num;
      const d = new Date(ms);
      if (Number.isNaN(d.getTime())) {
        return { error: 'Timestamp de date invalide' };
      }
      parsedDate = new Date(
        Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0),
      );
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      try {
        parsedDate = parseIsoDateToUtc(trimmed);
      } catch {
        return { error: `Date invalide : "${trimmed}"` };
      }
    } else if (/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.test(trimmed)) {
      const [, dd, mm, yyyy] = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed)!;
      try {
        parsedDate = parseIsoDateToUtc(`${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`);
      } catch {
        return { error: `Date invalide : "${trimmed}"` };
      }
    } else if (/^(\d{1,2})-(\d{1,2})-(\d{4})$/.test(trimmed)) {
      const [, dd, mm, yyyy] = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(trimmed)!;
      try {
        parsedDate = parseIsoDateToUtc(`${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`);
      } catch {
        return { error: `Date invalide : "${trimmed}"` };
      }
    } else if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(trimmed)) {
      const datePrefix = trimmed.slice(0, 10);
      try {
        parseIsoDateToUtc(datePrefix);
      } catch {
        return { error: `Date ISO invalide : "${trimmed}"` };
      }
      const d = new Date(trimmed);
      if (Number.isNaN(d.getTime())) {
        return { error: `Date ISO invalide : "${trimmed}"` };
      }
      parsedDate = new Date(
        Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0),
      );
    } else {
      return { error: `Format de date non reconnu : "${trimmed}"` };
    }
  } else {
    return { error: 'Type de date invalide' };
  }

  if (isFutureUtcDate(parsedDate, referenceNow)) {
    return { error: 'La date ne peut pas être dans le futur' };
  }

  return { isoDate: toIsoDateString(parsedDate) };
}

/**
 * Pure amount parser for Section 5.3:
 * Accepts number or string; strips spaces/NBSP/currency labels;
 * handles "1 250,500", "1,250.500", "1.250,500", "1250.5", "350,000";
 * zero floating-point drift; max 3 decimals.
 */
export function parseImportAmount(
  rawAmount: unknown,
): { signedMillimes: number } | { error: string } {
  if (rawAmount === null || rawAmount === undefined || rawAmount === '') {
    return { error: 'Montant manquant' };
  }

  if (typeof rawAmount === 'number') {
    if (!Number.isFinite(rawAmount)) {
      return { error: 'Montant invalide' };
    }
    if (Math.abs(rawAmount) > 9_000_000_000_000) {
      return { error: 'Montant hors limites' };
    }
    const fixed = rawAmount
      .toFixed(6)
      .replace(/(\.\d*?[1-9])0+$/, '$1')
      .replace(/\.0+$/, '');
    const dotIdx = fixed.indexOf('.');
    if (dotIdx !== -1 && fixed.length - dotIdx - 1 > 3) {
      return { error: 'Le montant ne peut pas dépasser 3 décimales' };
    }
    try {
      return { signedMillimes: toMillimes(fixed) };
    } catch {
      return { error: 'Montant invalide' };
    }
  }

  if (typeof rawAmount !== 'string') {
    return { error: 'Type de montant invalide' };
  }

  let s = rawAmount.trim();
  if (!s) {
    return { error: 'Montant manquant' };
  }

  // Extract optional leading sign before/after currency
  let sign = '';
  if (s.startsWith('+') || s.startsWith('-')) {
    sign = s[0];
    s = s.slice(1).trim();
  }

  // Strip leading or trailing currency tokens (TND, DT, DINARS, EUR, USD, €, $)
  s = s
    .replace(/^(?:TND|DT|DINARS?|EUR|USD|€|\$)\s*/i, '')
    .replace(/\s*(?:TND|DT|DINARS?|EUR|USD|€|\$)$/i, '')
    .trim();

  if (!sign && (s.startsWith('+') || s.startsWith('-'))) {
    sign = s[0];
    s = s.slice(1).trim();
  }

  // Strip spaces and non-breaking spaces inside numeric value
  s = s.replace(/[\s\u00A0\u202F]+/g, '');
  if (!s) {
    return { error: 'Montant manquant' };
  }

  // Only digits, dots, and commas may remain
  if (!/^[\d.,]+$/.test(s)) {
    return { error: `Montant non numérique : "${rawAmount}"` };
  }

  const hasComma = s.includes(',');
  const hasDot = s.includes('.');
  let normalizedUnsigned = s;

  if (hasComma && hasDot) {
    const lastComma = s.lastIndexOf(',');
    const lastDot = s.lastIndexOf('.');
    if (lastDot > lastComma) {
      // e.g. "1,250.500" -> comma is thousands separator, dot is decimal
      if ((s.match(/\./g) ?? []).length > 1) {
        return { error: `Format de montant invalide : "${rawAmount}"` };
      }
      normalizedUnsigned = s.replace(/,/g, '');
    } else {
      // e.g. "1.250,500" -> dot is thousands separator, comma is decimal
      if ((s.match(/,/g) ?? []).length > 1) {
        return { error: `Format de montant invalide : "${rawAmount}"` };
      }
      normalizedUnsigned = s.replace(/\./g, '').replace(',', '.');
    }
  } else if (hasComma) {
    const commaCount = (s.match(/,/g) ?? []).length;
    if (commaCount === 1) {
      normalizedUnsigned = s.replace(',', '.');
    } else if (/^\d{1,3}(,\d{3}){2,}$/.test(s)) {
      normalizedUnsigned = s.replace(/,/g, '');
    } else {
      return { error: `Format de montant invalide : "${rawAmount}"` };
    }
  } else if (hasDot) {
    const dotCount = (s.match(/\./g) ?? []).length;
    if (dotCount > 1) {
      if (/^\d{1,3}(\.\d{3}){2,}$/.test(s)) {
        normalizedUnsigned = s.replace(/\./g, '');
      } else {
        return { error: `Format de montant invalide : "${rawAmount}"` };
      }
    }
  }

  if (!/^\d+(?:\.\d+)?$/.test(normalizedUnsigned)) {
    return { error: `Format de montant invalide : "${rawAmount}"` };
  }

  const dotIdx = normalizedUnsigned.indexOf('.');
  if (dotIdx !== -1 && normalizedUnsigned.length - dotIdx - 1 > 3) {
    return { error: 'Le montant ne peut pas dépasser 3 décimales' };
  }

  try {
    return { signedMillimes: toMillimes(`${sign}${normalizedUnsigned}`) };
  } catch {
    return { error: `Montant invalide : "${rawAmount}"` };
  }
}

/**
 * Pure type-value classifier for Format B (flat) or custom type mappings.
 */
export function parseRowKindFromType(
  rawType: unknown,
  typeValueMap?: Record<string, 'entry' | 'extract'>,
): 'entry' | 'extract' | 'missing' | 'unknown' {
  if (rawType === null || rawType === undefined) {
    return 'missing';
  }
  const str = String(rawType).trim();
  if (!str) {
    return 'missing';
  }

  if (typeValueMap) {
    if (str in typeValueMap) {
      return typeValueMap[str];
    }
    const lowerMatch = Object.entries(typeValueMap).find(
      ([k]) => k.trim().toLowerCase() === str.toLowerCase(),
    );
    if (lowerMatch) {
      return lowerMatch[1];
    }
  }

  if (str === '+') {
    return 'entry';
  }
  if (str === '-') {
    return 'extract';
  }

  const norm = normalizeKey(str);
  if (ENTRY_TYPE_VALUE_SET.has(norm)) {
    return 'entry';
  }
  if (EXTRACT_TYPE_VALUE_SET.has(norm)) {
    return 'extract';
  }

  return 'unknown';
}

/**
 * Pure description normalizer for Section 5.3:
 * Trim, collapse spaces, empty -> "Import <sourceLabel>", max 255 chars (truncate + warning).
 */
export function normalizeImportDescription(
  rawDesc: unknown,
  sourceLabel?: string,
): { description: string; warnings: string[] } {
  const warnings: string[] = [];
  const rawStr = rawDesc === null || rawDesc === undefined ? '' : String(rawDesc);
  const collapsed = normalizeWhitespace(rawStr);

  if (!collapsed) {
    const cleanSource = sourceLabel ? normalizeWhitespace(sourceLabel) : '';
    const fallback = cleanSource ? `Import ${cleanSource}` : 'Import JSON';
    return { description: fallback.slice(0, 255), warnings };
  }

  if (collapsed.length > 255) {
    warnings.push('Description tronquée à 255 caractères');
    return { description: collapsed.slice(0, 255), warnings };
  }

  return { description: collapsed, warnings };
}

function detectFieldMappingFromRows(rows: Record<string, unknown>[]): FieldMappingConfig {
  const keySet = new Set<string>();
  for (const r of rows.slice(0, 100)) {
    for (const k of Object.keys(r)) {
      keySet.add(k);
    }
  }

  const mapping: FieldMappingConfig = {};
  for (const rawKey of keySet) {
    const norm = normalizeKey(rawKey);
    if (!mapping.date && FIELD_KEY_ALIASES.date.has(norm)) {
      mapping.date = rawKey;
    } else if (!mapping.amount && FIELD_KEY_ALIASES.amount.has(norm)) {
      mapping.amount = rawKey;
    } else if (!mapping.description && FIELD_KEY_ALIASES.description.has(norm)) {
      mapping.description = rawKey;
    } else if (!mapping.category && FIELD_KEY_ALIASES.category.has(norm)) {
      mapping.category = rawKey;
    } else if (!mapping.group && FIELD_KEY_ALIASES.group.has(norm)) {
      mapping.group = rawKey;
    } else if (!mapping.type && FIELD_KEY_ALIASES.type.has(norm)) {
      mapping.type = rawKey;
    }
  }
  return mapping;
}

function readRowField(
  row: Record<string, unknown>,
  explicitKey: string | undefined,
  aliasSet: Set<string>,
): unknown {
  if (explicitKey && explicitKey in row) {
    return row[explicitKey];
  }
  for (const [k, v] of Object.entries(row)) {
    if (aliasSet.has(normalizeKey(k))) {
      return v;
    }
  }
  return undefined;
}

@Injectable()
export class ImportParserService {
  parse(options: ParseImportOptions): ParsedImportResult {
    const unwrapped = unwrapImportContent(options.content);
    const referenceNow = options.referenceNow ?? new Date();

    const categoryByNorm = new Map<string, KnownLookupItem>();
    for (const cat of options.existingCategories) {
      categoryByNorm.set(normalizeKey(cat.name), cat);
    }

    const groupByNorm = new Map<string, KnownLookupItem>();
    for (const grp of options.existingGroups) {
      groupByNorm.set(normalizeKey(grp.name), grp);
    }

    let detectedFormat: DetectedImportFormat = 'custom';
    const rawItems: Array<{
      forcedKind?: 'entry' | 'extract';
      raw: Record<string, unknown>;
    }> = [];

    if (isPlainRecord(unwrapped)) {
      let matchedGroupedKey = false;
      for (const [key, val] of Object.entries(unwrapped)) {
        if (!Array.isArray(val)) {
          continue;
        }
        const norm = normalizeKey(key);
        if (ENTRY_ARRAY_KEY_SET.has(norm)) {
          matchedGroupedKey = true;
          for (const item of val) {
            rawItems.push({
              forcedKind: 'entry',
              raw: isPlainRecord(item) ? item : { value: item },
            });
          }
        } else if (EXTRACT_ARRAY_KEY_SET.has(norm)) {
          matchedGroupedKey = true;
          for (const item of val) {
            rawItems.push({
              forcedKind: 'extract',
              raw: isPlainRecord(item) ? item : { value: item },
            });
          }
        }
      }

      if (matchedGroupedKey) {
        detectedFormat = 'grouped';
      } else {
        throw new BadRequestException(
          'Structure JSON non reconnue : objet attendu avec tableaux "recettes" / "depenses" ou tableau plat.',
        );
      }
    } else if (Array.isArray(unwrapped)) {
      for (const item of unwrapped) {
        rawItems.push({
          raw: isPlainRecord(item) ? item : { value: item },
        });
      }
      detectedFormat = 'flat';
    } else {
      throw new BadRequestException('Contenu JSON invalide : tableau ou objet attendu.');
    }

    if (rawItems.length > MAX_IMPORT_ROWS) {
      throw new BadRequestException(
        `Le fichier contient ${rawItems.length} lignes (maximum autorisé : ${MAX_IMPORT_ROWS}).`,
      );
    }

    const allRawRows = rawItems.map((item) => item.raw);
    const availableKeySet = new Set<string>();
    for (const r of allRawRows.slice(0, 250)) {
      for (const k of Object.keys(r)) {
        availableKeySet.add(k);
      }
    }
    const availableKeys = Array.from(availableKeySet);

    const autoMapping = detectFieldMappingFromRows(allRawRows);
    const hasExplicitMapping = Boolean(
      options.fieldMapping && (options.fieldMapping.date || options.fieldMapping.amount),
    );
    const resolvedFieldMapping: FieldMappingConfig = hasExplicitMapping
      ? { ...autoMapping, ...options.fieldMapping }
      : autoMapping;

    // Collect distinct sample values from the type column (if any) for custom mapping UI
    const typeColKey = resolvedFieldMapping.type;
    const sampleTypeValueSet = new Set<string>();
    if (typeColKey) {
      for (const r of allRawRows.slice(0, 250)) {
        const tv = r[typeColKey];
        if (tv !== undefined && tv !== null && String(tv).trim() !== '') {
          sampleTypeValueSet.add(String(tv).trim());
        }
      }
    }

    // If neither date nor amount could be auto-detected and no manual mapping was supplied -> custom format!
    if (
      !hasExplicitMapping &&
      rawItems.length > 0 &&
      (!resolvedFieldMapping.date || !resolvedFieldMapping.amount)
    ) {
      return {
        detectedFormat: 'custom',
        resolvedFieldMapping,
        availableKeys,
        sampleTypeValues: Array.from(sampleTypeValueSet),
        rows: [],
        unknownCategories: [],
        unknownGroups: [],
      };
    }

    // In flat mode without explicit typeValueMap, if a type key exists with unrecognized values on all rows, mark custom
    if (
      detectedFormat === 'flat' &&
      !hasExplicitMapping &&
      typeColKey &&
      sampleTypeValueSet.size > 0
    ) {
      const allUnrecognized = Array.from(sampleTypeValueSet).every(
        (val) => parseRowKindFromType(val) === 'unknown',
      );
      if (allUnrecognized) {
        return {
          detectedFormat: 'custom',
          resolvedFieldMapping,
          availableKeys,
          sampleTypeValues: Array.from(sampleTypeValueSet),
          rows: [],
          unknownCategories: [],
          unknownGroups: [],
        };
      }
    }

    const unknownCategoriesMap = new Map<string, string>();
    const unknownGroupsMap = new Map<string, string>();
    const rows: ImportPreviewRow[] = [];

    for (let index = 0; index < rawItems.length; index++) {
      const { forcedKind, raw } = rawItems[index];
      const errors: string[] = [];

      const rawDate = hasExplicitMapping
        ? resolvedFieldMapping.date
          ? raw[resolvedFieldMapping.date]
          : undefined
        : readRowField(raw, resolvedFieldMapping.date, FIELD_KEY_ALIASES.date);

      const rawAmount = hasExplicitMapping
        ? resolvedFieldMapping.amount
          ? raw[resolvedFieldMapping.amount]
          : undefined
        : readRowField(raw, resolvedFieldMapping.amount, FIELD_KEY_ALIASES.amount);

      const rawDesc = hasExplicitMapping
        ? resolvedFieldMapping.description
          ? raw[resolvedFieldMapping.description]
          : undefined
        : readRowField(raw, resolvedFieldMapping.description, FIELD_KEY_ALIASES.description);

      const rawCat = hasExplicitMapping
        ? resolvedFieldMapping.category
          ? raw[resolvedFieldMapping.category]
          : undefined
        : readRowField(raw, resolvedFieldMapping.category, FIELD_KEY_ALIASES.category);

      const rawGrp = hasExplicitMapping
        ? resolvedFieldMapping.group
          ? raw[resolvedFieldMapping.group]
          : undefined
        : readRowField(raw, resolvedFieldMapping.group, FIELD_KEY_ALIASES.group);

      const rawType = hasExplicitMapping
        ? resolvedFieldMapping.type
          ? raw[resolvedFieldMapping.type]
          : undefined
        : readRowField(raw, resolvedFieldMapping.type, FIELD_KEY_ALIASES.type);

      // Amount parsing first (needed for flat negative-amount kind inference, Section 5.2)
      const amountParsed = parseImportAmount(rawAmount);
      let kind: 'entry' | 'extract' = forcedKind ?? 'entry';

      if (!forcedKind) {
        const parsedKind = parseRowKindFromType(rawType, resolvedFieldMapping.typeValueMap);
        if (parsedKind === 'entry' || parsedKind === 'extract') {
          kind = parsedKind;
        } else if (parsedKind === 'unknown') {
          errors.push(`Type de ligne non reconnu : "${String(rawType)}"`);
        } else {
          // parsedKind === 'missing': negative amount = extract (use abs value), positive = entry
          if ('signedMillimes' in amountParsed && amountParsed.signedMillimes < 0) {
            kind = 'extract';
          } else {
            kind = 'entry';
          }
        }
      }

      let amountMillimes: number | null = null;
      if ('error' in amountParsed) {
        errors.push(amountParsed.error);
      } else {
        const signed = amountParsed.signedMillimes;
        if (
          !forcedKind &&
          parseRowKindFromType(rawType, resolvedFieldMapping.typeValueMap) === 'missing' &&
          signed < 0
        ) {
          amountMillimes = Math.abs(signed);
        } else if (!forcedKind && kind === 'extract' && signed < 0) {
          amountMillimes = Math.abs(signed);
        } else if (signed <= 0) {
          errors.push('Le montant doit être strictement supérieur à 0');
        } else {
          amountMillimes = signed;
        }
      }

      // Date parsing
      const dateParsed = parseImportDate(rawDate, referenceNow);
      let isoDate: string | null = null;
      if ('error' in dateParsed) {
        errors.push(dateParsed.error);
      } else {
        isoDate = dateParsed.isoDate;
      }

      // Description normalization
      const { description, warnings } = normalizeImportDescription(rawDesc, options.sourceLabel);

      // Category & Group matching (extracts only)
      let categoryName: string | null = null;
      let matchedCategoryId: string | null = null;
      let groupName: string | null = null;
      let matchedGroupId: string | null = null;

      if (kind === 'extract') {
        if (rawCat !== undefined && rawCat !== null && String(rawCat).trim() !== '') {
          const cleanCat = normalizeWhitespace(String(rawCat));
          const normCat = normalizeKey(cleanCat);
          const foundCat = categoryByNorm.get(normCat);
          if (foundCat) {
            categoryName = foundCat.name;
            matchedCategoryId = foundCat.id;
          } else {
            categoryName = cleanCat;
            if (!unknownCategoriesMap.has(normCat)) {
              unknownCategoriesMap.set(normCat, cleanCat);
            }
          }
        }

        if (rawGrp !== undefined && rawGrp !== null && String(rawGrp).trim() !== '') {
          const cleanGrp = normalizeWhitespace(String(rawGrp));
          const normGrp = normalizeKey(cleanGrp);
          const foundGrp = groupByNorm.get(normGrp);
          if (foundGrp) {
            groupName = foundGrp.name;
            matchedGroupId = foundGrp.id;
          } else {
            groupName = cleanGrp;
            if (!unknownGroupsMap.has(normGrp)) {
              unknownGroupsMap.set(normGrp, cleanGrp);
            }
          }
        }
      }

      const fingerprint =
        isoDate !== null && amountMillimes !== null && errors.length === 0
          ? computeFingerprint(kind, isoDate, amountMillimes, description)
          : null;

      rows.push({
        index,
        kind,
        raw,
        normalized: {
          date: isoDate,
          amountMillimes,
          amount: amountMillimes !== null ? fromMillimes(amountMillimes) : null,
          description,
          categoryName,
          matchedCategoryId,
          groupName,
          matchedGroupId,
          fingerprint,
        },
        errors,
        warnings,
        isDuplicate: false,
      });
    }

    return {
      detectedFormat: hasExplicitMapping ? 'custom' : detectedFormat,
      resolvedFieldMapping,
      availableKeys,
      sampleTypeValues: Array.from(sampleTypeValueSet),
      rows,
      unknownCategories: Array.from(unknownCategoriesMap.values()),
      unknownGroups: Array.from(unknownGroupsMap.values()),
    };
  }
}
