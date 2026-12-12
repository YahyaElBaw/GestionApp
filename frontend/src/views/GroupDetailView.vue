<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { createEntryApi, deleteEntryApi, updateEntryApi } from '../api/entries.api';
import { createExtractApi, deleteExtractApi, updateExtractApi } from '../api/extracts.api';
import { fetchGroupDetailApi, type GroupDetailResponse, type GroupScope } from '../api/groups.api';
import { extractApiErrorMessage } from '../api/http';
import { downloadReportPdfApi } from '../api/reports.api';
import ConfirmDialog from '../components/ConfirmDialog.vue';
import DataTable from '../components/DataTable.vue';
import Modal from '../components/Modal.vue';
import MoneyInput from '../components/MoneyInput.vue';
import MoneyText from '../components/MoneyText.vue';
import StatCard from '../components/StatCard.vue';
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
const groupsStore = useGroupsStore();
const categoriesStore = useCategoriesStore();
const toastStore = useToastStore();

const groupId = computed(() => String(route.params.id ?? ''));
const loading = ref(true);
const detail = ref<GroupDetailResponse | null>(null);
const downloadingPdf = ref(false);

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

async function handleDownloadPdf(): Promise<void> {
  if (!detail.value) return;
  downloadingPdf.value = true;
  try {
    const { blob, fileName } = await downloadReportPdfApi({
      type: 'group',
      groupId: detail.value.group.id,
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toastStore.success(`PDF téléchargé (${fileName}).`);
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, 'Impossible de générer le rapport PDF.'));
  } finally {
    downloadingPdf.value = false;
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
      });
      toastStore.success('Entrée mise à jour.');
    } else {
      await createEntryApi({
        date: entryDate.value,
        amount: entryAmount.value,
        description: desc,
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
          class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900"
        >
          <span>←</span>
          <span>Retour aux groupes</span>
        </RouterLink>

        <div v-if="detail" class="space-y-1">
          <div class="flex flex-wrap items-center gap-2.5">
            <span
              class="rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-xs font-bold text-white"
            >
              {{ detail.group.ref }}
            </span>
            <h1 class="text-2xl font-extrabold tracking-tight text-slate-900">
              {{ detail.group.name }}
            </h1>
            <span
              class="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700"
            >
              {{ scopeLabel(detail.group.scope) }}
            </span>
            <span
              v-if="!detail.group.isClosed"
              class="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800"
            >
              Actif
            </span>
            <span
              v-else
              class="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700"
            >
              Clôturé ({{ detail.group.closedAt ? formatDateDisplay(detail.group.closedAt) : '' }})
            </span>
          </div>

          <p v-if="detail.group.description" class="text-sm text-slate-600">
            {{ detail.group.description }}
          </p>
          <p class="text-xs text-slate-400">
            Créé le {{ formatDateDisplay(detail.group.createdDate) }}
          </p>
        </div>
      </div>

      <!-- Action Buttons -->
      <div v-if="detail" class="flex flex-wrap items-center gap-2.5">
        <button
          v-if="canAddEntry"
          type="button"
          class="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
          @click="openAddEntryModal"
        >
          + Ajouter une entrée
        </button>
        <button
          v-if="canAddSortie"
          type="button"
          class="rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-rose-700"
          @click="openAddSortieModal"
        >
          + Ajouter une sortie
        </button>
        <button
          type="button"
          class="rounded-xl border border-amber-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-amber-800 shadow-sm hover:bg-amber-50"
          @click="toggleClosed"
        >
          {{ detail.group.isClosed ? 'Réouvrir' : 'Clôturer' }}
        </button>
        <button
          type="button"
          :disabled="downloadingPdf"
          class="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60"
          @click="handleDownloadPdf"
        >
          {{ downloadingPdf ? 'PDF...' : 'Télécharger PDF' }}
        </button>
      </div>
    </div>

    <div
      v-if="loading"
      class="flex flex-col items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-14 text-sm text-slate-500"
    >
      <div class="h-6 w-6 animate-spin rounded-full border-2 border-slate-300 border-t-slate-900" />
      <span>Chargement du groupe...</span>
    </div>

    <template v-else-if="detail">
      <!-- Closed Notice -->
      <div
        v-if="detail.group.isClosed"
        class="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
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
          <MoneyText :amount="detail.group.entriesAmount" class="text-emerald-700" />
        </StatCard>
        <StatCard
          label="Sorties (Dépensé)"
          :subtext="`${detail.group.extractsCount} opération(s)`"
          variant="negative"
        >
          <MoneyText :amount="detail.group.spentAmount" class="text-rose-700" />
        </StatCard>
        <StatCard label="Reste" subtext="Montant + Entrées - Sorties" variant="highlight">
          <MoneyText :amount="detail.group.remainingAmount" />
        </StatCard>
      </div>

      <!-- Unified Filter Bar -->
      <div
        class="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between"
      >
        <div class="inline-flex rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            class="rounded-lg px-3.5 py-1.5 text-xs font-semibold transition"
            :class="
              typeFilter === 'all'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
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
                ? 'bg-white text-emerald-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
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
                ? 'bg-white text-rose-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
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
            class="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
          />
        </div>
      </div>

      <!-- Filtered Summary Bar -->
      <div
        class="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-100/70 px-5 py-3 text-sm"
      >
        <span class="font-medium text-slate-700">
          {{ filteredOperations.length }} opération(s) affichée(s)
        </span>
        <div class="flex flex-wrap items-center gap-4 font-semibold">
          <span v-if="typeFilter !== 'extract'" class="text-emerald-700">
            Entrées : +<MoneyText :amount="filteredTotals.entriesMillimes" />
          </span>
          <span v-if="typeFilter !== 'entry'" class="text-rose-700">
            Sorties : -<MoneyText :amount="filteredTotals.extractsMillimes" />
          </span>
        </div>
      </div>

      <!-- Unified Table (Entrées & Sorties) -->
      <DataTable
        :empty="filteredOperations.length === 0"
        empty-message="Aucune opération dans ce groupe pour les filtres sélectionnés."
      >
        <table class="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead class="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th class="px-6 py-3.5">Date</th>
              <th class="px-6 py-3.5">Type</th>
              <th class="px-6 py-3.5">Description</th>
              <th class="px-6 py-3.5">Catégorie</th>
              <th class="px-6 py-3.5 text-right">Montant</th>
              <th class="px-6 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 bg-white">
            <tr
              v-for="op in filteredOperations"
              :key="`${op.kind}-${op.id}`"
              class="transition hover:bg-slate-50/80"
            >
              <td class="whitespace-nowrap px-6 py-4 font-mono text-xs text-slate-600">
                {{ formatDateDisplay(op.date) }}
              </td>
              <td class="whitespace-nowrap px-6 py-4">
                <span
                  class="inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold"
                  :class="
                    op.kind === 'entry'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-rose-100 text-rose-800'
                  "
                >
                  {{ op.kind === 'entry' ? 'Entrée' : 'Sortie' }}
                </span>
              </td>
              <td class="px-6 py-4 font-medium text-slate-900">
                {{ op.description }}
              </td>
              <td class="whitespace-nowrap px-6 py-4">
                <div v-if="op.category" class="inline-flex items-center gap-2">
                  <span
                    class="h-2.5 w-2.5 rounded-full"
                    :style="{ backgroundColor: op.category.color }"
                  />
                  <span class="text-slate-700">{{ op.category.name }}</span>
                </div>
                <span v-else class="text-slate-400">—</span>
              </td>
              <td
                class="whitespace-nowrap px-6 py-4 text-right font-semibold"
                :class="op.kind === 'entry' ? 'text-emerald-700' : 'text-rose-700'"
              >
                {{ op.kind === 'entry' ? '+' : '-' }}<MoneyText :amount="op.amount" />
              </td>
              <td class="whitespace-nowrap px-6 py-4 text-right">
                <div class="inline-flex items-center gap-2">
                  <button
                    type="button"
                    class="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    @click="openEditOperation(op)"
                  >
                    Modifier
                  </button>
                  <button
                    type="button"
                    class="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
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
          class="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {{ sortieError }}
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label class="block text-sm font-medium text-slate-700">Date</label>
            <input
              v-model="sortieDate"
              type="date"
              :max="todayIsoDate()"
              required
              class="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-slate-700">Montant</label>
            <div class="mt-1">
              <MoneyInput v-model="sortieAmount" />
            </div>
          </div>
        </div>

        <div>
          <label class="block text-sm font-medium text-slate-700">Description</label>
          <input
            v-model="sortieDesc"
            type="text"
            required
            maxlength="255"
            placeholder="Ex. Achat matériel"
            class="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
          />
        </div>

        <div>
          <label class="block text-sm font-medium text-slate-700">Catégorie</label>
          <select
            v-model="sortieCategoryId"
            required
            class="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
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
            class="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            :disabled="savingSortie"
            @click="sortieModalOpen = false"
          >
            Annuler
          </button>
          <button
            type="submit"
            class="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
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
          class="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {{ entryError }}
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label class="block text-sm font-medium text-slate-700">Date</label>
            <input
              v-model="entryDate"
              type="date"
              :max="todayIsoDate()"
              required
              class="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-slate-700">Montant</label>
            <div class="mt-1">
              <MoneyInput v-model="entryAmount" />
            </div>
          </div>
        </div>

        <div>
          <label class="block text-sm font-medium text-slate-700">Description</label>
          <input
            v-model="entryDesc"
            type="text"
            required
            maxlength="255"
            placeholder="Ex. Apport ou règlement"
            class="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
          />
        </div>

        <div class="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            class="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            :disabled="savingEntry"
            @click="entryModalOpen = false"
          >
            Annuler
          </button>
          <button
            type="submit"
            class="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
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
  </div>
</template>
