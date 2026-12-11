<script setup lang="ts">
import { reactive, watch } from 'vue';
import type { FieldMappingConfig } from '../api/imports.api';

const props = defineProps<{
  availableKeys: string[];
  sampleTypeValues: string[];
  initialMapping: FieldMappingConfig;
  loading?: boolean;
}>();

const emit = defineEmits<{
  (e: 'submit', mapping: FieldMappingConfig): void;
}>();

const form = reactive<{
  date: string;
  amount: string;
  description: string;
  category: string;
  group: string;
  type: string;
  typeValueMap: Record<string, 'entry' | 'extract'>;
}>({
  date: props.initialMapping.date ?? '',
  amount: props.initialMapping.amount ?? '',
  description: props.initialMapping.description ?? '',
  category: props.initialMapping.category ?? '',
  group: props.initialMapping.group ?? '',
  type: props.initialMapping.type ?? '',
  typeValueMap: { ...(props.initialMapping.typeValueMap ?? {}) },
});

watch(
  () => props.sampleTypeValues,
  (vals) => {
    for (const v of vals) {
      if (!form.typeValueMap[v]) {
        form.typeValueMap[v] = 'extract';
      }
    }
  },
  { immediate: true },
);

function handleSubmit(): void {
  const payload: FieldMappingConfig = {};
  if (form.date) payload.date = form.date;
  if (form.amount) payload.amount = form.amount;
  if (form.description) payload.description = form.description;
  if (form.category) payload.category = form.category;
  if (form.group) payload.group = form.group;
  if (form.type) {
    payload.type = form.type;
    payload.typeValueMap = { ...form.typeValueMap };
  }
  emit('submit', payload);
}
</script>

<template>
  <form
    class="rounded-xl border border-amber-200 bg-amber-50/50 p-6 shadow-sm space-y-5"
    @submit.prevent="handleSubmit"
  >
    <div>
      <h2 class="text-lg font-bold text-slate-900">Mappage manuel des colonnes JSON</h2>
      <p class="mt-1 text-sm text-slate-600">
        Certaines clés de votre fichier n'ont pas été reconnues automatiquement. Associez chaque
        champ cible à la clé correspondante.
      </p>
    </div>

    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <div>
        <label class="block text-xs font-semibold uppercase text-slate-700"> Date * </label>
        <select
          v-model="form.date"
          required
          class="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="" disabled>Choisir une clé...</option>
          <option v-for="k in availableKeys" :key="k" :value="k">{{ k }}</option>
        </select>
      </div>

      <div>
        <label class="block text-xs font-semibold uppercase text-slate-700"> Montant * </label>
        <select
          v-model="form.amount"
          required
          class="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="" disabled>Choisir une clé...</option>
          <option v-for="k in availableKeys" :key="k" :value="k">{{ k }}</option>
        </select>
      </div>

      <div>
        <label class="block text-xs font-semibold uppercase text-slate-700"> Description </label>
        <select
          v-model="form.description"
          class="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">(Aucune — défaut)</option>
          <option v-for="k in availableKeys" :key="k" :value="k">{{ k }}</option>
        </select>
      </div>

      <div>
        <label class="block text-xs font-semibold uppercase text-slate-700">
          Type (recette / dépense)
        </label>
        <select
          v-model="form.type"
          class="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">(Déduire par signe du montant)</option>
          <option v-for="k in availableKeys" :key="k" :value="k">{{ k }}</option>
        </select>
      </div>

      <div>
        <label class="block text-xs font-semibold uppercase text-slate-700">
          Catégorie (sorties)
        </label>
        <select
          v-model="form.category"
          class="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">(Défaut)</option>
          <option v-for="k in availableKeys" :key="k" :value="k">{{ k }}</option>
        </select>
      </div>

      <div>
        <label class="block text-xs font-semibold uppercase text-slate-700">
          Groupe (sorties)
        </label>
        <select
          v-model="form.group"
          class="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">(Défaut)</option>
          <option v-for="k in availableKeys" :key="k" :value="k">{{ k }}</option>
        </select>
      </div>
    </div>

    <div
      v-if="form.type && sampleTypeValues.length > 0"
      class="rounded-lg border border-amber-200 bg-white p-4 space-y-3"
    >
      <p class="text-xs font-semibold uppercase text-slate-700">
        Correspondance des valeurs de type
      </p>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div
          v-for="val in sampleTypeValues"
          :key="val"
          class="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2"
        >
          <span class="font-mono text-xs font-semibold text-slate-800">
            {{ val }}
          </span>
          <select
            v-model="form.typeValueMap[val]"
            class="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
          >
            <option value="entry">Recette (Entrée)</option>
            <option value="extract">Dépense (Sortie)</option>
          </select>
        </div>
      </div>
    </div>

    <div class="flex justify-end">
      <button
        type="submit"
        :disabled="loading"
        class="rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
      >
        {{ loading ? 'Analyse en cours...' : 'Relancer la prévisualisation' }}
      </button>
    </div>
  </form>
</template>
