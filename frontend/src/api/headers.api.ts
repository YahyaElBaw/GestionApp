import { http } from './http';

export type HeaderAlignment = 'left' | 'center' | 'right';

export interface PdfHeaderItem {
  id: string;
  name: string;
  title: string;
  subtitle: string;
  details: string;
  showLogo: boolean;
  accentColor: string;
  alignment: HeaderAlignment;
  isDefault: boolean;
}

export interface CreatePdfHeaderPayload {
  name: string;
  title: string;
  subtitle?: string;
  details?: string;
  showLogo?: boolean;
  accentColor?: string;
  alignment?: HeaderAlignment;
  isDefault?: boolean;
}

export async function fetchHeadersApi(): Promise<PdfHeaderItem[]> {
  const { data } = await http.get<{ items: PdfHeaderItem[] }>('/headers');
  return data.items;
}

export async function createHeaderApi(payload: CreatePdfHeaderPayload): Promise<PdfHeaderItem> {
  const { data } = await http.post<{ header: PdfHeaderItem }>('/headers', payload);
  return data.header;
}

export async function updateHeaderApi(
  id: string,
  payload: Partial<CreatePdfHeaderPayload>,
): Promise<PdfHeaderItem> {
  const { data } = await http.patch<{ header: PdfHeaderItem }>(`/headers/${id}`, payload);
  return data.header;
}

export async function deleteHeaderApi(id: string): Promise<void> {
  await http.delete(`/headers/${id}`);
}
