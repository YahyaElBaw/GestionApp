<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  createEntryApi,
  deleteEntryApi,
  fetchEntriesApi,
  updateEntryApi,
  type EntryItem,
} from '../api/entries.api';
import { extractApiErrorMessage } from '../api/http';
import ConfirmDialog from '../components/ConfirmDialog.vue';
import DataTable from '../components/DataTable.vue';
import DateRangePicker from '../components/DateRangePicker.vue';
import Modal from '../components/Modal.vue';
import MoneyInput from '../components/MoneyInput.vue';
import MoneyText from '../components/MoneyText.vue';
import { useGroupsStore } from '../stores/groups';
import { useToastStore } from '../stores/toast';
import { formatDateDisplay, todayIsoDate } from '../utils/date';
import { toPositiveMillimes } from '../utils/money';

const route = useRoute();
const router = useRouter();
const groupsStore = useGroupsStore();
const toastStore = useToastStore();

const items = ref<EntryItem[]>([]);
const total = ref(0);
const sumAmount = ref('0.000');
const page = ref(1);
const limit = ref(20);
const loading = ref(true);

const filterFrom = ref('');
const filterTo = ref('');
const filterSearch = ref('');
const filterImportBatchId = ref(
  typeof route.query.importBatchId === 'string' ? route.query.importBatchId : '',
);

// Modal state
const modalOpen = ref(false);
const editingEntry = ref<EntryItem | null>(null);
const formDate = ref(todayIsoDate());
const formAmount = ref('');
const formDescription = ref('');
const linkWithGroup = ref(false);
const formGroupId = ref('');
const formError = ref<string | null>(null);
const saving = ref(false);

// Delete state
const deletingEntry = ref<EntryItem | null>(null);
const deleting = ref(false);

// Only groups compatible with entries ('entry' or 'both'), plus currently assigned group when editing
const selectableGroups = computed(() =>
  groupsStore.items.filter(
    (g) =>
      (!g.isArchived && !g.isClosed && (g.scope === 'entry' || g.scope === 'both')) ||
      g.id === editingEntry.value?.groupId,
  ),
);

async function loadEntries(): Promise<void> {
  loading.value = true;
  try {
    const res = await fetchEntriesApi({
      from: filterFrom.value || undefined,
      to: filterTo.value || undefined,
      q: filterSearch.value || undefined,
      importBatchId: filterImportBatchId.value || undefined,
      page: page.value,
      limit: limit.value,
    });
    items.value = res.items;
    total.value = res.total;
    sumAmount.value = res.sumAmount;
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, 'Impossible de charger les entrées.'));
  } finally {
    loading.value = false;
  }
}

let searchTimer: ReturnType<typeof setTimeout> | null = null;

function applyFilters(): void {
  if (searchTimer) {
    clearTimeout(searchTimer);
    searchTimer = null;
  }
  page.value = 1;
  void loadEntries();
}

function onSearchInput(): void {
  if (searchTimer) {
    clearTimeout(searchTimer);
  }
  searchTimer = setTimeout(() => {
    page.value = 1;
    void loadEntries();
  }, 300);
}

function clearImportBatchFilter(): void {
  filterImportBatchId.value = '';
  void router.replace({ query: {} });
  applyFilters();
}

function onPageChange(nextPage: number): void {
  page.value = nextPage;
  void loadEntries();
}

function openCreate(): void {
  editingEntry.value = null;
  formDate.value = todayIsoDate();
  formAmount.value = '';
  formDescription.value = '';
  linkWithGroup.value = false;
  formGroupId.value = selectableGroups.value[0]?.id ?? '';
  formError.value = null;
  modalOpen.value = true;
}

function openEdit(entry: EntryItem): void {
  editingEntry.value = entry;
  formDate.value = entry.date;
  formAmount.value = entry.amount;
  formDescription.value = entry.description;
  linkWithGroup.value = Boolean(entry.groupId);
  formGroupId.value = entry.groupId ?? selectableGroups.value[0]?.id ?? '';
  formError.value = null;
  modalOpen.value = true;
}

