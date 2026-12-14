<script setup lang="ts">
import { ChevronDown, FileText } from 'lucide-vue-next';
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  createExtractApi,
  deleteExtractApi,
  fetchExtractsApi,
  updateExtractApi,
  type ExtractItem,
} from '../api/extracts.api';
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
import { useCategoriesStore } from '../stores/categories';
import { useGroupsStore } from '../stores/groups';
import { useToastStore } from '../stores/toast';
import { formatDateDisplay, todayIsoDate } from '../utils/date';
import { toPositiveMillimes } from '../utils/money';

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const isAdmin = computed(() => authStore.user?.role === 'admin');
const pdfModalOpen = ref(false);
const pdfQueryParams = computed<ReportQueryParams>(() => ({
  type: 'extracts',
  from: filterFrom.value || undefined,
  to: filterTo.value || undefined,
  q: filterSearch.value || undefined,
  categoryIds: filterCategoryIds.value.length > 0 ? filterCategoryIds.value : undefined,
  importBatchId: filterImportBatchId.value || undefined,
}));
const categoriesStore = useCategoriesStore();
const groupsStore = useGroupsStore();
const toastStore = useToastStore();

const items = ref<ExtractItem[]>([]);
const total = ref(0);
const sumAmount = ref('0.000');
const page = ref(1);
const limit = ref(20);
const loading = ref(true);

const filterFrom = ref('');
const filterTo = ref('');
const filterSearch = ref('');
const filterCategoryIds = ref<string[]>([]);
const categoryDropdownOpen = ref(false);
const categoryDropdownRef = ref<HTMLElement | null>(null);
const filterImportBatchId = ref(
  typeof route.query.importBatchId === 'string' ? route.query.importBatchId : '',
);

// Modal state
const modalOpen = ref(false);
const editingExtract = ref<ExtractItem | null>(null);
const formDate = ref(todayIsoDate());
const formAmount = ref('');
const formDescription = ref('');
const formCategoryId = ref('');
const linkWithGroup = ref(false);
const formGroupId = ref('');
const formError = ref<string | null>(null);
const saving = ref(false);

// Delete state
const deletingExtract = ref<ExtractItem | null>(null);
const deleting = ref(false);

// Rule R6: Forms hide archived items, except the one currently assigned when editing
const selectableCategories = computed(() =>
  categoriesStore.items.filter((c) => !c.isArchived || c.id === editingExtract.value?.categoryId),
);

const selectableGroups = computed(() =>
  groupsStore.items.filter(
    (g) =>
      (!g.isArchived && !g.isClosed && g.scope !== 'entry') ||
      g.id === editingExtract.value?.groupId,
  ),
);

async function loadExtracts(): Promise<void> {
  loading.value = true;
  try {
    const res = await fetchExtractsApi({
      from: filterFrom.value || undefined,
      to: filterTo.value || undefined,
      q: filterSearch.value || undefined,
      categoryIds: filterCategoryIds.value.length > 0 ? filterCategoryIds.value : undefined,
      importBatchId: filterImportBatchId.value || undefined,
      page: page.value,
      limit: limit.value,
    });
    items.value = res.items;
    total.value = res.total;
    sumAmount.value = res.sumAmount;
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, 'Impossible de charger les sorties.'));
  } finally {
    loading.value = false;
  }
}

let searchTimer: ReturnType<typeof setTimeout> | null = null;

const categoryFilterLabel = computed(() => {
  if (filterCategoryIds.value.length === 0) {
    return 'Toutes les catégories';
  }
  if (filterCategoryIds.value.length === 1) {
    const found = categoriesStore.items.find((c) => c.id === filterCategoryIds.value[0]);
    return found?.name ?? '1 catégorie';
  }
  return `${filterCategoryIds.value.length} catégories`;
});

function toggleFilterCategory(id: string): void {
  if (filterCategoryIds.value.includes(id)) {
    filterCategoryIds.value = filterCategoryIds.value.filter((c) => c !== id);
  } else {
    filterCategoryIds.value = [...filterCategoryIds.value, id];
  }
  applyFilters();
}

