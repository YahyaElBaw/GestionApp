import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import {
  archiveCategoryApi,
  createCategoryApi,
  deleteCategoryApi,
  fetchCategoriesApi,
  updateCategoryApi,
  type CategoryItem,
} from '../api/categories.api';

export const useCategoriesStore = defineStore('categories', () => {
  const items = ref<CategoryItem[]>([]);
  const loading = ref(false);

  const activeItems = computed(() => items.value.filter((c) => !c.isArchived));

  async function load(includeArchived = true): Promise<void> {
    loading.value = true;
    try {
      const res = await fetchCategoriesApi(includeArchived);
      items.value = res.items;
    } finally {
      loading.value = false;
    }
  }

  async function create(payload: { name: string; color?: string }): Promise<CategoryItem> {
    const created = await createCategoryApi(payload);
    await load(true);
    return created;
  }

  async function update(
    id: string,
    payload: { name?: string; color?: string },
  ): Promise<CategoryItem> {
    const updated = await updateCategoryApi(id, payload);
    await load(true);
    return updated;
  }

  async function setArchived(id: string, isArchived: boolean): Promise<CategoryItem> {
    const updated = await archiveCategoryApi(id, isArchived);
    await load(true);
    return updated;
  }

  async function remove(id: string): Promise<void> {
    await deleteCategoryApi(id);
    await load(true);
  }

  return {
    items,
    activeItems,
    loading,
    load,
    create,
    update,
    setArchived,
    remove,
  };
});
