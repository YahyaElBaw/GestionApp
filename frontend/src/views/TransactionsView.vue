<script setup lang="ts">
import {
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileText,
  FolderKanban,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-vue-next';
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import {
  createEntryApi,
  deleteEntryApi,
  fetchEntriesApi,
  updateEntryApi,
  type EntryItem,
} from '../api/entries.api';
import {
  createExtractApi,
  deleteExtractApi,
  fetchExtractsApi,
  updateExtractApi,
  type ExtractItem,
} from '../api/extracts.api';
import {
  createGroupApi,
  fetchGroupDetailApi,
  fetchGroupsApi,
  updateGroupApi,
  type GroupDetailResponse,
  type GroupItem,
  type GroupScope,
} from '../api/groups.api';
import { extractApiErrorMessage } from '../api/http';
import { type ReportQueryParams } from '../api/reports.api';
import ConfirmDialog from '../components/ConfirmDialog.vue';
import DataTable from '../components/DataTable.vue';
import DateRangePicker from '../components/DateRangePicker.vue';
import Modal from '../components/Modal.vue';
import MoneyInput from '../components/MoneyInput.vue';
import PdfPreviewModal from '../components/PdfPreviewModal.vue';
import { useAuthStore } from '../stores/auth';
import { useCategoriesStore } from '../stores/categories';
import { useSettingsStore } from '../stores/settings';
import { useToastStore } from '../stores/toast';
import { formatDateDisplay, todayIsoDate } from '../utils/date';
import { formatTND, toMillimes, toPositiveMillimes } from '../utils/money';

type TypeFilter = 'all' | 'entry' | 'extract';

interface TransactionRow {
  kind: 'entry' | 'extract' | 'group';
  key: string;
  id: string;
  date: string;
  description: string;
  amountMillimes: number;
  entry?: EntryItem;
  extract?: ExtractItem;
  group?: GroupItem;
}

const route = useRoute();
const authStore = useAuthStore();
const categoriesStore = useCategoriesStore();
const settingsStore = useSettingsStore();
const toastStore = useToastStore();

const isAdmin = computed(() => authStore.user?.role === 'admin');
const currency = computed(() => settingsStore.currency || 'TND');
const activeCategories = computed(() => categoriesStore.items.filter((c) => !c.isArchived));

// Filters (instant)
const typeFilter = ref<TypeFilter>(
  route.query.type === 'entry'
    ? 'entry'
    : route.query.type === 'extract'
      ? 'extract'
      : 'all',
);
const onlyGroups = ref(false);
const filterFrom = ref('');
const filterTo = ref('');
const filterSearch = ref('');
const filterCategoryIds = ref<string[]>([]);
const categoryDropdownOpen = ref(false);
const page = ref(1);
const limit = 20;

// Data
const loading = ref(true);
const entries = ref<EntryItem[]>([]);
const extracts = ref<ExtractItem[]>([]);
const groups = ref<GroupItem[]>([]);

// Expanded groups state & cache
const expandedGroupIds = ref<Set<string>>(new Set());
const groupDetailsMap = reactive<Record<string, GroupDetailResponse>>({});
const loadingGroupIds = ref<Set<string>>(new Set());

// PDF Preview
const pdfModalOpen = ref(false);
const pdfQueryParams = computed<ReportQueryParams>(() => {
  if (typeFilter.value === 'entry' && !onlyGroups.value) {
    return {
      type: 'entries',
      from: filterFrom.value || undefined,
      to: filterTo.value || undefined,
      q: filterSearch.value.trim() || undefined,
    };
  }
  if (typeFilter.value === 'extract' && !onlyGroups.value) {
    return {
      type: 'extracts',
      from: filterFrom.value || undefined,
      to: filterTo.value || undefined,
      q: filterSearch.value.trim() || undefined,
      categoryIds: filterCategoryIds.value.length > 0 ? filterCategoryIds.value : undefined,
    };
  }
  return {
    type: 'period',
    from: filterFrom.value || undefined,
    to: filterTo.value || undefined,
  };
});

// Entry / Extract Modal
const opModalOpen = ref(false);
const opKind = ref<'entry' | 'extract'>('entry');
const editingOpId = ref<string | null>(null);
const opFormDate = ref(todayIsoDate());
const opFormAmount = ref('');
const opFormDescription = ref('');
const opFormCategoryId = ref('');
const opFormGroupId = ref<string | null>(null);
const opFormError = ref('');
const opSaving = ref(false);

// Group Modal
const groupModalOpen = ref(false);
const editingGroup = ref<GroupItem | null>(null);
const groupFormName = ref('');
const groupFormDescription = ref('');
const groupFormScope = ref<GroupScope>('both');
const groupFormCreatedDate = ref(todayIsoDate());
const groupFormAmount = ref('0.000');
const groupFormError = ref('');
const groupSaving = ref(false);

// Delete confirmation
const confirmDeleteOpen = ref(false);
const deletingTarget = ref<{ kind: 'entry' | 'extract'; id: string; label: string; groupId?: string | null } | null>(null);
const deleting = ref(false);

function safeMillimes(value: string | undefined | null): number {
  if (!value) return 0;
  try {
    return toMillimes(value);
  } catch {
    return 0;
  }
}

async function fetchAllEntries(commonParams: {
  from?: string;
  to?: string;
  q?: string;
  categoryIds?: string[];
}): Promise<EntryItem[]> {
  const first = await fetchEntriesApi({ ...commonParams, page: 1, limit: 200 });
  const all = [...first.items];
  const totalPages = Math.ceil(first.total / 200);
  if (totalPages > 1) {
    const rest = await Promise.all(
      Array.from({ length: totalPages - 1 }, (_, idx) =>
        fetchEntriesApi({ ...commonParams, page: idx + 2, limit: 200 }),
      ),
    );
    for (const r of rest) all.push(...r.items);
  }
  return all;
}

async function fetchAllExtracts(commonParams: {
  from?: string;
  to?: string;
  q?: string;
  categoryIds?: string[];
}): Promise<ExtractItem[]> {
  const first = await fetchExtractsApi({ ...commonParams, page: 1, limit: 200 });
  const all = [...first.items];
  const totalPages = Math.ceil(first.total / 200);
  if (totalPages > 1) {
    const rest = await Promise.all(
      Array.from({ length: totalPages - 1 }, (_, idx) =>
        fetchExtractsApi({ ...commonParams, page: idx + 2, limit: 200 }),
      ),
    );
    for (const r of rest) all.push(...r.items);
  }
  return all;
}

async function loadAll(): Promise<void> {
  loading.value = true;
  try {
    const commonParams = {
      from: filterFrom.value || undefined,
      to: filterTo.value || undefined,
      q: filterSearch.value.trim() || undefined,
    };

    const [entriesItems, extractsItems, groupsRes] = await Promise.all([
      fetchAllEntries({
        ...commonParams,
        categoryIds: filterCategoryIds.value.length > 0 ? filterCategoryIds.value : undefined,
      }),
      fetchAllExtracts({
        ...commonParams,
        categoryIds: filterCategoryIds.value.length > 0 ? filterCategoryIds.value : undefined,
      }),
      fetchGroupsApi(false),
    ]);

    entries.value = entriesItems;
    extracts.value = extractsItems;
    groups.value = groupsRes.items;
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, 'Impossible de charger les transactions.'));
  } finally {
    loading.value = false;
  }
}

