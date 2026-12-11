<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { extractApiErrorMessage } from '../api/http';
import {
  commitImportApi,
  downloadSampleImportApi,
  previewImportApi,
  type FieldMappingConfig,
  type ImportBatchItem,
  type UnknownEntityResolution,
} from '../api/imports.api';
import DropZone from '../components/DropZone.vue';
import ImportPreviewTable from '../components/ImportPreviewTable.vue';
import MappingPanel from '../components/MappingPanel.vue';
import MoneyInput from '../components/MoneyInput.vue';
import MoneyText from '../components/MoneyText.vue';
import StatCard from '../components/StatCard.vue';
import { useCategoriesStore } from '../stores/categories';
import { useGroupsStore } from '../stores/groups';
import { useToastStore } from '../stores/toast';
import { todayIsoDate } from '../utils/date';
import { parseJsonTextWithPosition } from '../utils/import-file';

const categoriesStore = useCategoriesStore();
const groupsStore = useGroupsStore();
const toastStore = useToastStore();

const sourceLabel = ref('');
const selectedFileName = ref('');
const parsedJsonContent = ref<unknown>(null);
const jsonError = ref<string | null>(null);

const previewing = ref(false);
const committing = ref(false);
const batch = ref<ImportBatchItem | null>(null);

const categoryResolution = reactive<Record<string, UnknownEntityResolution>>({});
const defaultCategoryId = ref('');
const groupMode = ref<'create' | 'existing'>('create');
const groupName = ref('');
const groupDescription = ref('');
const groupAmount = ref('');
const groupCreatedDate = ref(todayIsoDate());
const targetGroupId = ref('');
const includeEntriesInGroup = ref(false);
const skipErrors = ref(false);
const skipDuplicates = ref(true);

const commitResult = ref<{
  batchId: string;
  importedEntries: number;
  importedExtracts: number;
  groupId: string | null;
} | null>(null);

function initializeResolutions(b: ImportBatchItem): void {
  for (const key of Object.keys(categoryResolution)) {
    delete categoryResolution[key];
  }

  for (const catName of b.unknownCategories) {
    categoryResolution[catName] = { action: 'create', color: '#64748b' };
  }

  const divers = categoriesStore.activeItems.find((c) => c.name.toLowerCase() === 'divers');
  defaultCategoryId.value = divers?.id ?? categoriesStore.activeItems[0]?.id ?? '';

  groupMode.value = 'create';
  groupName.value = b.suggestedGroupName || '';
  groupDescription.value = '';
  groupAmount.value = b.stats.totalExtractsAmount || '0.000';
  groupCreatedDate.value = todayIsoDate();
  targetGroupId.value = groupsStore.activeItems[0]?.id ?? '';
  includeEntriesInGroup.value = false;
}

async function runPreview(fieldMapping?: FieldMappingConfig): Promise<void> {
  if (!parsedJsonContent.value || !selectedFileName.value) return;
  previewing.value = true;
  commitResult.value = null;
  try {
    const res = await previewImportApi({
      fileName: selectedFileName.value,
      sourceLabel: sourceLabel.value.trim() || undefined,
      content: parsedJsonContent.value,
      fieldMapping,
    });
    batch.value = res;
    initializeResolutions(res);
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, "Échec de l'analyse du fichier JSON."));
  } finally {
    previewing.value = false;
  }
}

function handleFileSelected(file: File): void {
  jsonError.value = null;
  batch.value = null;
  commitResult.value = null;
  selectedFileName.value = file.name;

  const reader = new FileReader();
  reader.onload = () => {
    const rawText = typeof reader.result === 'string' ? reader.result : '';
    const parsed = parseJsonTextWithPosition(rawText);
    if (!parsed.ok) {
      jsonError.value = parsed.error;
      parsedJsonContent.value = null;
      return;
    }
    parsedJsonContent.value = parsed.data;
    void runPreview();
  };
  reader.onerror = () => {
    jsonError.value = 'Impossible de lire le fichier sélectionné.';
  };
  reader.readAsText(file, 'utf-8');
}

