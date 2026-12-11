<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { extractApiErrorMessage } from '../api/http';
import { useSettingsStore } from '../stores/settings';
import { useToastStore } from '../stores/toast';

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
      <h1 class="text-2xl font-bold text-slate-900">Paramètres</h1>
      <p class="mt-1 text-sm text-slate-500">
        Informations de votre entreprise et logo affichés dans l'en-tête des rapports PDF.
      </p>
    </div>

    <!-- Logo Card -->
    <div class="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 class="text-base font-bold text-slate-900">Logo de l'entreprise</h2>
      <p class="mt-0.5 text-xs text-slate-500">
        Format PNG ou JPG, taille maximale 1 Mo. Utilisé dans la barre latérale et les PDF.
      </p>

      <div class="mt-4 flex flex-wrap items-center gap-6">
        <div
          class="flex h-20 w-20 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
        >
          <img
            v-if="settingsStore.logoFullUrl"
            :src="settingsStore.logoFullUrl"
            alt="Logo entreprise"
            class="h-full w-full object-contain p-1"
          />
          <span v-else class="text-xs font-medium text-slate-400">Aucun logo</span>
        </div>

        <label
          class="inline-flex cursor-pointer items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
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
      class="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
      @submit.prevent="handleSave"
    >
      <h2 class="text-base font-bold text-slate-900">Coordonnées &amp; Devise</h2>

      <div class="grid gap-4 sm:grid-cols-2">
        <div class="sm:col-span-2">
          <label for="set-company" class="block text-sm font-medium text-slate-700">
            Nom de l'entreprise
          </label>
          <input
            id="set-company"
            v-model="companyName"
            type="text"
            required
            maxlength="120"
            class="mt-1 block w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
          />
        </div>

        <div class="sm:col-span-2">
          <label for="set-address" class="block text-sm font-medium text-slate-700">
            Adresse
          </label>
          <input
            id="set-address"
            v-model="address"
            type="text"
            maxlength="255"
            placeholder="Ex. Avenue Habib Bourguiba, Tunis"
            class="mt-1 block w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
          />
        </div>

        <div>
          <label for="set-phone" class="block text-sm font-medium text-slate-700">
            Téléphone
          </label>
          <input
            id="set-phone"
            v-model="phone"
            type="text"
            maxlength="60"
            placeholder="Ex. +216 71 000 000"
            class="mt-1 block w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
          />
        </div>

        <div>
          <label for="set-currency" class="block text-sm font-medium text-slate-700">
            Devise
          </label>
          <input
            id="set-currency"
            v-model="currency"
            type="text"
            required
            maxlength="10"
            placeholder="TND"
            class="mt-1 block w-full rounded-lg border border-slate-300 px-3.5 py-2 font-mono text-sm uppercase text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
          />
        </div>
      </div>

      <div class="flex justify-end pt-2">
        <button
          type="submit"
          :disabled="saving"
          class="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-60"
        >
          {{ saving ? 'Enregistrement...' : 'Enregistrer les paramètres' }}
        </button>
      </div>
    </form>
  </div>
</template>