async function handleSave(): Promise<void> {
  formError.value = null;
  const description = formDescription.value.trim();
  if (!formDate.value || !description) {
    formError.value = 'La date et la description sont obligatoires.';
    return;
  }

  if (linkWithGroup.value && !formGroupId.value) {
    formError.value = 'Veuillez sélectionner un groupe ou décocher la case.';
    return;
  }

  try {
    toPositiveMillimes(formAmount.value);
  } catch {
    formError.value = 'Veuillez saisir un montant strictement positif (max 3 décimales).';
    return;
  }

  const targetGroupId = linkWithGroup.value ? formGroupId.value : null;

  saving.value = true;
  try {
    if (editingEntry.value) {
      await updateEntryApi(editingEntry.value.id, {
        date: formDate.value,
        amount: formAmount.value,
        description,
        groupId: targetGroupId,
      });
      toastStore.success('Entrée mise à jour.');
    } else {
      await createEntryApi({
        date: formDate.value,
        amount: formAmount.value,
        description,
        groupId: targetGroupId,
      });
      toastStore.success('Entrée enregistrée.');
    }
    modalOpen.value = false;
    await loadEntries();
  } catch (err: unknown) {
    formError.value = extractApiErrorMessage(err, "Impossible d'enregistrer l'entrée.");
  } finally {
    saving.value = false;
  }
}

async function handleDelete(): Promise<void> {
  if (!deletingEntry.value) return;
  deleting.value = true;
  try {
    await deleteEntryApi(deletingEntry.value.id);
    toastStore.success('Entrée supprimée.');
    deletingEntry.value = null;
    await loadEntries();
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, "Impossible de supprimer l'entrée."));
  } finally {
    deleting.value = false;
  }
}

