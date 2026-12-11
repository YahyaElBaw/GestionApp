import { http } from './http';

export interface SettingsItem {
  id: string;
  companyName: string;
  address: string;
  phone: string;
  logoUrl: string | null;
  currency: string;
  updatedAt?: string;
}

export async function fetchSettingsApi(): Promise<SettingsItem> {
  const { data } = await http.get<{ settings: SettingsItem }>('/settings');
  return data.settings;
}

export async function updateSettingsApi(payload: {
  companyName?: string;
  address?: string;
  phone?: string;
  currency?: string;
}): Promise<SettingsItem> {
  const { data } = await http.patch<{ settings: SettingsItem }>('/settings', payload);
  return data.settings;
}

export async function uploadLogoApi(file: File): Promise<SettingsItem> {
  const formData = new FormData();
  formData.append('file', file);
  const { data } = await http.post<{ settings: SettingsItem }>('/settings/logo', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data.settings;
}