function clearFilterCategories(): void {
  filterCategoryIds.value = [];
  categoryDropdownOpen.value = false;
  applyFilters();
}

function handleDocumentClick(event: MouseEvent): void {
  if (
    categoryDropdownOpen.value &&
    categoryDropdownRef.value &&
    !categoryDropdownRef.value.contains(event.target as Node)
  ) {
    categoryDropdownOpen.value = false;
  }
}

function applyFilters(): void {
  if (searchTimer) {
    clearTimeout(searchTimer);
    searchTimer = null;
  }
  page.value = 1;
  void loadExtracts();
}

function onSearchInput(): void {
  if (searchTimer) {
    clearTimeout(searchTimer);
  }
  searchTimer = setTimeout(() => {
    page.value = 1;
    void loadExtracts();
  }, 150);
}

function clearImportBatchFilter(): void {
  filterImportBatchId.value = '';
  void router.replace({ query: {} });
  applyFilters();
}

function onPageChange(nextPage: number): void {
  page.value = nextPage;
  void loadExtracts();
}

function openCreate(): void {
  editingExtract.value = null;
  formDate.value = todayIsoDate();
  formAmount.value = '';
  formDescription.value = '';
  formCategoryId.value = categoriesStore.activeItems[0]?.id ?? '';
  linkWithGroup.value = false;
  formGroupId.value = selectableGroups.value[0]?.id ?? '';
  formError.value = null;
  modalOpen.value = true;
}

function openEdit(item: ExtractItem): void {
  editingExtract.value = item;
  formDate.value = item.date;
  formAmount.value = item.amount;
  formDescription.value = item.description;
  formCategoryId.value = item.categoryId;
  linkWithGroup.value = Boolean(item.groupId);
  formGroupId.value = item.groupId ?? selectableGroups.value[0]?.id ?? '';
  formError.value = null;
  modalOpen.value = true;
}

async function handleSave(): Promise<void> {
  formError.value = null;
  const description = formDescription.value.trim();
  if (!formDate.value || !description || !formCategoryId.value) {
    formError.value = 'Veuillez remplir la date, le montant, la description et la catégorie.';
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
    if (editingExtract.value) {
      await updateExtractApi(editingExtract.value.id, {
        date: formDate.value,
        amount: formAmount.value,
        description,
        categoryId: formCategoryId.value,
        groupId: targetGroupId,
      });
      toastStore.success('Sortie mise à jour.');
    } else {
      await createExtractApi({
        date: formDate.value,
        amount: formAmount.value,
        description,
        categoryId: formCategoryId.value,
        groupId: targetGroupId,
      });
      toastStore.success('Sortie enregistrée.');
    }
    modalOpen.value = false;
    await loadExtracts();
  } catch (err: unknown) {
    formError.value = extractApiErrorMessage(err, "Impossible d'enregistrer la sortie.");
  } finally {
    saving.value = false;
  }
}

async function handleDelete(): Promise<void> {
  if (!deletingExtract.value) return;
  deleting.value = true;
  try {
    await deleteExtractApi(deletingExtract.value.id);
    toastStore.success('Sortie supprimée.');
    deletingExtract.value = null;
    await loadExtracts();
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, 'Impossible de supprimer la sortie.'));
  } finally {
    deleting.value = false;
  }
}

onMounted(async () => {
  window.addEventListener('click', handleDocumentClick);
  await Promise.all([categoriesStore.load(true), groupsStore.load(true), loadExtracts()]);
});

