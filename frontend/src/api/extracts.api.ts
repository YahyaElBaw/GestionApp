import { http } from './http';

export interface ExtractItem {
  id: string;
  date: string;
  amount: string;
  description: string;
  categoryId: string;
  category: {
    id: string;
    name: string;
    color: string;
    isArchived: boolean;
  } | null;
  groupId: string | null;
  group: {
    id: string;
    name: string;
    isArchived: boolean;
    isClosed?: boolean;
  } | null;
  createdBy: string;
  importBatchId: string | null;
  isImported: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface PaginatedExtractsResponse {
  items: ExtractItem[];
  total: number;
  sumAmount: string;
  page: number;
  limit: number;
}

export interface ExtractsFilterParams {
  from?: string;
  to?: string;
  q?: string;
  categoryId?: string;
  categoryIds?: string[];
  groupId?: string;
  importBatchId?: string;
  page?: number;
  limit?: number;
}

export async function fetchExtractsApi(
  params: ExtractsFilterParams,
): Promise<PaginatedExtractsResponse> {
  const cleanParams: Record<string, string | number> = {};
  if (params.from) cleanParams.from = params.from;
  if (params.to) cleanParams.to = params.to;
  if (params.q?.trim()) cleanParams.q = params.q.trim();
  if (params.categoryIds && params.categoryIds.length > 0) {
    cleanParams.categoryIds = params.categoryIds.join(',');
  } else if (params.categoryId) {
    cleanParams.categoryId = params.categoryId;
  }
  if (params.groupId) cleanParams.groupId = params.groupId;
  if (params.importBatchId) cleanParams.importBatchId = params.importBatchId;
  if (params.page) cleanParams.page = params.page;
  if (params.limit) cleanParams.limit = params.limit;

  const { data } = await http.get<PaginatedExtractsResponse>('/extracts', {
    params: cleanParams,
  });
  return data;
}

export async function createExtractApi(payload: {
  date: string;
  amount: string;
  description: string;
  categoryId: string;
  groupId?: string | null;
}): Promise<ExtractItem> {
  const { data } = await http.post<{ extract: ExtractItem }>('/extracts', payload);
  return data.extract;
}

export async function updateExtractApi(
  id: string,
  payload: {
    date?: string;
    amount?: string;
    description?: string;
    categoryId?: string;
    groupId?: string | null;
  },
): Promise<ExtractItem> {
  const { data } = await http.patch<{ extract: ExtractItem }>(`/extracts/${id}`, payload);
  return data.extract;
}

export async function deleteExtractApi(id: string): Promise<void> {
  await http.delete(`/extracts/${id}`);
}