let searchTimer: ReturnType<typeof setTimeout> | null = null;
watch([filterFrom, filterTo, filterCategoryIds], () => {
  page.value = 1;
  void loadAll();
}, { deep: true });

watch(filterSearch, () => {
  page.value = 1;
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    void loadAll();
  }, 220);
});

function selectTypeFilter(next: TypeFilter): void {
  onlyGroups.value = false;
  typeFilter.value = next;
  page.value = 1;
}

function toggleOnlyGroups(): void {
  onlyGroups.value = !onlyGroups.value;
  page.value = 1;
}

function resetFilters(): void {
  typeFilter.value = 'all';
  onlyGroups.value = false;
  filterFrom.value = '';
  filterTo.value = '';
  filterSearch.value = '';
  filterCategoryIds.value = [];
  categoryDropdownOpen.value = false;
  page.value = 1;
}

const hasActiveFilters = computed(
  () =>
    onlyGroups.value ||
    typeFilter.value !== 'all' ||
    Boolean(filterFrom.value) ||
    Boolean(filterTo.value) ||
    Boolean(filterSearch.value.trim()) ||
    filterCategoryIds.value.length > 0,
);

function toggleCategory(catId: string): void {
  const idx = filterCategoryIds.value.indexOf(catId);
  if (idx >= 0) {
    filterCategoryIds.value.splice(idx, 1);
  } else {
    filterCategoryIds.value.push(catId);
  }
}