function handleDropZoneError(msg: string): void {
  jsonError.value = msg;
  toastStore.error(msg);
}

async function handleDownloadSample(): Promise<void> {
  try {
    const blob = await downloadSampleImportApi();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'sample-import.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, 'Impossible de télécharger le fichier exemple.'));
  }
}

async function handleCommit(): Promise<void> {
  if (!batch.value) return;
  committing.value = true;
  try {
    const res = await commitImportApi(batch.value.id, {
      categoryMapping: categoryResolution,
      defaults: {
        categoryId: defaultCategoryId.value || undefined,
      },
      ...(groupMode.value === 'existing' && targetGroupId.value
        ? { targetGroupId: targetGroupId.value }
        : {
            groupName: groupName.value.trim() || undefined,
            groupDescription: groupDescription.value.trim() || undefined,
            groupAmount: groupAmount.value.trim() || undefined,
            groupCreatedDate: groupCreatedDate.value || undefined,
          }),
      includeEntriesInGroup: includeEntriesInGroup.value,
      skipErrors: skipErrors.value,
      skipDuplicates: skipDuplicates.value,
    });
    commitResult.value = {
      batchId: res.batch.id,
      importedEntries: res.importedEntries,
      importedExtracts: res.importedExtracts,
      groupId: res.groupId,
    };
    batch.value = null;
    await Promise.all([categoriesStore.load(true), groupsStore.load(true)]);
    toastStore.success(
      `Import terminé : ${res.importedEntries} entrée(s) et ${res.importedExtracts} sortie(s) importées.`,
    );
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, "Échec de la validation de l'import."));
  } finally {
    committing.value = false;
  }
}

function resetWizard(): void {
  batch.value = null;
  commitResult.value = null;
  jsonError.value = null;
  parsedJsonContent.value = null;
  selectedFileName.value = '';
}

