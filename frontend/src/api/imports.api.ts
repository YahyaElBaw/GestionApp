import { http } from './http';

export type ImportBatchStatus = 'preview' | 'committed' | 'rolled_back' | 'expired';
export type DetectedImportFormat = 'grouped' | 'flat' | 'custom';

export interface FieldMappingConfig {
  date?: string;
  amount?: string;
  description?: string;
  category?: string;
  group?: string;
  type?: string;
  typeValueMap?: Record<string, 'entry' | 'extract'>;
}

export interface ImportPreviewRow {
  index: number;
  kind: 'entry' | 'extract';
  raw: Record<string, unknown>;
  normalized: {
    date: string | null;
    amountMillimes: number | null;
    amount: string | null;
    description: string;
    categoryName: string | null;
    matchedCategoryId: string | null;
    groupName: string | null;
    matchedGroupId: string | null;
    fingerprint: string | null;
  };
  errors: string[];
  warnings: string[];
  isDuplicate: boolean;
}

export interface ImportBatchItem {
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

export interface UnknownEntityResolution {
  action: 'create' | 'map';
  targetId?: string;
  color?: string;
}

export interface EditedImportedRowSummary {
  id: string;
  kind: 'entry' | 'extract';
  date: string;
  description: string;
  amount: string;
}

export async function previewImportApi(payload: {
  fileName: string;
  sourceLabel?: string;
  content: unknown;
  fieldMapping?: FieldMappingConfig;
}): Promise<ImportBatchItem> {
  const { data } = await http.post<{ batch: ImportBatchItem }>('/imports/preview', payload);
  return data.batch;
}

export async function fetchImportsHistoryApi(): Promise<{
  items: ImportBatchItem[];
  total: number;
}> {
  const { data } = await http.get<{ items: ImportBatchItem[]; total: number }>('/imports');
  return data;
}

export async function fetchImportBatchApi(id: string): Promise<ImportBatchItem> {
  const { data } = await http.get<{ batch: ImportBatchItem }>(`/imports/${id}`);
  return data.batch;
}

export async function commitImportApi(
  id: string,
  payload: {
    categoryMapping?: Record<string, UnknownEntityResolution>;
    groupMapping?: Record<string, UnknownEntityResolution>;
    defaults?: { categoryId?: string; groupId?: string };
    skipErrors?: boolean;
    skipDuplicates?: boolean;
    groupName?: string;
    groupDescription?: string;
    groupAmount?: string;
    groupCreatedDate?: string;
    targetGroupId?: string;
    includeEntriesInGroup?: boolean;
  },
): Promise<{
  batch: ImportBatchItem;
  importedEntries: number;
  importedExtracts: number;
  groupId: string | null;
}> {
  const { data } = await http.post<{
    batch: ImportBatchItem;
    importedEntries: number;
    importedExtracts: number;
    groupId: string | null;
  }>(`/imports/${id}/commit`, payload);
  return data;
}

export async function rollbackImportApi(
  id: string,
  force = false,
): Promise<{
  batch: ImportBatchItem;
  rolledBackEntries: number;
  rolledBackExtracts: number;
}> {
  const { data } = await http.post<{
    batch: ImportBatchItem;
    rolledBackEntries: number;
    rolledBackExtracts: number;
  }>(`/imports/${id}/rollback`, { force });
  return data;
}

export async function downloadSampleImportApi(): Promise<Blob> {
  const { data } = await http.get<Blob>('/imports/sample', {
    responseType: 'blob',
  });
  return data;
}