onUnmounted(() => {
  window.removeEventListener('click', handleDocumentClick);
});
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 class="text-2xl font-bold text-text">Sorties</h1>
        <p class="mt-1 text-sm text-muted">Décaissements et dépenses classés par catégorie.</p>
      </div>
      <div class="flex flex-wrap items-center gap-2.5">
        <button type="button" class="btn btn-secondary" @click="pdfModalOpen = true">
          <FileText :size="16" :stroke-width="1.75" />
          <span>Exporter PDF</span>
        </button>
        <button type="button" class="btn btn-expense" @click="openCreate">+ Nouvelle sortie</button>
      </div>
    </div>

    <!-- Filters Bar (left) + Counter Box (right) on same line -->
    <div class="grid gap-4 lg:grid-cols-12 lg:items-stretch">
      <div class="card p-4 space-y-3 lg:col-span-8 xl:col-span-9">
        <div class="flex flex-wrap items-end gap-4">
          <DateRangePicker v-model:from="filterFrom" v-model:to="filterTo" @change="applyFilters" />

          <div ref="categoryDropdownRef" class="relative min-w-[220px] flex-1">
            <label class="block text-xs font-medium text-muted">Catégories</label>
            <button
              type="button"
              class="input mt-1 flex items-center justify-between text-left"
              @click="categoryDropdownOpen = !categoryDropdownOpen"
            >
              <span class="truncate">{{ categoryFilterLabel }}</span>
              <ChevronDown :size="16" :stroke-width="1.75" class="shrink-0 text-muted" />
            </button>

            <div
              v-if="categoryDropdownOpen"
              class="card absolute left-0 right-0 z-30 mt-1.5 max-h-64 overflow-y-auto p-2 shadow-pop"
            >
              <button
                type="button"
                class="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-primary hover:bg-surface-2"
                @click="clearFilterCategories"
              >
                <span>Toutes les catégories</span>
                <span v-if="filterCategoryIds.length === 0">✓</span>
              </button>
              <div class="my-1 border-t border-border" />
              <label
                v-for="cat in categoriesStore.items"
                :key="cat.id"
                class="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm text-text hover:bg-surface-2"
              >
                <input
                  type="checkbox"
                  :checked="filterCategoryIds.includes(cat.id)"
                  class="h-4 w-4 rounded border-border-strong text-primary focus:ring-primary"
                  @change="toggleFilterCategory(cat.id)"
                />
                <span
                  class="h-2.5 w-2.5 shrink-0 rounded-full"
                  :style="{ backgroundColor: cat.color }"
                />
                <span class="truncate">
                  {{ cat.name }}{{ cat.isArchived ? ' (archivé)' : '' }}
                </span>
              </label>
            </div>
          </div>
        </div>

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
            Afficher toutes les sorties
          </button>
        </div>
      </div>

      <!-- Counter & Total Box (right) -->
      <div
        class="card accent-top expense flex flex-col justify-between p-4 lg:col-span-4 xl:col-span-3"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-semibold uppercase tracking-wide text-muted">
            Total des sorties filtrées
          </span>
          <span class="badge out num"> {{ total }} ligne{{ total > 1 ? 's' : '' }} </span>
        </div>
        <div class="mt-2 flex items-baseline justify-end">
          <MoneyText :amount="sumAmount" class="text-2xl font-bold text-expense" />
        </div>
      </div>
    </div>

    <!-- Table -->
    <DataTable
      :loading="loading"
      :empty="items.length === 0"
      empty-message="Aucune sortie ne correspond aux critères sélectionnés."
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
            <th class="px-6 py-3.5">Catégorie</th>
            <th class="px-6 py-3.5 text-right">Montant</th>
            <th v-if="isAdmin" class="px-6 py-3.5 text-right">Actions</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border bg-surface">
          <tr v-for="item in items" :key="item.id" class="transition hover:bg-surface-2/60">
            <td class="whitespace-nowrap px-6 py-4 font-mono text-xs text-muted">
              {{ formatDateDisplay(item.date) }}
            </td>
            <td class="px-6 py-4 text-text">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-medium">{{ item.description }}</span>
                <span
                  v-if="item.isImported"
                  class="rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-semibold text-primary"
                >
                  importé
                </span>
              </div>
            </td>
            <td class="whitespace-nowrap px-6 py-4">
              <div v-if="item.category" class="inline-flex items-center gap-2">
                <span
                  class="h-2.5 w-2.5 rounded-full"
                  :style="{ backgroundColor: item.category.color }"
                />
                <span class="text-text">{{ item.category.name }}</span>
                <span v-if="item.category.isArchived" class="text-xs italic text-warning">
                  (archivé)
                </span>
              </div>
              <span v-else class="text-subtle">—</span>
            </td>
            <td class="whitespace-nowrap px-6 py-4 text-right font-semibold text-expense">
              <MoneyText :amount="item.amount" />
            </td>
            <td v-if="isAdmin" class="whitespace-nowrap px-6 py-4 text-right">
              <div class="inline-flex items-center gap-2">
                <button
                  type="button"
                  class="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-text hover:bg-surface-2"
                  @click="openEdit(item)"
                >
                  Modifier
                </button>
                <button
                  type="button"
                  class="rounded-lg border border-expense/30 px-3 py-1.5 text-xs font-semibold text-expense hover:bg-expense-soft"
                  @click="deletingExtract = item"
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
      :title="editingExtract ? 'Modifier la sortie' : 'Nouvelle sortie'"
      @close="modalOpen = false"
    >
      <form class="space-y-4" @submit.prevent="handleSave">
        <div
          v-if="formError"
          class="rounded-lg border border-expense/30 bg-expense-soft px-4 py-3 text-sm text-expense"
        >
          {{ formError }}
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label for="ext-date" class="block text-sm font-medium text-text"> Date </label>
            <input
              id="ext-date"
              v-model="formDate"
              type="date"
              :max="todayIsoDate()"
              required
              class="mt-1 block w-full rounded-lg border border-border-strong px-3.5 py-2 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <div>
            <label for="ext-amount" class="block text-sm font-medium text-text"> Montant </label>
            <div class="mt-1">
              <MoneyInput id="ext-amount" v-model="formAmount" />
            </div>
          </div>
        </div>

        <div>
          <label for="ext-desc" class="block text-sm font-medium text-text"> Description </label>
          <input
            id="ext-desc"
            v-model="formDescription"
            type="text"
            required
            maxlength="255"
            placeholder="Ex. Loyer novembre"
            class="mt-1 block w-full rounded-lg border border-border-strong px-3.5 py-2 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>

        <div>
          <label for="ext-cat" class="block text-sm font-medium text-text"> Catégorie </label>
          <select
            id="ext-cat"
            v-model="formCategoryId"
            required
            class="mt-1 block w-full rounded-lg border border-border-strong bg-surface px-3.5 py-2 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            <option value="" disabled>Choisir une catégorie...</option>
            <option v-for="cat in selectableCategories" :key="cat.id" :value="cat.id">
              {{ cat.name }}{{ cat.isArchived ? ' (archivé)' : '' }}
            </option>
          </select>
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
            <label for="ext-grp" class="block text-xs font-medium text-muted"> Groupe </label>
            <select
              id="ext-grp"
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
              Aucun groupe actif disponible. Créez-en un dans l'onglet Groupes.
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
            class="rounded-lg bg-expense px-4 py-2 text-sm font-semibold text-white hover:bg-expense/90 disabled:opacity-60"
            :disabled="saving"
          >
            {{ saving ? 'Enregistrement...' : editingExtract ? 'Enregistrer' : 'Ajouter' }}
          </button>
        </div>
      </form>
    </Modal>

    <ConfirmDialog
      :open="deletingExtract !== null"
      title="Supprimer la sortie"
      :message="
        deletingExtract
          ? `Confirmez-vous la suppression de la sortie « ${deletingExtract.description} » ?`
          : ''
      "
      confirm-label="Supprimer"
      danger
      :loading="deleting"
      @confirm="handleDelete"
      @close="deletingExtract = null"
    />
    <PdfPreviewModal
      :open="pdfModalOpen"
      title="Aperçu PDF — Sorties"
      :report-params="pdfQueryParams"
      show-category-toggle
      show-group-toggle
      @close="pdfModalOpen = false"
    />
  </div>
</template>
