<script setup lang="ts">
import { FileText } from 'lucide-vue-next';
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
import { type ReportQueryParams } from '../api/reports.api';
import ConfirmDialog from '../components/ConfirmDialog.vue';
import DataTable from '../components/DataTable.vue';
import DateRangePicker from '../components/DateRangePicker.vue';
import Modal from '../components/Modal.vue';
import MoneyInput from '../components/MoneyInput.vue';
import MoneyText from '../components/MoneyText.vue';
import PdfPreviewModal from '../components/PdfPreviewModal.vue';
import { useAuthStore } from '../stores/auth';
import { useGroupsStore } from '../stores/groups';
import { useToastStore } from '../stores/toast';
import { formatDateDisplay, todayIsoDate } from '../utils/date';
import { toPositiveMillimes } from '../utils/money';

const route = useRoute();
const router = useRouter();
const groupsStore = useGroupsStore();
const authStore = useAuthStore();
const isAdmin = computed(() => authStore.user?.role === 'admin');
const pdfModalOpen = ref(false);
const pdfQueryParams = computed<ReportQueryParams>(() => ({
  type: 'entries',
  from: filterFrom.value || undefined,
  to: filterTo.value || undefined,
  q: filterSearch.value || undefined,
  importBatchId: filterImportBatchId.value || undefined,
}));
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
  }, 150);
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
        <h1 class="text-2xl font-bold text-text">Entrées</h1>
        <p class="mt-1 text-sm text-muted">
          Encaissements et recettes enregistrés dans la trésorerie.
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2.5">
        <button type="button" class="btn btn-secondary" @click="pdfModalOpen = true">
          <FileText :size="16" :stroke-width="1.75" />
          <span>Exporter PDF</span>
        </button>
        <button type="button" class="btn btn-income" @click="openCreate">+ Nouvelle entrée</button>
      </div>
    </div>

    <!-- Filters Bar (left) + Counter Box (right) on same line -->
    <div class="grid gap-4 lg:grid-cols-12 lg:items-stretch">
      <div class="card p-4 space-y-3 lg:col-span-8 xl:col-span-9">
        <DateRangePicker v-model:from="filterFrom" v-model:to="filterTo" @change="applyFilters" />

        <div>
          <label class="block text-xs font-medium text-muted">Recherche</label>
          <input
            v-model="filterSearch"
            type="search"
            placeholder="Rechercher par description ou montant..."
            class="input mt-1"
            @input="onSearchInput"
            @search="applyFilters"
            @keyup.enter="applyFilters"
          />
        </div>

        <div
          v-if="filterImportBatchId"
          class="flex items-center justify-between rounded-lg bg-primary-soft px-3 py-2 text-xs text-primary"
        >
          <span>Filtre actif : lignes issues du lot d'import sélectionné.</span>
          <button type="button" class="font-semibold underline" @click="clearImportBatchFilter">
            Afficher toutes les entrées
          </button>
        </div>
      </div>

      <!-- Counter & Total Box (right) -->
      <div
        class="card accent-top income flex flex-col justify-between p-4 lg:col-span-4 xl:col-span-3"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-semibold uppercase tracking-wide text-muted">
            Total des entrées filtrées
          </span>
          <span class="badge in num"> {{ total }} ligne{{ total > 1 ? 's' : '' }} </span>
        </div>
        <div class="mt-2 flex items-baseline justify-end">
          <MoneyText :amount="sumAmount" class="text-2xl font-bold text-income" />
        </div>
      </div>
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
      <table class="min-w-full divide-y divide-border text-left text-sm">
        <thead class="bg-surface-2 text-xs font-semibold uppercase tracking-wide text-muted">
          <tr>
            <th class="px-6 py-3.5">Date</th>
            <th class="px-6 py-3.5">Description</th>
            <th class="px-6 py-3.5 text-right">Montant</th>
            <th v-if="isAdmin" class="px-6 py-3.5 text-right">Actions</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border bg-surface">
          <tr v-for="entry in items" :key="entry.id" class="transition hover:bg-surface-2/60">
            <td class="whitespace-nowrap px-6 py-4 font-mono text-xs text-muted">
              {{ formatDateDisplay(entry.date) }}
            </td>
            <td class="px-6 py-4 text-text">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-medium">{{ entry.description }}</span>
                <span
                  v-if="entry.isImported"
                  class="rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-semibold text-primary"
                >
                  importé
                </span>
              </div>
            </td>
            <td class="whitespace-nowrap px-6 py-4 text-right font-semibold text-income">
              <MoneyText :amount="entry.amount" />
            </td>
            <td v-if="isAdmin" class="whitespace-nowrap px-6 py-4 text-right">
              <div class="inline-flex items-center gap-2">
                <button
                  type="button"
                  class="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-text hover:bg-surface-2"
                  @click="openEdit(entry)"
                >
                  Modifier
                </button>
                <button
                  type="button"
                  class="rounded-lg border border-expense/30 px-3 py-1.5 text-xs font-semibold text-expense hover:bg-expense-soft"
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
          class="rounded-lg border border-expense/30 bg-expense-soft px-4 py-3 text-sm text-expense"
        >
          {{ formError }}
        </div>

        <div>
          <label for="entry-date" class="block text-sm font-medium text-text"> Date </label>
          <input
            id="entry-date"
            v-model="formDate"
            type="date"
            :max="todayIsoDate()"
            required
            class="mt-1 block w-full rounded-lg border border-border-strong px-3.5 py-2 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>

        <div>
          <label for="entry-amount" class="block text-sm font-medium text-text"> Montant </label>
          <div class="mt-1">
            <MoneyInput id="entry-amount" v-model="formAmount" />
          </div>
        </div>

        <div>
          <label for="entry-desc" class="block text-sm font-medium text-text"> Description </label>
          <input
            id="entry-desc"
            v-model="formDescription"
            type="text"
            required
            maxlength="255"
            placeholder="Ex. Vente comptoir"
            class="mt-1 block w-full rounded-lg border border-border-strong px-3.5 py-2 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>

        <div class="rounded-lg border border-border bg-surface-2/60 p-3.5 space-y-3">
          <label
            class="inline-flex items-center gap-2.5 text-sm font-medium text-text cursor-pointer"
          >
            <input
              v-model="linkWithGroup"
              type="checkbox"
              class="h-4 w-4 rounded border-border-strong text-text focus:ring-slate-900"
            />
            <span>Associer à un groupe</span>
          </label>

          <div v-if="linkWithGroup">
            <label for="entry-grp" class="block text-xs font-medium text-muted">
              Groupe (Entrées ou Entrées &amp; Sorties)
            </label>
            <select
              id="entry-grp"
              v-model="formGroupId"
              required
              class="mt-1 block w-full rounded-lg border border-border-strong bg-surface px-3.5 py-2 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="" disabled>Choisir un groupe...</option>
              <option v-for="grp in selectableGroups" :key="grp.id" :value="grp.id">
                {{ grp.ref }} — {{ grp.name }}{{ grp.isClosed ? ' (clôturé)' : '' }}
              </option>
            </select>
            <p v-if="selectableGroups.length === 0" class="mt-1 text-xs text-warning">
              Aucun groupe actif de type « Entrées » ou « Entrées &amp; Sorties » disponible.
            </p>
          </div>
        </div>

        <div class="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            class="rounded-lg border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-text hover:bg-surface-2"
            :disabled="saving"
            @click="modalOpen = false"
          >
            Annuler
          </button>
          <button
            type="submit"
            class="rounded-lg bg-income px-4 py-2 text-sm font-semibold text-white hover:bg-income/90 disabled:opacity-60"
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
    <PdfPreviewModal
      :open="pdfModalOpen"
      title="Aperçu PDF — Entrées"
      :report-params="pdfQueryParams"
      show-group-toggle
      @close="pdfModalOpen = false"
    />
  </div>
</template>
