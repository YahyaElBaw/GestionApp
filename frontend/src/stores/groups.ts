import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import {
  archiveGroupApi,
  closeGroupApi,
  createGroupApi,
  deleteGroupApi,
  fetchGroupsApi,
  updateGroupApi,
  type GroupItem,
  type GroupScope,
} from '../api/groups.api';

export const useGroupsStore = defineStore('groups', () => {
  const items = ref<GroupItem[]>([]);
  const loading = ref(false);

  const activeItems = computed(() => items.value.filter((g) => !g.isArchived && !g.isClosed));

  async function load(includeArchived = true): Promise<void> {
    loading.value = true;
    try {
      const res = await fetchGroupsApi(includeArchived);
      items.value = res.items;
    } finally {
      loading.value = false;
    }
  }

  async function create(payload: {
    name: string;
    description?: string;
    scope?: GroupScope;
    createdDate?: string;
    closedAt?: string | null;
    amount?: string;
  }): Promise<GroupItem> {
    const created = await createGroupApi(payload);
    await load(true);
    return created;
  }

  async function update(
    id: string,
    payload: {
      name?: string;
      description?: string;
      scope?: GroupScope;
      createdDate?: string;
      closedAt?: string | null;
      amount?: string;
    },
  ): Promise<GroupItem> {
    const updated = await updateGroupApi(id, payload);
    await load(true);
    return updated;
  }

  async function setClosed(id: string, isClosed: boolean): Promise<GroupItem> {
    const updated = await closeGroupApi(id, isClosed);
    await load(true);
    return updated;
  }

  async function setArchived(id: string, isArchived: boolean): Promise<GroupItem> {
    const updated = await archiveGroupApi(id, isArchived);
    await load(true);
    return updated;
  }

  async function remove(id: string): Promise<void> {
    await deleteGroupApi(id);
    await load(true);
  }

  return {
    items,
    activeItems,
    loading,
    load,
    create,
    update,
    setClosed,
    setArchived,
    remove,
  };
});
