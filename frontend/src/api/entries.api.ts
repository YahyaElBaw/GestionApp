import { http } from './http';

export interface EntryItem {
  id: string;
  date: string;
  amount: string;
  description: string;
  categoryId?: string | null;
  category?: {
    id: string;
    name: string;
    color: string;
    isArchived: boolean;
  } | null;
  groupId: string | null;
  createdBy: string;
  importBatchId: string | null;
  isImported: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface PaginatedEntriesResponse {
  items: EntryItem[];
  total: number;
  sumAmount: string;
  page: number;
  limit: number;
}

export interface EntriesFilterParams {
  from?: string;
  to?: string;
  q?: string;
  categoryId?: string;
  categoryIds?: string[];
  importBatchId?: string;
  page?: number;
  limit?: number;
}

export async function fetchEntriesApi(
  params: EntriesFilterParams,
): Promise<PaginatedEntriesResponse> {
  const cleanParams: Record<string, string | number> = {};
  if (params.from) cleanParams.from = params.from;
  if (params.to) cleanParams.to = params.to;
  if (params.q?.trim()) cleanParams.q = params.q.trim();
  if (params.categoryIds && params.categoryIds.length > 0) {
    cleanParams.categoryIds = params.categoryIds.join(',');
  } else if (params.categoryId) {
    cleanParams.categoryId = params.categoryId;
  }
  if (params.importBatchId) cleanParams.importBatchId = params.importBatchId;
  if (params.page) cleanParams.page = params.page;
  if (params.limit) cleanParams.limit = params.limit;

  const { data } = await http.get<PaginatedEntriesResponse>('/entries', {
    params: cleanParams,
  });
  return data;
}

export async function createEntryApi(payload: {
  date: string;
  amount: string;
  description: string;
  categoryId?: string | null;
  groupId?: string | null;
}): Promise<EntryItem> {
  const { data } = await http.post<{ entry: EntryItem }>('/entries', payload);
  return data.entry;
}

export async function updateEntryApi(
  id: string,
  payload: {
    date?: string;
    amount?: string;
    description?: string;
    categoryId?: string | null;
    groupId?: string | null;
  },
): Promise<EntryItem> {
  const { data } = await http.patch<{ entry: EntryItem }>(`/entries/${id}`, payload);
  return data.entry;
}

export async function deleteEntryApi(id: string): Promise<void> {
  await http.delete(`/entries/${id}`);
}
