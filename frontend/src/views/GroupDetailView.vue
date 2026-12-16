<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { createEntryApi, deleteEntryApi, updateEntryApi } from '../api/entries.api';
import { createExtractApi, deleteExtractApi, updateExtractApi } from '../api/extracts.api';
import { fetchGroupDetailApi, type GroupDetailResponse, type GroupScope } from '../api/groups.api';
import { extractApiErrorMessage } from '../api/http';
import { type ReportQueryParams } from '../api/reports.api';
import ConfirmDialog from '../components/ConfirmDialog.vue';
import DataTable from '../components/DataTable.vue';
import Modal from '../components/Modal.vue';
import MoneyInput from '../components/MoneyInput.vue';
import MoneyText from '../components/MoneyText.vue';
import PdfPreviewModal from '../components/PdfPreviewModal.vue';
import StatCard from '../components/StatCard.vue';
import { useAuthStore } from '../stores/auth';
import { useCategoriesStore } from '../stores/categories';
import { useGroupsStore } from '../stores/groups';
import { useToastStore } from '../stores/toast';
import { formatDateDisplay, todayIsoDate } from '../utils/date';
import { toMillimes, toPositiveMillimes } from '../utils/money';

interface UnifiedGroupOperation {
  id: string;
  kind: 'entry' | 'extract';
  date: string;
  description: string;
  amount: string;
  amountMillimes: number;
  categoryId?: string;
  category?: {
    id: string;
    name: string;
    color: string;
    isArchived: boolean;
  } | null;
}

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const isAdmin = computed(() => authStore.user?.role === 'admin');
const groupsStore = useGroupsStore();
const categoriesStore = useCategoriesStore();
const toastStore = useToastStore();

const groupId = computed(() => String(route.params.id ?? ''));
const loading = ref(true);
const detail = ref<GroupDetailResponse | null>(null);
const pdfModalOpen = ref(false);
const pdfQueryParams = computed<ReportQueryParams | null>(() =>
  detail.value ? { type: 'group', groupId: detail.value.group.id } : null,
);

// Unified table filters (default = 'all')
const typeFilter = ref<'all' | 'entry' | 'extract'>('all');
const searchQuery = ref('');

// Sortie Modal (Add / Edit)
const sortieModalOpen = ref(false);
const editingSortieId = ref<string | null>(null);
const sortieDate = ref(todayIsoDate());
const sortieAmount = ref('');
const sortieDesc = ref('');
const sortieCategoryId = ref('');
const sortieError = ref<string | null>(null);
const savingSortie = ref(false);

// Entry Modal (Add / Edit)
const entryModalOpen = ref(false);
const editingEntryId = ref<string | null>(null);
const entryDate = ref(todayIsoDate());
const entryAmount = ref('');
const entryDesc = ref('');
const entryCategoryId = ref('');
const entryError = ref<string | null>(null);
const savingEntry = ref(false);

// Delete Confirm
const deletingOp = ref<UnifiedGroupOperation | null>(null);
const deleting = ref(false);

function scopeLabel(scope: GroupScope): string {
  switch (scope) {
    case 'entry':
      return 'Entrées uniquement';
    case 'both':
      return 'Entrées & Sorties';
    default:
      return 'Sorties uniquement';
  }
}

const canAddEntry = computed(() => {
  const g = detail.value?.group;
  return Boolean(g && !g.isClosed && (g.scope === 'entry' || g.scope === 'both'));
});

const canAddSortie = computed(() => {
  const g = detail.value?.group;
  return Boolean(g && !g.isClosed && (g.scope === 'extract' || g.scope === 'both'));
});

const selectableCategories = computed(() =>
  categoriesStore.items.filter((c) => !c.isArchived || c.id === sortieCategoryId.value),
);

const allOperations = computed<UnifiedGroupOperation[]>(() => {
  if (!detail.value) return [];

  const entries: UnifiedGroupOperation[] = detail.value.entries.map((en) => ({
    id: en.id,
    kind: 'entry',
    date: en.date,
    description: en.description,
    amount: en.amount,
    amountMillimes: toMillimes(en.amount),
    categoryId: en.categoryId ?? undefined,
    category: en.category ?? null,
  }));

  const extracts: UnifiedGroupOperation[] = detail.value.extracts.map((ex) => ({
    id: ex.id,
    kind: 'extract',
    date: ex.date,
    description: ex.description,
    amount: ex.amount,
    amountMillimes: toMillimes(ex.amount),
    categoryId: ex.categoryId,
    category: ex.category,
  }));

  return [...entries, ...extracts].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return a.kind === b.kind ? 0 : a.kind === 'entry' ? -1 : 1;
  });
});