// Filtered standalone rows + groups sorted by date desc
const visibleRows = computed<TransactionRow[]>(() => {
  const rows: TransactionRow[] = [];
  const q = filterSearch.value.trim().toLowerCase();

  if (!onlyGroups.value && (typeFilter.value === 'all' || typeFilter.value === 'entry')) {
    for (const e of entries.value) {
      if (e.groupId) continue; // Remove entries linked to groups from top-level list
      rows.push({
        kind: 'entry',
        key: `entry-${e.id}`,
        id: e.id,
        date: e.date,
        description: e.description,
        amountMillimes: safeMillimes(e.amount),
        entry: e,
      });
    }
  }

  if (!onlyGroups.value && (typeFilter.value === 'all' || typeFilter.value === 'extract')) {
    for (const x of extracts.value) {
      if (x.groupId) continue; // Remove sorties linked to groups from top-level list
      rows.push({
        kind: 'extract',
        key: `extract-${x.id}`,
        id: x.id,
        date: x.date,
        description: x.description,
        amountMillimes: -Math.abs(safeMillimes(x.amount)), // Sorties negative for simple sum
        extract: x,
      });
    }
  }

  if (onlyGroups.value || (typeFilter.value === 'all' && filterCategoryIds.value.length === 0)) {
    for (const g of groups.value) {
      const gDate = g.createdDate || '';
      if (filterFrom.value && gDate < filterFrom.value) continue;
      if (filterTo.value && gDate > filterTo.value) continue;
      if (q) {
        const hay = `${g.name} ${g.ref} ${g.description}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }

      let groupAmountMillimes: number;
      if (g.scope === 'extract') {
        groupAmountMillimes = -Math.abs(safeMillimes(g.spentAmount));
      } else if (g.scope === 'entry') {
        groupAmountMillimes = Math.abs(safeMillimes(g.entriesAmount));
      } else {
        groupAmountMillimes = safeMillimes(g.remainingAmount);
      }

      rows.push({
        kind: 'group',
        key: `group-${g.id}`,
        id: g.id,
        date: gDate,
        description: g.name,
        amountMillimes: groupAmountMillimes,
        group: g,
      });
    }
  }

  rows.sort((a, b) => {
    const cmp = b.date.localeCompare(a.date);
    if (cmp !== 0) return cmp;
    return a.key.localeCompare(b.key);
  });

  return rows;
});

const paginatedRows = computed<TransactionRow[]>(() => {
  const start = (page.value - 1) * limit;
  return visibleRows.value.slice(start, start + limit);
});

const totalSumMillimes = computed(() =>
  visibleRows.value.reduce((acc, row) => acc + row.amountMillimes, 0),
);

async function toggleExpandGroup(groupId: string): Promise<void> {
  if (expandedGroupIds.value.has(groupId)) {
    expandedGroupIds.value.delete(groupId);
    expandedGroupIds.value = new Set(expandedGroupIds.value);
    return;
  }

  expandedGroupIds.value.add(groupId);
  expandedGroupIds.value = new Set(expandedGroupIds.value);

  if (!groupDetailsMap[groupId]) {
    await refreshGroupDetail(groupId);
  }
}

async function refreshGroupDetail(groupId: string): Promise<void> {
  loadingGroupIds.value.add(groupId);
  loadingGroupIds.value = new Set(loadingGroupIds.value);
  try {
    groupDetailsMap[groupId] = await fetchGroupDetailApi(groupId);
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, 'Impossible de charger le détail du groupe.'));
  } finally {
    loadingGroupIds.value.delete(groupId);
    loadingGroupIds.value = new Set(loadingGroupIds.value);
  }
}

interface GroupSubRow {
  kind: 'entry' | 'extract';
  id: string;
  date: string;
  description: string;
  amount: string;
  amountMillimes: number;
  category?: { id: string; name: string; color: string } | null;
  categoryId?: string | null;
}

function getGroupSubRows(groupId: string): GroupSubRow[] {
  const detail = groupDetailsMap[groupId];
  if (!detail) return [];
  const list: GroupSubRow[] = [
    ...detail.entries.map((e) => ({
      kind: 'entry' as const,
      id: e.id,
      date: e.date,
      description: e.description,
      amount: e.amount,
      amountMillimes: safeMillimes(e.amount),
      category: e.category ?? null,
      categoryId: e.categoryId ?? null,
    })),
    ...detail.extracts.map((x) => ({
      kind: 'extract' as const,
      id: x.id,
      date: x.date,
      description: x.description,
      amount: x.amount,
      amountMillimes: -Math.abs(safeMillimes(x.amount)),
      category: x.category,
      categoryId: x.categoryId,
    })),
  ];
  list.sort((a, b) => b.date.localeCompare(a.date));
  return list;
}

// Create / Edit Entry or Extract
function openCreateOp(kind: 'entry' | 'extract', groupId: string | null = null): void {
  opKind.value = kind;
  editingOpId.value = null;
  opFormDate.value = todayIsoDate();
  opFormAmount.value = '';
  opFormDescription.value = '';
  opFormCategoryId.value = kind === 'extract' ? (activeCategories.value[0]?.id ?? '') : '';
  opFormGroupId.value = groupId;
  opFormError.value = '';
  opModalOpen.value = true;
}

function openEditOp(
  kind: 'entry' | 'extract',
  item: { id: string; date: string; amount: string; description: string; categoryId?: string | null },
  groupId: string | null = null,
): void {
  opKind.value = kind;
  editingOpId.value = item.id;
  opFormDate.value = item.date;
  opFormAmount.value = item.amount;
  opFormDescription.value = item.description;
  opFormCategoryId.value =
    item.categoryId ?? (kind === 'extract' ? (activeCategories.value[0]?.id ?? '') : '');
  opFormGroupId.value = groupId;
  opFormError.value = '';
  opModalOpen.value = true;
}

async function handleSaveOp(): Promise<void> {
  opFormError.value = '';
  if (!opFormDate.value) {
    opFormError.value = 'La date est obligatoire.';
    return;
  }
  try {
    toPositiveMillimes(opFormAmount.value);
  } catch {
    opFormError.value = 'Veuillez saisir un montant valide (> 0).';
    return;
  }
  if (!opFormDescription.value.trim()) {
    opFormError.value = 'La description est obligatoire.';
    return;
  }
  if (opKind.value === 'extract' && !opFormCategoryId.value) {
    opFormError.value = 'La catégorie est obligatoire.';
    return;
  }

  opSaving.value = true;
  try {
    if (opKind.value === 'entry') {
      if (editingOpId.value) {
        await updateEntryApi(editingOpId.value, {
          date: opFormDate.value,
          amount: opFormAmount.value,
          description: opFormDescription.value.trim(),
          categoryId: opFormCategoryId.value || null,
          groupId: opFormGroupId.value,
        });
        toastStore.success('Entrée mise à jour.');
      } else {
        await createEntryApi({
          date: opFormDate.value,
          amount: opFormAmount.value,
          description: opFormDescription.value.trim(),
          ...(opFormCategoryId.value ? { categoryId: opFormCategoryId.value } : {}),
          groupId: opFormGroupId.value,
        });
        toastStore.success('Entrée ajoutée.');
      }
    } else {
      if (editingOpId.value) {
        await updateExtractApi(editingOpId.value, {
          date: opFormDate.value,
          amount: opFormAmount.value,
          description: opFormDescription.value.trim(),
          categoryId: opFormCategoryId.value,
          groupId: opFormGroupId.value,
        });
        toastStore.success('Sortie mise à jour.');
      } else {
        await createExtractApi({
          date: opFormDate.value,
          amount: opFormAmount.value,
          description: opFormDescription.value.trim(),
          categoryId: opFormCategoryId.value,
          groupId: opFormGroupId.value,
        });
        toastStore.success('Sortie ajoutée.');
      }
    }

    opModalOpen.value = false;
    const tasks: Promise<unknown>[] = [loadAll()];
    if (opFormGroupId.value && expandedGroupIds.value.has(opFormGroupId.value)) {
      tasks.push(refreshGroupDetail(opFormGroupId.value));
    }
    await Promise.all(tasks);
  } catch (err: unknown) {
    opFormError.value = extractApiErrorMessage(err, 'Erreur lors de la sauvegarde.');
  } finally {
    opSaving.value = false;
  }
}

// Create / Edit Group
function openCreateGroup(): void {
  editingGroup.value = null;
  groupFormName.value = '';
  groupFormDescription.value = '';
  groupFormScope.value = 'both';
  groupFormCreatedDate.value = todayIsoDate();
  groupFormAmount.value = '0.000';
  groupFormError.value = '';
  groupModalOpen.value = true;
}

function openEditGroup(group: GroupItem): void {
  editingGroup.value = group;
  groupFormName.value = group.name;
  groupFormDescription.value = group.description || '';
  groupFormScope.value = group.scope;
  groupFormCreatedDate.value = group.createdDate || todayIsoDate();
  groupFormAmount.value = group.amount || '0.000';
  groupFormError.value = '';
  groupModalOpen.value = true;
}

async function handleSaveGroup(): Promise<void> {
  groupFormError.value = '';
  if (!groupFormName.value.trim()) {
    groupFormError.value = 'Le nom du groupe est obligatoire.';
    return;
  }
  groupSaving.value = true;
  try {
    if (editingGroup.value) {
      await updateGroupApi(editingGroup.value.id, {
        name: groupFormName.value.trim(),
        description: groupFormDescription.value.trim(),
        scope: groupFormScope.value,
        createdDate: groupFormCreatedDate.value,
        amount: groupFormAmount.value || '0.000',
      });
      toastStore.success('Groupe mis à jour.');
    } else {
      await createGroupApi({
        name: groupFormName.value.trim(),
        description: groupFormDescription.value.trim(),
        scope: groupFormScope.value,
        createdDate: groupFormCreatedDate.value,
        amount: groupFormAmount.value || '0.000',
      });
      toastStore.success('Groupe créé.');
    }
    groupModalOpen.value = false;
    await loadAll();
  } catch (err: unknown) {
    groupFormError.value = extractApiErrorMessage(err, 'Erreur lors de la sauvegarde du groupe.');
  } finally {
    groupSaving.value = false;
  }
}

// Delete Entry / Extract
function askDeleteOp(
  kind: 'entry' | 'extract',
  id: string,
  label: string,
  groupId: string | null = null,
): void {
  deletingTarget.value = { kind, id, label, groupId };
  confirmDeleteOpen.value = true;
}

async function confirmDelete(): Promise<void> {
  if (!deletingTarget.value) return;
  deleting.value = true;
  try {
    if (deletingTarget.value.kind === 'entry') {
      await deleteEntryApi(deletingTarget.value.id);
      toastStore.success('Entrée supprimée.');
    } else {
      await deleteExtractApi(deletingTarget.value.id);
      toastStore.success('Sortie supprimée.');
    }
    const gid = deletingTarget.value.groupId;
    confirmDeleteOpen.value = false;
    deletingTarget.value = null;

    const tasks: Promise<unknown>[] = [loadAll()];
    if (gid && expandedGroupIds.value.has(gid)) {
      tasks.push(refreshGroupDetail(gid));
    }
    await Promise.all(tasks);
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, 'Impossible de supprimer la ligne.'));
  } finally {
    deleting.value = false;
  }
}

onMounted(async () => {
  await Promise.all([categoriesStore.load(true), settingsStore.load(), loadAll()]);
});
</script>

<template>
  <div class="space-y-6">
    <!-- Page Header -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-xl font-bold tracking-tight text-text">Transactions</h1>
        <p class="text-xs text-muted">
          Entrées, sorties et groupes classés par date (les sorties sont négatives pour un total direct)
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <button type="button" class="btn btn-secondary btn-sm" @click="pdfModalOpen = true">
          <FileText :size="15" />
          Exporter
        </button>
        <button
          v-if="isAdmin"
          type="button"
          class="btn btn-secondary btn-sm"
          @click="openCreateGroup"
        >
          <FolderKanban :size="15" />
          Nouveau groupe
        </button>
        <button
          v-if="isAdmin"
          type="button"
          class="btn btn-expense btn-sm"
          @click="openCreateOp('extract')"
        >
          <Plus :size="15" />
          Nouvelle sortie
        </button>
        <button
          v-if="isAdmin"
          type="button"
          class="btn btn-income btn-sm"
          @click="openCreateOp('entry')"
        >
          <Plus :size="15" />
          Nouvelle entrée
        </button>
      </div>
    </div>

    <!-- Filters (Left) + Total Summary Box (Right) -->
    <div class="grid items-stretch gap-4 lg:grid-cols-12">
      <div class="card flex flex-col justify-between gap-4 p-4 lg:col-span-9">
        <!-- Row 1: Type filter + Only Groups button + Categories + Reset -->
        <div class="flex flex-wrap items-center justify-between gap-2.5">
          <div class="flex flex-wrap items-center gap-2.5">
            <div class="inline-flex h-9 items-center rounded-lg border border-border bg-surface-2 p-0.5">
              <button
                type="button"
                class="h-full rounded-md px-3 text-xs font-semibold transition-colors"
                :class="
                  !onlyGroups && typeFilter === 'all'
                    ? 'bg-surface text-text shadow-card'
                    : 'text-muted hover:text-text'
                "
                @click="selectTypeFilter('all')"
              >
                Tous
              </button>
              <button
                type="button"
                class="h-full rounded-md px-3 text-xs font-semibold transition-colors"
                :class="
                  !onlyGroups && typeFilter === 'entry'
                    ? 'bg-income-soft text-income shadow-card'
                    : 'text-muted hover:text-text'
                "
                @click="selectTypeFilter('entry')"
              >
                Entrées
              </button>
              <button
                type="button"
                class="h-full rounded-md px-3 text-xs font-semibold transition-colors"
                :class="
                  !onlyGroups && typeFilter === 'extract'
                    ? 'bg-expense-soft text-expense shadow-card'
                    : 'text-muted hover:text-text'
                "
                @click="selectTypeFilter('extract')"
              >
                Sorties
              </button>
            </div>

            <button
              type="button"
              class="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors"
              :class="
                onlyGroups
                  ? 'border-primary bg-primary text-white shadow-card'
                  : 'border-border-strong bg-surface text-text hover:bg-surface-2'
              "
              @click="toggleOnlyGroups"
            >
              <FolderKanban :size="14" />
              Groupes uniquement
            </button>

            <!-- Multi-select Category Filter -->
            <div v-if="!onlyGroups" class="relative">
              <button
                type="button"
                class="inline-flex h-9 items-center gap-2 rounded-lg border border-border-strong bg-surface px-3 text-xs font-medium text-text hover:bg-surface-2"
                @click="categoryDropdownOpen = !categoryDropdownOpen"
              >
                <span>
                  Catégories
                  <template v-if="filterCategoryIds.length > 0">
                    ({{ filterCategoryIds.length }})
                  </template>
                </span>
                <ChevronDown :size="14" />
              </button>

              <div
                v-if="categoryDropdownOpen"
                class="absolute left-0 z-30 mt-1 max-h-60 w-60 overflow-y-auto rounded-xl border border-border bg-surface p-2 shadow-popover"
              >
                <button
                  v-if="filterCategoryIds.length > 0"
                  type="button"
                  class="mb-1 w-full rounded-md px-2 py-1 text-left text-xs font-semibold text-primary hover:bg-primary-soft"
                  @click="filterCategoryIds = []"
                >
                  Tout désélectionner
                </button>
                <label
                  v-for="cat in categoriesStore.items"
                  :key="cat.id"
                  class="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs hover:bg-surface-2"
                >
                  <input
                    type="checkbox"
                    :checked="filterCategoryIds.includes(cat.id)"
                    class="rounded border-border-strong text-primary focus:ring-primary"
                    @change="toggleCategory(cat.id)"
                  />
                  <span
                    class="h-2.5 w-2.5 shrink-0 rounded-full"
                    :style="{ backgroundColor: cat.color }"
                  />
                  <span class="truncate text-text">{{ cat.name }}</span>
                </label>
              </div>
            </div>
          </div>

          <button
            v-if="hasActiveFilters"
            type="button"
            class="h-9 rounded-lg px-2.5 text-xs font-semibold text-primary hover:bg-primary-soft"
            @click="resetFilters"
          >
            Réinitialiser
          </button>
        </div>

        <!-- Row 2: Date Range + Search aligned -->
        <div class="grid items-end gap-3 md:grid-cols-12">
          <div class="md:col-span-6">
            <DateRangePicker v-model:from="filterFrom" v-model:to="filterTo" />
          </div>
          <div class="md:col-span-6">
            <label for="tx-search" class="mb-1 block text-xs font-medium text-muted">
              Rechercher
            </label>
            <div class="relative">
              <Search
                :size="15"
                class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
              />
              <input
                id="tx-search"
                v-model="filterSearch"
                type="text"
                placeholder="Description, nom ou référence de groupe..."
                class="w-full rounded-lg border border-border-strong bg-surface py-2 pl-9 pr-3 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- Total / Count Box (Right) -->
      <div
        class="card flex flex-col justify-center p-4 lg:col-span-3"
        :class="totalSumMillimes >= 0 ? 'accent-top income' : 'accent-top expense'"
      >
        <p class="text-xs font-semibold uppercase tracking-wide text-muted">
          Total ({{ visibleRows.length }} ligne{{ visibleRows.length > 1 ? 's' : '' }})
        </p>
        <p
          class="num mt-1 text-2xl font-bold"
          :class="totalSumMillimes >= 0 ? 'text-income' : 'text-expense'"
        >
          {{ totalSumMillimes > 0 ? `+ ${formatTND(totalSumMillimes, currency)}` : formatTND(totalSumMillimes, currency) }}
        </p>
        <p class="mt-1 text-[11px] text-muted">
          Somme des entrées (+), sorties (−) et restes des groupes
        </p>
      </div>
    </div>

    <!-- Unified Transactions Table -->
    <DataTable
      :loading="loading"
      :empty="visibleRows.length === 0"
      :total="visibleRows.length"
      :page="page"
      :limit="limit"
      paginated
      empty-message="Aucune transaction trouvée pour ces critères."
      @page-change="page = $event"
    >
      <table class="table">
        <thead>
          <tr>
            <th class="w-10"></th>
            <th>Date</th>
            <th>Type</th>
            <th>Description / Groupe</th>
            <th>Catégorie / Détails</th>
            <th class="text-right">Montant / Reste</th>
            <th class="text-right">Actions</th>
          </tr>
        </thead>

        <tbody>
          <template v-for="row in paginatedRows" :key="row.key">
              <!-- ENTRY ROW -->
              <tr v-if="row.kind === 'entry' && row.entry">
                <td></td>
                <td class="whitespace-nowrap text-xs text-muted">
                  {{ formatDateDisplay(row.date) }}
                </td>
                <td>
                  <span class="badge in">Entrée</span>
                </td>
                <td class="font-medium text-text">{{ row.description }}</td>
                <td>
                  <span
                    v-if="row.entry.category"
                    class="chip"
                    :style="{ '--chip': row.entry.category.color }"
                  >
                    {{ row.entry.category.name }}
                  </span>
                  <span v-else class="text-xs text-muted">—</span>
                </td>
                <td class="text-right">
                  <span class="money in">+ {{ formatTND(row.amountMillimes, currency) }}</span>
                </td>
                <td class="text-right">
                  <div v-if="isAdmin" class="row-actions inline-flex items-center gap-1">
                    <button
                      type="button"
                      class="rounded-md p-1.5 text-muted hover:bg-surface-2 hover:text-text"
                      title="Modifier"
                      @click="openEditOp('entry', row.entry)"
                    >
                      <Pencil :size="14" />
                    </button>
                    <button
                      type="button"
                      class="rounded-md p-1.5 text-muted hover:bg-expense-soft hover:text-expense"
                      title="Supprimer"
                      @click="askDeleteOp('entry', row.id, row.description)"
                    >
                      <Trash2 :size="14" />
                    </button>
                  </div>
                </td>
              </tr>

              <!-- EXTRACT ROW (NEGATIVE VALUE) -->
              <tr v-else-if="row.kind === 'extract' && row.extract">
                <td></td>
                <td class="whitespace-nowrap text-xs text-muted">
                  {{ formatDateDisplay(row.date) }}
                </td>
                <td>
                  <span class="badge out">Sortie</span>
                </td>
                <td class="font-medium text-text">{{ row.description }}</td>
                <td>
                  <span
                    v-if="row.extract.category"
                    class="chip"
                    :style="{ '--chip': row.extract.category.color }"
                  >
                    {{ row.extract.category.name }}
                  </span>
                  <span v-else class="text-xs text-muted">—</span>
                </td>
                <td class="text-right">
                  <span class="money out">{{ formatTND(row.amountMillimes, currency) }}</span>
                </td>
                <td class="text-right">
                  <div v-if="isAdmin" class="row-actions inline-flex items-center gap-1">
                    <button
                      type="button"
                      class="rounded-md p-1.5 text-muted hover:bg-surface-2 hover:text-text"
                      title="Modifier"
                      @click="openEditOp('extract', row.extract)"
                    >
                      <Pencil :size="14" />
                    </button>
                    <button
                      type="button"
                      class="rounded-md p-1.5 text-muted hover:bg-expense-soft hover:text-expense"
                      title="Supprimer"
                      @click="askDeleteOp('extract', row.id, row.description)"
                    >
                      <Trash2 :size="14" />
                    </button>
                  </div>
                </td>
              </tr>

              <!-- GROUP ROW (COLLAPSIBLE INLINE DETAILS) -->
              <template v-else-if="row.kind === 'group' && row.group">
                <tr class="bg-primary/[0.03] font-medium">
                  <td>
                    <button
                      type="button"
                      class="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-surface text-text hover:bg-surface-2"
                      :aria-label="
                        expandedGroupIds.has(row.id)
                          ? 'Réduire les détails du groupe'
                          : 'Afficher les détails du groupe'
                      "
                      @click="toggleExpandGroup(row.id)"
                    >
                      <ChevronDown v-if="expandedGroupIds.has(row.id)" :size="15" />
                      <ChevronRight v-else :size="15" />
                    </button>
                  </td>
                  <td class="whitespace-nowrap text-xs text-muted">
                    {{ formatDateDisplay(row.date) }}
                  </td>
                  <td>
                    <span class="badge info">Groupe</span>
                  </td>
                  <td>
                    <div class="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        class="text-left font-semibold text-text hover:text-primary"
                        @click="toggleExpandGroup(row.id)"
                      >
                        {{ row.group.name }}
                      </button>
                      <span class="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-muted">
                        {{ row.group.ref }}
                      </span>
                      <span
                        v-if="row.group.isClosed"
                        class="badge warning"
                      >
                        Clôturé
                      </span>
                    </div>
                    <p v-if="row.group.description" class="text-xs text-muted">
                      {{ row.group.description }}
                    </p>
                  </td>
                  <td class="text-xs text-muted">
                    {{ row.group.entriesCount }} entrée(s) · {{ row.group.extractsCount }} sortie(s)
                  </td>
                  <td class="text-right">
                    <span
                      class="money"
                      :class="row.amountMillimes >= 0 ? 'in' : 'out'"
                      :title="
                        row.group.scope === 'extract'
                          ? 'Total des sorties du groupe'
                          : row.group.scope === 'entry'
                            ? 'Total des entrées du groupe'
                            : 'Reste du groupe (Montant initial + Entrées - Sorties)'
                      "
                    >
                      {{
                        row.amountMillimes > 0
                          ? `+ ${formatTND(row.amountMillimes, currency)}`
                          : formatTND(row.amountMillimes, currency)
                      }}
                    </span>
                  </td>
                  <td class="text-right">
                    <div class="inline-flex items-center gap-1">
                      <button
                        v-if="isAdmin && !row.group.isClosed && (row.group.scope === 'entry' || row.group.scope === 'both')"
                        type="button"
                        class="rounded-md px-2 py-1 text-[11px] font-semibold text-income hover:bg-income-soft"
                        title="Ajouter une entrée dans ce groupe"
                        @click="openCreateOp('entry', row.id)"
                      >
                        + Entrée
                      </button>
                      <button
                        v-if="isAdmin && !row.group.isClosed && (row.group.scope === 'extract' || row.group.scope === 'both')"
                        type="button"
                        class="rounded-md px-2 py-1 text-[11px] font-semibold text-expense hover:bg-expense-soft"
                        title="Ajouter une sortie dans ce groupe"
                        @click="openCreateOp('extract', row.id)"
                      >
                        + Sortie
                      </button>
                      <button
                        v-if="isAdmin"
                        type="button"
                        class="rounded-md p-1.5 text-muted hover:bg-surface-2 hover:text-text"
                        title="Modifier le groupe"
                        @click="openEditGroup(row.group)"
                      >
                        <Pencil :size="14" />
                      </button>
                      <RouterLink
                        :to="`/groups/${row.id}`"
                        class="rounded-md p-1.5 text-muted hover:bg-surface-2 hover:text-primary"
                        title="Ouvrir la page du groupe"
                      >
                        <ExternalLink :size="14" />
                      </RouterLink>
                    </div>
                  </td>
                </tr>

                <!-- EXPANDED GROUP DETAILS (SAME TABLE) -->
                <template v-if="expandedGroupIds.has(row.id)">
                  <tr v-if="loadingGroupIds.has(row.id)" class="bg-surface-2/40">
                    <td></td>
                    <td colspan="6" class="py-3 text-xs text-muted">
                      Chargement des opérations du groupe...
                    </td>
                  </tr>
                  <tr
                    v-else-if="getGroupSubRows(row.id).length === 0"
                    class="bg-surface-2/40"
                  >
                    <td></td>
                    <td colspan="6" class="py-3 text-xs text-muted">
                      Aucune entrée ni sortie dans ce groupe.
                    </td>
                  </tr>
                  <tr
                    v-for="sub in getGroupSubRows(row.id)"
                    v-else
                    :key="`${row.id}-${sub.kind}-${sub.id}`"
                    class="bg-surface-2/45 text-xs"
                  >
                    <td class="text-right text-muted">↳</td>
                    <td class="whitespace-nowrap text-muted">{{ formatDateDisplay(sub.date) }}</td>
                    <td>
                      <span :class="sub.kind === 'entry' ? 'badge in' : 'badge out'">
                        {{ sub.kind === 'entry' ? 'Entrée' : 'Sortie' }}
                      </span>
                    </td>
                    <td class="pl-4 text-text">{{ sub.description }}</td>
                    <td>
                      <span
                        v-if="sub.category"
                        class="chip"
                        :style="{ '--chip': sub.category.color }"
                      >
                        {{ sub.category.name }}
                      </span>
                      <span v-else class="text-muted">—</span>
                    </td>
                    <td class="text-right">
                      <span class="money" :class="sub.kind === 'entry' ? 'in' : 'out'">
                        {{
                          sub.kind === 'entry'
                            ? `+ ${formatTND(sub.amountMillimes, currency)}`
                            : formatTND(sub.amountMillimes, currency)
                        }}
                      </span>
                    </td>
                    <td class="text-right">
                      <div v-if="isAdmin" class="row-actions inline-flex items-center gap-1">
                        <button
                          type="button"
                          class="rounded-md p-1 text-muted hover:bg-surface hover:text-text"
                          title="Modifier"
                          @click="openEditOp(sub.kind, sub, row.id)"
                        >
                          <Pencil :size="13" />
                        </button>
                        <button
                          type="button"
                          class="rounded-md p-1 text-muted hover:bg-expense-soft hover:text-expense"
                          title="Supprimer"
                          @click="askDeleteOp(sub.kind, sub.id, sub.description, row.id)"
                        >
                          <Trash2 :size="13" />
                        </button>
                      </div>
                    </td>
                  </tr>
                </template>
              </template>
            </template>
          </tbody>
      </table>
    </DataTable>

    <!-- Create/Edit Entry or Extract Modal -->
    <Modal
      :open="opModalOpen"
      :title="
        editingOpId
          ? opKind === 'entry'
            ? 'Modifier une entrée'
            : 'Modifier une sortie'
          : opKind === 'entry'
            ? 'Nouvelle entrée'
            : 'Nouvelle sortie'
      "
      @close="opModalOpen = false"
    >
      <form class="space-y-4" @submit.prevent="handleSaveOp">
        <div>
          <label class="label">Date</label>
          <input v-model="opFormDate" type="date" required class="input" />
        </div>

        <div>
          <label class="label">Montant ({{ currency }})</label>
          <MoneyInput v-model="opFormAmount" required />
        </div>

        <div>
          <label class="label">
            Catégorie
            <span v-if="opKind === 'entry'" class="text-xs font-normal text-muted">
              (optionnel)
            </span>
          </label>
          <select v-model="opFormCategoryId" :required="opKind === 'extract'" class="input">
            <option v-if="opKind === 'entry'" value="">— Aucune catégorie —</option>
            <option v-for="cat in activeCategories" :key="cat.id" :value="cat.id">
              {{ cat.name }}
            </option>
          </select>
        </div>

        <div>
          <label class="label">Description</label>
          <input
            v-model="opFormDescription"
            type="text"
            required
            placeholder="Ex : Règlement client, Loyer..."
            class="input"
          />
        </div>

        <p v-if="opFormError" class="text-xs font-medium text-expense">{{ opFormError }}</p>

        <div class="flex justify-end gap-2 pt-2">
          <button type="button" class="btn btn-secondary" @click="opModalOpen = false">
            Annuler
          </button>
          <button
            type="submit"
            :disabled="opSaving"
            class="btn"
            :class="opKind === 'entry' ? 'btn-income' : 'btn-expense'"
          >
            {{ opSaving ? 'Enregistrement...' : 'Enregistrer' }}
          </button>
        </div>
      </form>
    </Modal>

    <!-- Create/Edit Group Modal -->
    <Modal
      :open="groupModalOpen"
      :title="editingGroup ? 'Modifier le groupe' : 'Nouveau groupe'"
      @close="groupModalOpen = false"
    >
      <form class="space-y-4" @submit.prevent="handleSaveGroup">
        <div>
          <label class="label">Nom du groupe</label>
          <input v-model="groupFormName" type="text" required class="input" />
        </div>

        <div>
          <label class="label">Description</label>
          <input v-model="groupFormDescription" type="text" class="input" />
        </div>

        <div class="grid gap-3 sm:grid-cols-2">
          <div>
            <label class="label">Date de création</label>
            <input v-model="groupFormCreatedDate" type="date" required class="input" />
          </div>
          <div>
            <label class="label">Montant initial ({{ currency }})</label>
            <MoneyInput v-model="groupFormAmount" />
          </div>
        </div>

        <div>
          <label class="label">Portée</label>
          <select v-model="groupFormScope" class="input">
            <option value="both">Entrées et sorties</option>
            <option value="extract">Sorties uniquement</option>
            <option value="entry">Entrées uniquement</option>
          </select>
        </div>

        <p v-if="groupFormError" class="text-xs font-medium text-expense">{{ groupFormError }}</p>

        <div class="flex justify-end gap-2 pt-2">
          <button type="button" class="btn btn-secondary" @click="groupModalOpen = false">
            Annuler
          </button>
          <button type="submit" :disabled="groupSaving" class="btn btn-primary">
            {{ groupSaving ? 'Enregistrement...' : 'Enregistrer' }}
          </button>
        </div>
      </form>
    </Modal>

    <!-- Confirm Delete -->
    <ConfirmDialog
      :open="confirmDeleteOpen"
      title="Confirmer la suppression"
      :message="`Voulez-vous vraiment supprimer « ${deletingTarget?.label ?? ''} » ?`"
      confirm-label="Supprimer"
      :loading="deleting"
      @cancel="confirmDeleteOpen = false"
      @confirm="confirmDelete"
    />

    <!-- PDF Export Modal -->
    <PdfPreviewModal
      :open="pdfModalOpen"
      :report-params="pdfQueryParams"
      @close="pdfModalOpen = false"
    />
  </div>
</template>
