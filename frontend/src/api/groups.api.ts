import { http } from './http';

export interface GroupItem {
  id: string;
  name: string;
  isArchived: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export async function fetchGroupsApi(
  includeArchived = true,
): Promise<{ items: GroupItem[]; total: number }> {
  const { data } = await http.get<{ items: GroupItem[]; total: number }>('/groups', {
    params: includeArchived ? { includeArchived: 'true' } : undefined,
  });
  return data;
}

export async function createGroupApi(payload: { name: string }): Promise<GroupItem> {
  const { data } = await http.post<{ group: GroupItem }>('/groups', payload);
  return data.group;
}

export async function updateGroupApi(id: string, payload: { name?: string }): Promise<GroupItem> {
  const { data } = await http.patch<{ group: GroupItem }>(`/groups/${id}`, payload);
  return data.group;
}

export async function archiveGroupApi(id: string, isArchived: boolean): Promise<GroupItem> {
  const { data } = await http.patch<{ group: GroupItem }>(`/groups/${id}/archive`, { isArchived });
  return data.group;
}

export async function deleteGroupApi(id: string): Promise<void> {
  await http.delete(`/groups/${id}`);
}