const page = ref(1);
const limit = 20;

const filteredOperations = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return allOperations.value.filter((op) => {
    if (typeFilter.value !== 'all' && op.kind !== typeFilter.value) {
      return false;
    }
    if (q.length > 0) {
      const matchesDesc = op.description.toLowerCase().includes(q);
      const matchesCat = op.category?.name.toLowerCase().includes(q) ?? false;
      const matchesAmt = op.amount.includes(q.replace(',', '.'));
      if (!matchesDesc && !matchesCat && !matchesAmt) {
        return false;
      }
    }
    return true;
  });
});

const filteredTotals = computed(() => {
  let entriesMillimes = 0;
  let extractsMillimes = 0;
  for (const op of filteredOperations.value) {
    if (op.kind === 'entry') {
      entriesMillimes += op.amountMillimes;
    } else {
      extractsMillimes += op.amountMillimes;
    }
  }
  return {
    entriesMillimes,
    extractsMillimes,
    netMillimes: entriesMillimes - extractsMillimes,
  };
});

const paginatedOperations = computed(() => {
  const start = (page.value - 1) * limit;
  return filteredOperations.value.slice(start, start + limit);
});

async function loadDetail(): Promise<void> {
  loading.value = true;
  try {
    detail.value = await fetchGroupDetailApi(groupId.value);
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, 'Impossible de charger les détails du groupe.'));
    await router.push({ name: 'groups' });
  } finally {
    loading.value = false;
  }
}

async function toggleClosed(): Promise<void> {
  if (!detail.value) return;
  try {
    const nextClosed = !detail.value.group.isClosed;
    await groupsStore.setClosed(detail.value.group.id, nextClosed);
    toastStore.success(nextClosed ? 'Groupe clôturé.' : 'Groupe réouvert.');
    await loadDetail();
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, 'Impossible de modifier le statut du groupe.'));
  }
}

function openAddSortieModal(): void {
  editingSortieId.value = null;
  sortieDate.value = todayIsoDate();
  sortieAmount.value = '';
  sortieDesc.value = '';
  sortieCategoryId.value = categoriesStore.activeItems[0]?.id ?? '';
  sortieError.value = null;
  sortieModalOpen.value = true;
}

function openAddEntryModal(): void {
  editingEntryId.value = null;
  entryDate.value = todayIsoDate();
  entryAmount.value = '';
  entryDesc.value = '';
  entryCategoryId.value = '';
  entryError.value = null;
  entryModalOpen.value = true;
}

function openEditOperation(op: UnifiedGroupOperation): void {
  if (op.kind === 'extract') {
    editingSortieId.value = op.id;
    sortieDate.value = op.date;
    sortieAmount.value = op.amount;
    sortieDesc.value = op.description;
    sortieCategoryId.value = op.categoryId ?? '';
    sortieError.value = null;
    sortieModalOpen.value = true;
  } else {
    editingEntryId.value = op.id;
    entryDate.value = op.date;
    entryAmount.value = op.amount;
    entryDesc.value = op.description;
    entryCategoryId.value = op.categoryId ?? '';
    entryError.value = null;
    entryModalOpen.value = true;
  }
}

async function handleSaveSortie(): Promise<void> {
  if (!detail.value) return;
  sortieError.value = null;
  const desc = sortieDesc.value.trim();
  if (!sortieDate.value || !desc || !sortieCategoryId.value) {
    sortieError.value = 'Veuillez renseigner la date, la description et la catégorie.';
    return;
  }

  try {
    toPositiveMillimes(sortieAmount.value);
  } catch {
    sortieError.value = 'Montant invalide (strictement positif, max 3 décimales).';
    return;
  }

  savingSortie.value = true;
  try {
    if (editingSortieId.value) {
      await updateExtractApi(editingSortieId.value, {
        date: sortieDate.value,
        amount: sortieAmount.value,
        description: desc,
        categoryId: sortieCategoryId.value,
      });
      toastStore.success('Sortie mise à jour.');
    } else {
      await createExtractApi({
        date: sortieDate.value,
        amount: sortieAmount.value,
        description: desc,
        categoryId: sortieCategoryId.value,
        groupId: detail.value.group.id,
      });
      toastStore.success('Sortie ajoutée au groupe.');
    }
    sortieModalOpen.value = false;
    await Promise.all([loadDetail(), groupsStore.load(true)]);
  } catch (err: unknown) {
    sortieError.value = extractApiErrorMessage(err, "Impossible d'enregistrer la sortie.");
  } finally {
    savingSortie.value = false;
  }
}

