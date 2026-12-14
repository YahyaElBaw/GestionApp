import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { DEFAULT_API_BASE_URL } from '../api/http';
import {
  fetchSettingsApi,
  updateSettingsApi,
  uploadLogoApi,
  type SettingsItem,
} from '../api/settings.api';

export const useSettingsStore = defineStore('settings', () => {
  const settings = ref<SettingsItem | null>(null);
  const loading = ref(false);

  const currency = computed(() => settings.value?.currency || 'TND');
  const companyName = computed(() => settings.value?.companyName || 'Gestion');

  const logoFullUrl = computed(() => {
    const rel = settings.value?.logoUrl;
    if (!rel) return null;
    const apiBase = import.meta.env.VITE_API_BASE_URL ?? DEFAULT_API_BASE_URL;
    return `${apiBase.replace(/\/$/, '')}${rel}`;
  });

  async function load(): Promise<void> {
    loading.value = true;
    try {
      settings.value = await fetchSettingsApi();
    } catch {
      // Keep default fallback if settings not yet loaded
    } finally {
      loading.value = false;
    }
  }

  async function update(payload: {
    companyName?: string;
    address?: string;
    phone?: string;
    currency?: string;
  }): Promise<SettingsItem> {
    const updated = await updateSettingsApi(payload);
    settings.value = updated;
    return updated;
  }

  async function uploadLogo(file: File): Promise<SettingsItem> {
    const updated = await uploadLogoApi(file);
    settings.value = updated;
    return updated;
  }

  return {
    settings,
    loading,
    currency,
    companyName,
    logoFullUrl,
    load,
    update,
    uploadLogo,
  };
});
