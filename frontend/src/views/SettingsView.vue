<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { extractApiErrorMessage } from '../api/http';
import { useAuthStore } from '../stores/auth';
import { useSettingsStore } from '../stores/settings';
import { useToastStore } from '../stores/toast';

const authStore = useAuthStore();
const isAdmin = computed(() => authStore.user?.role === 'admin');
const settingsStore = useSettingsStore();
const toastStore = useToastStore();

const companyName = ref('');
const address = ref('');
const phone = ref('');
const currency = ref('TND');
const saving = ref(false);
const uploadingLogo = ref(false);

onMounted(async () => {
  await settingsStore.load();
  if (settingsStore.settings) {
    companyName.value = settingsStore.settings.companyName;
    address.value = settingsStore.settings.address;
    phone.value = settingsStore.settings.phone;
    currency.value = settingsStore.settings.currency;
  }
});

async function handleSave(): Promise<void> {
  if (!companyName.value.trim()) {
    toastStore.error("Le nom de l'entreprise est obligatoire.");
    return;
  }

  saving.value = true;
  try {
    await settingsStore.update({
      companyName: companyName.value.trim(),
      address: address.value.trim(),
      phone: phone.value.trim(),
      currency: currency.value.trim().toUpperCase() || 'TND',
    });
    toastStore.success('Paramètres enregistrés.');
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, "Impossible d'enregistrer les paramètres."));
  } finally {
    saving.value = false;
  }
}

async function handleLogoSelected(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  if (!['image/png', 'image/jpeg', 'image/jpg'].includes(file.type)) {
    toastStore.error('Veuillez choisir une image PNG ou JPG.');
    input.value = '';
    return;
  }
  if (file.size > 1024 * 1024) {
    toastStore.error('Le logo ne doit pas dépasser 1 Mo.');
    input.value = '';
    return;
  }

  uploadingLogo.value = true;
  try {
    await settingsStore.uploadLogo(file);
    toastStore.success('Logo mis à jour avec succès.');
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, 'Échec du téléversement du logo.'));
  } finally {
    uploadingLogo.value = false;
    input.value = '';
  }
}
</script>

<template>
  <div class="max-w-3xl space-y-6">
    <div>
      <h1 class="text-2xl font-bold text-text">Paramètres</h1>
      <p class="mt-1 text-sm text-muted">
        Informations de votre entreprise et logo affichés dans l'en-tête des rapports PDF.
      </p>
    </div>

    <!-- Logo Card -->
    <div class="rounded-xl border border-border bg-surface p-6 shadow-card">
      <h2 class="text-base font-bold text-text">Logo de l'entreprise</h2>
      <p class="mt-0.5 text-xs text-muted">
        Format PNG ou JPG, taille maximale 1 Mo. Utilisé dans la barre latérale et les PDF.
      </p>

      <div class="mt-4 flex flex-wrap items-center gap-6">
        <div
          class="flex h-20 w-20 items-center justify-center overflow-hidden rounded-xl border border-border bg-surface-2"
        >
          <img
            v-if="settingsStore.logoFullUrl"
            :src="settingsStore.logoFullUrl"
            alt="Logo entreprise"
            class="h-full w-full object-contain p-1"
          />
          <span v-else class="text-xs font-medium text-subtle">Aucun logo</span>
        </div>

        <label
          v-if="isAdmin"
          class="inline-flex cursor-pointer items-center rounded-lg border border-border-strong bg-surface px-4 py-2 text-sm font-semibold text-text shadow-card hover:bg-surface-2"
        >
          <span>{{ uploadingLogo ? 'Téléversement...' : 'Choisir un logo (PNG/JPG)' }}</span>
          <input
            type="file"
            accept="image/png,image/jpeg"
            class="hidden"
            :disabled="uploadingLogo"
            @change="handleLogoSelected"
          />
        </label>
      </div>
    </div>

    <!-- Company Details Form -->
    <form
      class="rounded-xl border border-border bg-surface p-6 shadow-card space-y-4"
      @submit.prevent="handleSave"
    >
      <h2 class="text-base font-bold text-text">Coordonnées &amp; Devise</h2>

      <div class="grid gap-4 sm:grid-cols-2">
        <div class="sm:col-span-2">
          <label for="set-company" class="block text-sm font-medium text-text">
            Nom de l'entreprise
          </label>
          <input
            id="set-company"
            v-model="companyName"
            type="text"
            required
            maxlength="120"
            :disabled="!isAdmin"
            class="mt-1 block w-full rounded-lg border border-border-strong px-3.5 py-2 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-65"
          />
        </div>

        <div class="sm:col-span-2">
          <label for="set-address" class="block text-sm font-medium text-text"> Adresse </label>
          <input
            id="set-address"
            v-model="address"
            type="text"
            maxlength="255"
            placeholder="Ex. Avenue Habib Bourguiba, Tunis"
            :disabled="!isAdmin"
            class="mt-1 block w-full rounded-lg border border-border-strong px-3.5 py-2 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-65"
          />
        </div>

        <div>
          <label for="set-phone" class="block text-sm font-medium text-text"> Téléphone </label>
          <input
            id="set-phone"
            v-model="phone"
            type="text"
            maxlength="60"
            placeholder="Ex. +216 71 000 000"
            :disabled="!isAdmin"
            class="mt-1 block w-full rounded-lg border border-border-strong px-3.5 py-2 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-65"
          />
        </div>

        <div>
          <label for="set-currency" class="block text-sm font-medium text-text"> Devise </label>
          <input
            id="set-currency"
            v-model="currency"
            type="text"
            required
            maxlength="10"
            placeholder="TND"
            :disabled="!isAdmin"
            class="mt-1 block w-full rounded-lg border border-border-strong px-3.5 py-2 font-mono text-sm uppercase text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-65"
          />
        </div>
      </div>

      <div v-if="isAdmin" class="flex justify-end pt-2">
        <button
          type="submit"
          :disabled="saving"
          class="rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-card hover:bg-primary-hover disabled:opacity-60"
        >
          {{ saving ? 'Enregistrement...' : 'Enregistrer les paramètres' }}
        </button>
      </div>
      <p v-else class="text-xs text-muted">
        Seuls les administrateurs peuvent modifier les paramètres de l'entreprise.
      </p>
    </form>
  </div>
</template>