async function handleSaveEntry(): Promise<void> {
  if (!detail.value) return;
  entryError.value = null;
  const desc = entryDesc.value.trim();
  if (!entryDate.value || !desc) {
    entryError.value = 'Veuillez renseigner la date et la description.';
    return;
  }

  try {
    toPositiveMillimes(entryAmount.value);
  } catch {
    entryError.value = 'Montant invalide (strictement positif, max 3 décimales).';
    return;
  }

  savingEntry.value = true;
  try {
    if (editingEntryId.value) {
      await updateEntryApi(editingEntryId.value, {
        date: entryDate.value,
        amount: entryAmount.value,
        description: desc,
        categoryId: entryCategoryId.value || null,
      });
      toastStore.success('Entrée mise à jour.');
    } else {
      await createEntryApi({
        date: entryDate.value,
        amount: entryAmount.value,
        description: desc,
        ...(entryCategoryId.value ? { categoryId: entryCategoryId.value } : {}),
        groupId: detail.value.group.id,
      });
      toastStore.success('Entrée ajoutée au groupe.');
    }
    entryModalOpen.value = false;
    await Promise.all([loadDetail(), groupsStore.load(true)]);
  } catch (err: unknown) {
    entryError.value = extractApiErrorMessage(err, "Impossible d'enregistrer l'entrée.");
  } finally {
    savingEntry.value = false;
  }
}

async function handleDeleteOperation(): Promise<void> {
  if (!deletingOp.value) return;
  deleting.value = true;
  try {
    if (deletingOp.value.kind === 'extract') {
      await deleteExtractApi(deletingOp.value.id);
      toastStore.success('Sortie supprimée.');
    } else {
      await deleteEntryApi(deletingOp.value.id);
      toastStore.success('Entrée supprimée.');
    }
    deletingOp.value = null;
    await Promise.all([loadDetail(), groupsStore.load(true)]);
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, "Impossible de supprimer l'opération."));
  } finally {
    deleting.value = false;
  }
}

onMounted(async () => {
  await Promise.all([categoriesStore.load(true), loadDetail()]);
});
</script>