onMounted(async () => {
  await Promise.all([categoriesStore.load(true), groupsStore.load(true)]);
});
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Import JSON</h1>
        <p class="mt-1 text-sm text-slate-500">
          Importez vos recettes (entrées) et dépenses (regroupées dans un Groupe de sorties) avec
          prévisualisation et annulation possible.
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          class="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          @click="handleDownloadSample"
        >
          Télécharger un exemple
        </button>
        <RouterLink
          to="/import/history"
          class="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Historique d'import
        </RouterLink>
      </div>
    </div>

    <!-- Step 1: Drop Zone & Source -->
    <div
      v-if="!commitResult"
      class="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
    >
      <div class="max-w-md">
        <label for="import-source" class="block text-sm font-medium text-slate-700">
          Source (optionnel)
        </label>
        <input
          id="import-source"
          v-model="sourceLabel"
          type="text"
          maxlength="120"
          placeholder="Ex. App recettes bureau"
          class="mt-1 block w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
        />
      </div>

      <DropZone
        :disabled="previewing || committing"
        @file-selected="handleFileSelected"
        @error="handleDropZoneError"
      />

      <div
        v-if="jsonError"
        class="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        role="alert"
      >
        {{ jsonError }}
      </div>

      <div v-if="previewing" class="text-sm text-slate-600">
        Analyse du fichier « {{ selectedFileName }} » en cours...
      </div>
    </div>

    <!-- Step 4: Manual Mapping -->
    <MappingPanel
      v-if="batch && batch.detectedFormat === 'custom' && (batch.rows?.length ?? 0) === 0"
      :available-keys="batch.availableKeys"
      :sample-type-values="batch.sampleTypeValues"
      :initial-mapping="batch.fieldMapping"
      :loading="previewing"
      @submit="runPreview"
    />

    <!-- Step 5: Preview Screen -->
    <template v-else-if="batch">
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Recettes détectées" variant="positive">
          <div class="flex flex-col">
            <span>{{ batch.stats.entries }}</span>
            <MoneyText
              :amount="batch.stats.totalEntriesAmount"
              class="mt-1 text-sm font-semibold text-emerald-700"
            />
          </div>
        </StatCard>
        <StatCard label="Dépenses détectées" variant="negative">
          <div class="flex flex-col">
            <span>{{ batch.stats.extracts }}</span>
            <MoneyText
              :amount="batch.stats.totalExtractsAmount"
              class="mt-1 text-sm font-semibold text-rose-700"
            />
          </div>
        </StatCard>
        <StatCard label="Lignes en erreur">
          <span :class="batch.stats.errors > 0 ? 'text-rose-700' : 'text-slate-900'">
            {{ batch.stats.errors }}
          </span>
        </StatCard>
        <StatCard label="Doublons détectés">
          <span :class="batch.stats.duplicates > 0 ? 'text-amber-700' : 'text-slate-900'">
            {{ batch.stats.duplicates }}
          </span>
        </StatCard>
      </div>

      <!-- Group Assignment for Imported Dépenses -->
      <div
        v-if="batch.stats.extracts > 0"
        class="rounded-xl border border-indigo-200 bg-indigo-50/50 p-5 space-y-4"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-base font-bold text-slate-900">Groupe des dépenses importées</h2>
            <p class="mt-0.5 text-xs text-slate-600">
              Toutes les sorties de ce fichier JSON seront regroupées dans ce Groupe.
            </p>
          </div>
          <span
            v-if="groupMode === 'create' && batch.suggestedGroupRef"
            class="rounded-md border border-indigo-200 bg-white px-2.5 py-1 font-mono text-xs font-bold text-indigo-800"
          >
            Réf. auto : {{ batch.suggestedGroupRef }}
          </span>
        </div>

        <div class="flex flex-wrap gap-4 text-sm">
          <label class="inline-flex items-center gap-2 cursor-pointer">
            <input v-model="groupMode" type="radio" value="create" />
            <span class="font-medium">Créer un nouveau groupe</span>
          </label>
          <label
            v-if="groupsStore.activeItems.length > 0"
            class="inline-flex items-center gap-2 cursor-pointer"
          >
            <input v-model="groupMode" type="radio" value="existing" />
            <span class="font-medium">Ajouter à un groupe actif existant</span>
          </label>
        </div>

        <div v-if="groupMode === 'create'" class="grid gap-4 sm:grid-cols-3">
          <div class="sm:col-span-2">
            <label class="block text-xs font-semibold uppercase text-slate-600">
              Nom du groupe
            </label>
            <input
              v-model="groupName"
              type="text"
              maxlength="120"
              placeholder="Dépenses décembre 2026"
              class="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label class="block text-xs font-semibold uppercase text-slate-600">
              Date de création
            </label>
            <input
              v-model="groupCreatedDate"
              type="date"
              class="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div class="sm:col-span-2">
            <label class="block text-xs font-semibold uppercase text-slate-600">
              Description du groupe (optionnel)
            </label>
            <input
              v-model="groupDescription"
              type="text"
              maxlength="500"
              placeholder="Ex. Import mensuel depuis application externe"
              class="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label class="block text-xs font-semibold uppercase text-slate-600">
              Montant alloué au groupe
            </label>
            <div class="mt-1">
              <MoneyInput v-model="groupAmount" :required="false" />
            </div>
          </div>
        </div>

        <div v-else class="max-w-md">
          <label class="block text-xs font-semibold uppercase text-slate-600">
            Groupe actif cible
          </label>
          <select
            v-model="targetGroupId"
            class="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option v-for="grp in groupsStore.activeItems" :key="grp.id" :value="grp.id">
              {{ grp.ref }} — {{ grp.name }}
            </option>
          </select>
        </div>

        <label
          v-if="batch.stats.entries > 0"
          class="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer"
        >
          <input
            v-model="includeEntriesInGroup"
            type="checkbox"
            class="h-4 w-4 rounded border-slate-300 text-indigo-600"
          />
          <span>Associer également les recettes (entrées) à ce groupe</span>
        </label>
      </div>

      <!-- Unknown Categories Panel -->
      <div
        v-if="batch.unknownCategories.length > 0"
        class="rounded-xl border border-amber-200 bg-amber-50/60 p-5 space-y-3"
      >
        <h2 class="text-base font-bold text-slate-900">Catégories inconnues</h2>
        <div
          v-for="catName in batch.unknownCategories"
          :key="catName"
          class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-white px-4 py-2.5 text-sm"
        >
          <span class="font-medium text-slate-900">{{ catName }}</span>
          <div class="flex items-center gap-2">
            <select
              v-model="categoryResolution[catName].action"
              class="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            >
              <option value="create">Créer « {{ catName }} »</option>
              <option value="map">Associer à une catégorie existante</option>
            </select>
            <select
              v-if="categoryResolution[catName].action === 'map'"
              v-model="categoryResolution[catName].targetId"
              class="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            >
              <option
                v-for="existing in categoriesStore.activeItems"
                :key="existing.id"
                :value="existing.id"
              >
                {{ existing.name }}
              </option>
            </select>
          </div>
        </div>
      </div>

      <!-- Preview Table -->
      <ImportPreviewTable :rows="batch.rows ?? []" />

      <!-- Commit Options & Actions -->
      <div class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div class="max-w-md">
          <label class="block text-xs font-semibold uppercase text-slate-600">
            Catégorie par défaut (dépenses sans catégorie)
          </label>
          <select
            v-model="defaultCategoryId"
            class="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option v-for="cat in categoriesStore.activeItems" :key="cat.id" :value="cat.id">
              {{ cat.name }}
            </option>
          </select>
        </div>

        <div
          class="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4"
        >
          <div class="flex flex-wrap items-center gap-6 text-sm text-slate-700">
            <label class="inline-flex items-center gap-2 cursor-pointer">
              <input
                v-model="skipErrors"
                type="checkbox"
                class="h-4 w-4 rounded border-slate-300 text-slate-900"
              />
              <span>Ignorer les lignes en erreur</span>
            </label>
            <label class="inline-flex items-center gap-2 cursor-pointer">
              <input
                v-model="skipDuplicates"
                type="checkbox"
                class="h-4 w-4 rounded border-slate-300 text-slate-900"
              />
              <span>Ignorer les doublons</span>
            </label>
          </div>

          <div class="flex items-center gap-3">
            <button
              type="button"
              class="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              @click="resetWizard"
            >
              Annuler
            </button>
            <button
              type="button"
              :disabled="committing || (batch.stats.errors > 0 && !skipErrors)"
              class="rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              @click="handleCommit"
            >
              {{ committing ? 'Importation...' : 'Confirmer et importer' }}
            </button>
          </div>
        </div>
      </div>
    </template>

    <!-- Step 6: Commit Success -->
    <div
      v-if="commitResult"
      class="rounded-xl border border-emerald-200 bg-emerald-50 p-6 shadow-sm space-y-4"
    >
      <h2 class="text-lg font-bold text-emerald-900">Importation réussie !</h2>
      <p class="text-sm text-emerald-800">
        <strong>{{ commitResult.importedEntries }}</strong> entrée(s) et
        <strong>{{ commitResult.importedExtracts }}</strong> sortie(s) ont été ajoutées dans la base
        de données.
      </p>
      <div class="flex flex-wrap items-center gap-3">
        <RouterLink
          v-if="commitResult.groupId"
          to="/groups"
          class="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Voir le groupe de dépenses
        </RouterLink>
        <RouterLink
          :to="{ path: '/entries', query: { importBatchId: commitResult.batchId } }"
          class="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
        >
          Voir les entrées importées
        </RouterLink>
        <RouterLink
          :to="{ path: '/extracts', query: { importBatchId: commitResult.batchId } }"
          class="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          Voir les sorties importées
        </RouterLink>
        <button
          type="button"
          class="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          @click="resetWizard"
        >
          Nouvel import
        </button>
      </div>
    </div>
  </div>
</template>
