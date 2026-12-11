import { http } from './http';

export interface CategoryItem {
  id: string;
  name: string;
  color: string;
  isArchived: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export async function fetchCategoriesApi(
  includeArchived = true,
): Promise<{ items: CategoryItem[]; total: number }> {
  const { data } = await http.get<{ items: CategoryItem[]; total: number }>('/categories', {
    params: includeArchived ? { includeArchived: 'true' } : undefined,
  });
  return data;
}

export async function createCategoryApi(payload: {
  name: string;
  color?: string;
}): Promise<CategoryItem> {
  const { data } = await http.post<{ category: CategoryItem }>('/categories', payload);
  return data.category;
}

export async function updateCategoryApi(
  id: string,
  payload: { name?: string; color?: string },
): Promise<CategoryItem> {
  const { data } = await http.patch<{ category: CategoryItem }>(`/categories/${id}`, payload);
  return data.category;
}

export async function archiveCategoryApi(id: string, isArchived: boolean): Promise<CategoryItem> {
  const { data } = await http.patch<{ category: CategoryItem }>(`/categories/${id}/archive`, {
    isArchived,
  });
  return data.category;
}

export async function deleteCategoryApi(id: string): Promise<void> {
  await http.delete(`/categories/${id}`);
}
