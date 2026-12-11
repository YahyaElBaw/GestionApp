import { http } from './http';

export interface GroupItem {
  id: string;
  name: string;
  createdDate: string;
  closedAt: string | null;
  isClosed: boolean;
  amount: string;
  spentAmount: string;
  remainingAmount: string;
  extractsCount: number;
  isArchived: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface GroupDetailExtractItem {
  id: string;
  date: string;
  description: string;
  amount: string;
  categoryId: string;
  category: {
    id: string;
    name: string;
    color: string;
    isArchived: boolean;
  } | null;
}

export interface GroupDetailResponse {
  group: GroupItem;
  extracts: GroupDetailExtractItem[];
}

export async function fetchGroupsApi(
  includeArchived = true,
): Promise<{ items: GroupItem[]; total: number }> {
  const { data } = await http.get<{ items: GroupItem[]; total: number }>('/groups', {
    params: includeArchived ? { includeArchived: 'true' } : undefined,
  });
  return data;
}

export async function fetchGroupDetailApi(id: string): Promise<GroupDetailResponse> {
  const { data } = await http.get<GroupDetailResponse>(`/groups/${id}`);
  return data;
}

export async function createGroupApi(payload: {
  name: string;
  createdDate?: string;
  closedAt?: string | null;
  amount?: string;
}): Promise<GroupItem> {
  const { data } = await http.post<{ group: GroupItem }>('/groups', payload);
  return data.group;
}

export async function updateGroupApi(
  id: string,
  payload: {
    name?: string;
    createdDate?: string;
    closedAt?: string | null;
    amount?: string;
  },
): Promise<GroupItem> {
  const { data } = await http.patch<{ group: GroupItem }>(`/groups/${id}`, payload);
  return data.group;
}

export async function closeGroupApi(id: string, isClosed: boolean): Promise<GroupItem> {
  const { data } = await http.patch<{ group: GroupItem }>(`/groups/${id}/close`, { isClosed });
  return data.group;
}

export async function archiveGroupApi(id: string, isArchived: boolean): Promise<GroupItem> {
  const { data } = await http.patch<{ group: GroupItem }>(`/groups/${id}/archive`, { isArchived });
  return data.group;
}

export async function deleteGroupApi(id: string): Promise<void> {
  await http.delete(`/groups/${id}`);
}