onMounted(async () => {
  await Promise.all([groupsStore.load(true), loadEntries()]);
});
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Entrées</h1>
        <p class="mt-1 text-sm text-slate-500">
          Encaissements et recettes enregistrés dans la trésorerie.
        </p>
      </div>
      <button
        type="button"
        class="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700"
        @click="openCreate"
      >
        + Nouvelle entrée
      </button>
    </div>

    <!-- Filters Bar -->
    <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
      <div class="flex flex-wrap items-end justify-between gap-4">
        <DateRangePicker v-model:from="filterFrom" v-model:to="filterTo" @change="applyFilters" />

        <div class="flex flex-1 min-w-[220px] items-end gap-2">
          <div class="flex-1">
            <label class="block text-xs font-medium text-slate-600">Recherche</label>
            <input
              v-model="filterSearch"
              type="search"
              placeholder="Rechercher par description ou montant..."
              class="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
              @input="onSearchInput"
              @search="applyFilters"
              @keyup.enter="applyFilters"
            />
          </div>
          <button
            type="button"
            class="rounded-lg bg-slate-900 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-slate-800"
            @click="applyFilters"
          >
            Filtrer
          </button>
        </div>
      </div>

      <div
        v-if="filterImportBatchId"
        class="flex items-center justify-between rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-800"
      >
        <span>Filtre actif : lignes issues du lot d'import sélectionné.</span>
        <button
          type="button"
          class="font-semibold underline hover:text-indigo-950"
          @click="clearImportBatchFilter"
        >
          Afficher toutes les entrées
        </button>
      </div>
    </div>

    <!-- Filtered Summary Banner -->
    <div
      class="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50/70 px-5 py-3.5"
    >
      <span class="text-sm font-medium text-emerald-900">
        Total des entrées filtrées ({{ total }} ligne{{ total > 1 ? 's' : '' }})
      </span>
      <MoneyText :amount="sumAmount" class="text-lg font-bold text-emerald-800" />
    </div>

    <!-- Table -->
    <DataTable
      :loading="loading"
      :empty="items.length === 0"
      empty-message="Aucune entrée ne correspond aux critères sélectionnés."
      :total="total"
      :page="page"
      :limit="limit"
      paginated
      @page-change="onPageChange"
    >
      <table class="min-w-full divide-y divide-slate-200 text-left text-sm">
        <thead class="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th class="px-6 py-3.5">Date</th>
            <th class="px-6 py-3.5">Description</th>
            <th class="px-6 py-3.5 text-right">Montant</th>
            <th class="px-6 py-3.5 text-right">Actions</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100 bg-white">
          <tr v-for="entry in items" :key="entry.id" class="transition hover:bg-slate-50/70">
            <td class="whitespace-nowrap px-6 py-4 font-mono text-xs text-slate-600">
              {{ formatDateDisplay(entry.date) }}
            </td>
            <td class="px-6 py-4 text-slate-900">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-medium">{{ entry.description }}</span>
                <span
                  v-if="entry.isImported"
                  class="rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-semibold text-indigo-800"
                >
                  importé
                </span>
              </div>
            </td>
            <td class="whitespace-nowrap px-6 py-4 text-right font-semibold text-emerald-700">
              <MoneyText :amount="entry.amount" />
            </td>
            <td class="whitespace-nowrap px-6 py-4 text-right">
              <div class="inline-flex items-center gap-2">
                <button
                  type="button"
                  class="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  @click="openEdit(entry)"
                >
                  Modifier
                </button>
                <button
                  type="button"
                  class="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                  @click="deletingEntry = entry"
                >
                  Supprimer
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </DataTable>

    <!-- Add / Edit Modal -->
    <Modal
      :open="modalOpen"
      :title="editingEntry ? 'Modifier l’entrée' : 'Nouvelle entrée'"
      @close="modalOpen = false"
    >
      <form class="space-y-4" @submit.prevent="handleSave">
        <div
          v-if="formError"
          class="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {{ formError }}
        </div>

        <div>
          <label for="entry-date" class="block text-sm font-medium text-slate-700"> Date </label>
          <input
            id="entry-date"
            v-model="formDate"
            type="date"
            :max="todayIsoDate()"
            required
            class="mt-1 block w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
          />
        </div>

        <div>
          <label for="entry-amount" class="block text-sm font-medium text-slate-700">
            Montant
          </label>
          <div class="mt-1">
            <MoneyInput id="entry-amount" v-model="formAmount" />
          </div>
        </div>

        <div>
          <label for="entry-desc" class="block text-sm font-medium text-slate-700">
            Description
          </label>
          <input
            id="entry-desc"
            v-model="formDescription"
            type="text"
            required
            maxlength="255"
            placeholder="Ex. Vente comptoir"
            class="mt-1 block w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
          />
        </div>

        <div class="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
          <label
            class="inline-flex items-center gap-2.5 text-sm font-medium text-slate-700 cursor-pointer"
          >
            <input
              v-model="linkWithGroup"
              type="checkbox"
              class="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
            />
            <span>Associer à un groupe</span>
          </label>

          <div v-if="linkWithGroup">
            <label for="entry-grp" class="block text-xs font-medium text-slate-600">
              Groupe (Entrées ou Entrées &amp; Sorties)
            </label>
            <select
              id="entry-grp"
              v-model="formGroupId"
              required
              class="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            >
              <option value="" disabled>Choisir un groupe...</option>
              <option v-for="grp in selectableGroups" :key="grp.id" :value="grp.id">
                {{ grp.ref }} — {{ grp.name }}{{ grp.isClosed ? ' (clôturé)' : '' }}
              </option>
            </select>
            <p v-if="selectableGroups.length === 0" class="mt-1 text-xs text-amber-700">
              Aucun groupe actif de type « Entrées » ou « Entrées &amp; Sorties » disponible.
            </p>
          </div>
        </div>

        <div class="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
          <label class="inline-flex items-center gap-2.5 text-sm font-medium text-slate-700 cursor-pointer">
            <input
              v-model="linkWithGroup"
              type="checkbox"
              class="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
            />
            <span>Associer à un groupe</span>
          </label>

          <div v-if="linkWithGroup">
            <label for="entry-grp" class="block text-xs font-medium text-slate-600">
              Groupe (Entrées ou Entrées &amp; Sorties)
            </label>
            <select
              id="entry-grp"
              v-model="formGroupId"
              required
              class="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            >
              <option value="" disabled>Choisir un groupe...</option>
              <option v-for="grp in selectableGroups" :key="grp.id" :value="grp.id">
                {{ grp.ref }} — {{ grp.name }}{{ grp.isClosed ? ' (clôturé)' : '' }}
              </option>
            </select>
            <p v-if="selectableGroups.length === 0" class="mt-1 text-xs text-amber-700">
              Aucun groupe actif de type « Entrées » ou « Entrées &amp; Sorties » disponible.
            </p>
          </div>
        </div>

        <div class="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            class="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            :disabled="saving"
            @click="modalOpen = false"
          >
            Annuler
          </button>
          <button
            type="submit"
            class="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            :disabled="saving"
          >
            {{ saving ? 'Enregistrement...' : editingEntry ? 'Enregistrer' : 'Ajouter' }}
          </button>
        </div>
      </form>
    </Modal>

    <ConfirmDialog
      :open="deletingEntry !== null"
      title="Supprimer l'entrée"
      :message="
        deletingEntry
          ? `Confirmez-vous la suppression de l'entrée « ${deletingEntry.description} » ?`
          : ''
      "
      confirm-label="Supprimer"
      danger
      :loading="deleting"
      @confirm="handleDelete"
      @close="deletingEntry = null"
    />
  </div>
</template>