<template>
  <div class="space-y-6">
    <!-- Top Navigation & Group Header -->
    <div class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div class="space-y-2">
        <RouterLink
          to="/groups"
          class="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-text"
        >
          <span>←</span>
          <span>Retour aux groupes</span>
        </RouterLink>

        <div v-if="detail" class="space-y-1">
          <div class="flex flex-wrap items-center gap-2.5">
            <span class="rounded-lg bg-primary px-2.5 py-1 font-mono text-xs font-bold text-white">
              {{ detail.group.ref }}
            </span>
            <h1 class="text-2xl font-extrabold tracking-tight text-text">
              {{ detail.group.name }}
            </h1>
            <span
              class="rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-semibold text-primary"
            >
              {{ scopeLabel(detail.group.scope) }}
            </span>
            <span
              v-if="!detail.group.isClosed"
              class="rounded-full bg-income-soft px-2.5 py-0.5 text-xs font-semibold text-income"
            >
              Actif
            </span>
            <span
              v-else
              class="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-text"
            >
              Clôturé ({{ detail.group.closedAt ? formatDateDisplay(detail.group.closedAt) : '' }})
            </span>
          </div>

          <p v-if="detail.group.description" class="text-sm text-muted">
            {{ detail.group.description }}
          </p>
          <p class="text-xs text-subtle">
            Créé le {{ formatDateDisplay(detail.group.createdDate) }}
          </p>
        </div>
      </div>

      <!-- Action Buttons -->
      <div v-if="detail" class="flex flex-wrap items-center gap-2.5">
        <button
          v-if="canAddEntry"
          type="button"
          class="rounded-xl bg-income px-4 py-2.5 text-sm font-semibold text-white shadow-card hover:bg-income/90"
          @click="openAddEntryModal"
        >
          + Ajouter une entrée
        </button>
        <button
          v-if="canAddSortie"
          type="button"
          class="rounded-xl bg-expense px-4 py-2.5 text-sm font-semibold text-white shadow-card hover:bg-expense/90"
          @click="openAddSortieModal"
        >
          + Ajouter une sortie
        </button>
        <button
          v-if="isAdmin"
          type="button"
          class="rounded-xl border border-warning/30 bg-surface px-3.5 py-2.5 text-sm font-semibold text-warning shadow-card hover:bg-warning-soft"
          @click="toggleClosed"
        >
          {{ detail.group.isClosed ? 'Réouvrir' : 'Clôturer' }}
        </button>
        <button type="button" class="btn btn-secondary" @click="pdfModalOpen = true">
          Exporter
        </button>
      </div>
    </div>

    <div
      v-if="loading"
      class="flex flex-col items-center justify-center gap-2 rounded-2xl border border-border bg-surface p-14 text-sm text-muted"
    >
      <div
        class="h-6 w-6 animate-spin rounded-full border-2 border-border-strong border-t-slate-900"
      />
      <span>Chargement du groupe...</span>
    </div>

    <template v-else-if="detail">
      <!-- Closed Notice -->
      <div
        v-if="detail.group.isClosed"
        class="rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-amber-900"
      >
        Ce groupe est clôturé : réouvrez-le pour y ajouter de nouvelles entrées ou sorties.
      </div>

      <!-- KPI Cards -->
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Montant initial">
          <MoneyText :amount="detail.group.amount" />
        </StatCard>
        <StatCard
          label="Entrées du groupe"
          :subtext="`${detail.group.entriesCount} opération(s)`"
          variant="positive"
        >
          <MoneyText :amount="detail.group.entriesAmount" class="text-income" />
        </StatCard>
        <StatCard
          label="Sorties (Dépensé)"
          :subtext="`${detail.group.extractsCount} opération(s)`"
          variant="negative"
        >
          <MoneyText :amount="detail.group.spentAmount" class="text-expense" />
        </StatCard>
        <StatCard label="Reste" subtext="Montant + Entrées - Sorties" variant="highlight">
          <MoneyText :amount="detail.group.remainingAmount" />
        </StatCard>
      </div>

      <!-- Unified Filter Bar -->
      <div
        class="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 shadow-card sm:flex-row sm:items-center sm:justify-between"
      >
        <div class="inline-flex rounded-xl bg-surface-2 p-1">
          <button
            type="button"
            class="rounded-lg px-3.5 py-1.5 text-xs font-semibold transition"
            :class="
              typeFilter === 'all'
                ? 'bg-surface text-text shadow-card'
                : 'text-muted hover:text-text'
            "
            @click="typeFilter = 'all'"
          >
            Tout ({{ allOperations.length }})
          </button>
          <button
            type="button"
            class="rounded-lg px-3.5 py-1.5 text-xs font-semibold transition"
            :class="
              typeFilter === 'entry'
                ? 'bg-surface text-income shadow-card'
                : 'text-muted hover:text-text'
            "
            @click="typeFilter = 'entry'"
          >
            Entrées ({{ detail.entries.length }})
          </button>
          <button
            type="button"
            class="rounded-lg px-3.5 py-1.5 text-xs font-semibold transition"
            :class="
              typeFilter === 'extract'
                ? 'bg-surface text-expense shadow-card'
                : 'text-muted hover:text-text'
            "
            @click="typeFilter = 'extract'"
          >
            Sorties ({{ detail.extracts.length }})
          </button>
        </div>

        <div class="flex flex-1 items-center gap-3 sm:max-w-sm">
          <input
            v-model="searchQuery"
            type="search"
            placeholder="Rechercher par description, catégorie ou montant..."
            class="block w-full rounded-xl border border-border-strong bg-surface px-3.5 py-2 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>
      </div>

      <!-- Filtered Summary Bar -->
      <div
        class="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-surface-2/70 px-5 py-3 text-sm"
      >
        <span class="font-medium text-text">
          {{ filteredOperations.length }} opération(s) affichée(s)
        </span>
        <div class="flex flex-wrap items-center gap-4 font-semibold">
          <span v-if="typeFilter !== 'extract'" class="text-income">
            Entrées : +<MoneyText :amount="filteredTotals.entriesMillimes" />
          </span>
          <span v-if="typeFilter !== 'entry'" class="text-expense">
            Sorties : -<MoneyText :amount="filteredTotals.extractsMillimes" />
          </span>
        </div>
      </div>

      <!-- Unified Table (Entrées & Sorties) -->
      <DataTable
        :empty="filteredOperations.length === 0"
        :total="filteredOperations.length"
        :page="page"
        :limit="limit"
        paginated
        empty-message="Aucune opération dans ce groupe pour les filtres sélectionnés."
        @page-change="page = $event"
      >
        <table class="min-w-full divide-y divide-border text-left text-sm">
          <thead class="bg-surface-2 text-xs font-semibold uppercase tracking-wide text-muted">
            <tr>
              <th class="px-6 py-3.5">Date</th>
              <th class="px-6 py-3.5">Type</th>
              <th class="px-6 py-3.5">Description</th>
              <th class="px-6 py-3.5">Catégorie</th>
              <th class="px-6 py-3.5 text-right">Montant</th>
              <th v-if="isAdmin" class="px-6 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-border bg-surface">
            <tr
              v-for="op in paginatedOperations"
              :key="`${op.kind}-${op.id}`"
              class="transition hover:bg-surface-2/60"
            >
              <td class="whitespace-nowrap px-6 py-4 font-mono text-xs text-muted">
                {{ formatDateDisplay(op.date) }}
              </td>
              <td class="whitespace-nowrap px-6 py-4">
                <span
                  class="inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold"
                  :class="
                    op.kind === 'entry'
                      ? 'bg-income-soft text-income'
                      : 'bg-expense-soft text-expense'
                  "
                >
                  {{ op.kind === 'entry' ? 'Entrée' : 'Sortie' }}
                </span>
              </td>
              <td class="px-6 py-4 font-medium text-text">
                {{ op.description }}
              </td>
              <td class="whitespace-nowrap px-6 py-4">
                <div v-if="op.category" class="inline-flex items-center gap-2">
                  <span
                    class="h-2.5 w-2.5 rounded-full"
                    :style="{ backgroundColor: op.category.color }"
                  />
                  <span class="text-text">{{ op.category.name }}</span>
                </div>
                <span v-else class="text-subtle">—</span>
              </td>
              <td
                class="whitespace-nowrap px-6 py-4 text-right font-semibold"
                :class="op.kind === 'entry' ? 'text-income' : 'text-expense'"
              >
                {{ op.kind === 'entry' ? '+' : '-' }}<MoneyText :amount="op.amount" />
              </td>
              <td v-if="isAdmin" class="whitespace-nowrap px-6 py-4 text-right">
                <div class="inline-flex items-center gap-2">
                  <button
                    type="button"
                    class="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-text hover:bg-surface-2"
                    @click="openEditOperation(op)"
                  >
                    Modifier
                  </button>
                  <button
                    type="button"
                    class="rounded-lg border border-expense/30 px-3 py-1.5 text-xs font-semibold text-expense hover:bg-expense-soft"
                    @click="deletingOp = op"
                  >
                    Supprimer
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </DataTable>
    </template>

    <!-- Add / Edit Sortie Modal -->
    <Modal
      :open="sortieModalOpen"
      :title="editingSortieId ? 'Modifier la sortie' : 'Ajouter une sortie au groupe'"
      @close="sortieModalOpen = false"
    >
      <form class="space-y-4" @submit.prevent="handleSaveSortie">
        <div
          v-if="sortieError"
          class="rounded-lg border border-expense/30 bg-expense-soft px-4 py-3 text-sm text-expense"
        >
          {{ sortieError }}
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label class="block text-sm font-medium text-text">Date</label>
            <input
              v-model="sortieDate"
              type="date"
              :max="todayIsoDate()"
              required
              class="mt-1 block w-full rounded-xl border border-border-strong px-3.5 py-2 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-text">Montant</label>
            <div class="mt-1">
              <MoneyInput v-model="sortieAmount" />
            </div>
          </div>
        </div>

        <div>
          <label class="block text-sm font-medium text-text">
            Catégorie <span class="text-xs font-normal text-muted">(optionnel)</span>
          </label>
          <select
            v-model="entryCategoryId"
            class="mt-1 block w-full rounded-xl border border-border-strong bg-surface px-3.5 py-2 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            <option value="">— Aucune catégorie —</option>
            <option v-for="cat in selectableCategories" :key="cat.id" :value="cat.id">
              {{ cat.name }}
            </option>
          </select>
        </div>

        <div>
          <label class="block text-sm font-medium text-text">Description</label>
          <input
            v-model="sortieDesc"
            type="text"
            required
            maxlength="255"
            placeholder="Ex. Achat matériel"
            class="mt-1 block w-full rounded-xl border border-border-strong px-3.5 py-2 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>

        <div>
          <label class="block text-sm font-medium text-text">Catégorie</label>
          <select
            v-model="sortieCategoryId"
            required
            class="mt-1 block w-full rounded-xl border border-border-strong bg-surface px-3.5 py-2 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            <option value="" disabled>Choisir une catégorie...</option>
            <option v-for="cat in selectableCategories" :key="cat.id" :value="cat.id">
              {{ cat.name }}{{ cat.isArchived ? ' (archivé)' : '' }}
            </option>
          </select>
        </div>

        <div class="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            class="rounded-xl border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-text hover:bg-surface-2"
            :disabled="savingSortie"
            @click="sortieModalOpen = false"
          >
            Annuler
          </button>
          <button
            type="submit"
            class="rounded-xl bg-expense px-4 py-2 text-sm font-semibold text-white hover:bg-expense/90 disabled:opacity-60"
            :disabled="savingSortie"
          >
            {{
              savingSortie
                ? 'Enregistrement...'
                : editingSortieId
                  ? 'Enregistrer'
                  : 'Ajouter la sortie'
            }}
          </button>
        </div>
      </form>
    </Modal>

    <!-- Add / Edit Entry Modal -->
    <Modal
      :open="entryModalOpen"
      :title="editingEntryId ? 'Modifier l’entrée' : 'Ajouter une entrée au groupe'"
      @close="entryModalOpen = false"
    >
      <form class="space-y-4" @submit.prevent="handleSaveEntry">
        <div
          v-if="entryError"
          class="rounded-lg border border-expense/30 bg-expense-soft px-4 py-3 text-sm text-expense"
        >
          {{ entryError }}
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label class="block text-sm font-medium text-text">Date</label>
            <input
              v-model="entryDate"
              type="date"
              :max="todayIsoDate()"
              required
              class="mt-1 block w-full rounded-xl border border-border-strong px-3.5 py-2 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-text">Montant</label>
            <div class="mt-1">
              <MoneyInput v-model="entryAmount" />
            </div>
          </div>
        </div>

        <div>
          <label class="block text-sm font-medium text-text">
            Catégorie <span class="text-xs font-normal text-muted">(optionnel)</span>
          </label>
          <select
            v-model="entryCategoryId"
            class="mt-1 block w-full rounded-xl border border-border-strong bg-surface px-3.5 py-2 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            <option value="">— Aucune catégorie —</option>
            <option v-for="cat in selectableCategories" :key="cat.id" :value="cat.id">
              {{ cat.name }}
            </option>
          </select>
        </div>

        <div>
          <label class="block text-sm font-medium text-text">Description</label>
          <input
            v-model="entryDesc"
            type="text"
            required
            maxlength="255"
            placeholder="Ex. Apport ou règlement"
            class="mt-1 block w-full rounded-xl border border-border-strong px-3.5 py-2 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>

        <div class="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            class="rounded-xl border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-text hover:bg-surface-2"
            :disabled="savingEntry"
            @click="entryModalOpen = false"
          >
            Annuler
          </button>
          <button
            type="submit"
            class="rounded-xl bg-income px-4 py-2 text-sm font-semibold text-white hover:bg-income/90 disabled:opacity-60"
            :disabled="savingEntry"
          >
            {{
              savingEntry
                ? 'Enregistrement...'
                : editingEntryId
                  ? 'Enregistrer'
                  : 'Ajouter l’entrée'
            }}
          </button>
        </div>
      </form>
    </Modal>

    <ConfirmDialog
      :open="deletingOp !== null"
      :title="deletingOp?.kind === 'entry' ? 'Supprimer l’entrée' : 'Supprimer la sortie'"
      :message="
        deletingOp ? `Confirmez-vous la suppression de « ${deletingOp.description} » ?` : ''
      "
      confirm-label="Supprimer"
      danger
      :loading="deleting"
      @confirm="handleDeleteOperation"
      @close="deletingOp = null"
    />
    <PdfPreviewModal
      :open="pdfModalOpen"
      :title="detail ? `Aperçu PDF — ${detail.group.name}` : 'Aperçu PDF'"
      :report-params="pdfQueryParams"
      show-category-toggle
      @close="pdfModalOpen = false"
    />
  </div>
</template>
