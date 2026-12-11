<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { createEntryApi, deleteEntryApi } from '../api/entries.api';
import { createExtractApi, deleteExtractApi } from '../api/extracts.api';
import {
  fetchGroupDetailApi,
  type GroupDetailResponse,
  type GroupItem,
  type GroupScope,
} from '../api/groups.api';
import { extractApiErrorMessage } from '../api/http';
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

const groupsStore = useGroupsStore();
const categoriesStore = useCategoriesStore();
const toastStore = useToastStore();

const showArchived = ref(false);

const visibleGroups = computed(() =>
  showArchived.value ? groupsStore.items : groupsStore.items.filter((g) => !g.isArchived),
);

// Create / Edit Group modal
const modalOpen = ref(false);
const editingItem = ref<GroupItem | null>(null);
const formName = ref('');
const formDescription = ref('');
const formScope = ref<GroupScope>('extract');
const formCreatedDate = ref(todayIsoDate());
const formClosedAt = ref('');
const formAmount = ref('');
const formError = ref<string | null>(null);
const saving = ref(false);

// Delete Group state
const deletingItem = ref<GroupItem | null>(null);
const deleting = ref(false);

// Group Detail + Add Sortie / Entry into Group modal
const detailOpen = ref(false);
const detailLoading = ref(false);
const detailData = ref<GroupDetailResponse | null>(null);
const activeDetailTab = ref<'extracts' | 'entries'>('extracts');

// Add Sortie form inside group
const sortieDate = ref(todayIsoDate());
const sortieAmount = ref('');
const sortieDesc = ref('');
const sortieCategoryId = ref('');
const sortieError = ref<string | null>(null);
const addingSortie = ref(false);

// Add Entry form inside group
const entryDate = ref(todayIsoDate());
const entryAmount = ref('');
const entryDesc = ref('');
const entryError = ref<string | null>(null);
const addingEntry = ref(false);

function scopeLabel(scope: GroupScope): string {
  switch (scope) {
    case 'entry':
      return 'Entrées';
    case 'both':
      return 'Entrées & Sorties';
    default:
      return 'Sorties';
  }
}

onMounted(async () => {
  try {
    await Promise.all([groupsStore.load(true), categoriesStore.load(true)]);
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, 'Impossible de charger les groupes.'));
  }
});

function openCreate(): void {
  editingItem.value = null;
  formName.value = '';
  formDescription.value = '';
  formScope.value = 'extract';
  formCreatedDate.value = todayIsoDate();
  formClosedAt.value = '';
  formAmount.value = '0.000';
  formError.value = null;
  modalOpen.value = true;
}

function openEdit(item: GroupItem): void {
  editingItem.value = item;
  formName.value = item.name;
  formDescription.value = item.description ?? '';
  formScope.value = item.scope ?? 'extract';
  formCreatedDate.value = item.createdDate;
  formClosedAt.value = item.closedAt ?? '';
  formAmount.value = item.amount;
  formError.value = null;
  modalOpen.value = true;
}

async function handleSave(): Promise<void> {
  formError.value = null;
  const name = formName.value.trim();
  if (!name) {
    formError.value = 'Le nom du groupe est obligatoire.';
    return;
  }

  let parsedAmount = 0;
  try {
    parsedAmount = toMillimes(formAmount.value || '0');
  } catch {
    formError.value = 'Montant invalide (positif ou nul, max 3 décimales).';
    return;
  }
  if (parsedAmount < 0) {
    formError.value = 'Le montant ne peut pas être négatif.';
    return;
  }

  saving.value = true;
  try {
    if (editingItem.value) {
      await groupsStore.update(editingItem.value.id, {
        name,
        description: formDescription.value.trim(),
        scope: formScope.value,
        createdDate: formCreatedDate.value || undefined,
        closedAt: formClosedAt.value ? formClosedAt.value : null,
        amount: formAmount.value || '0.000',
      });
      toastStore.success('Groupe mis à jour.');
    } else {
      await groupsStore.create({
        name,
        description: formDescription.value.trim(),
        scope: formScope.value,
        createdDate: formCreatedDate.value || undefined,
        closedAt: formClosedAt.value ? formClosedAt.value : null,
        amount: formAmount.value || '0.000',
      });
      toastStore.success('Groupe créé.');
    }
    modalOpen.value = false;
  } catch (err: unknown) {
    formError.value = extractApiErrorMessage(err, "Impossible d'enregistrer le groupe.");
  } finally {
    saving.value = false;
  }
}

async function toggleClosed(item: GroupItem): Promise<void> {
  try {
    const nextClosed = !item.isClosed;
    await groupsStore.setClosed(item.id, nextClosed);
    toastStore.success(nextClosed ? 'Groupe clôturé.' : 'Groupe réouvert.');
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, 'Impossible de modifier le statut du groupe.'));
  }
}

async function openDetail(item: GroupItem): Promise<void> {
  detailOpen.value = true;
  detailLoading.value = true;
  activeDetailTab.value = item.scope === 'entry' ? 'entries' : 'extracts';

  sortieDate.value = todayIsoDate();
  sortieAmount.value = '';
  sortieDesc.value = '';
  sortieCategoryId.value = categoriesStore.activeItems[0]?.id ?? '';
  sortieError.value = null;

  entryDate.value = todayIsoDate();
  entryAmount.value = '';
  entryDesc.value = '';
  entryError.value = null;

  try {
    detailData.value = await fetchGroupDetailApi(item.id);
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, 'Impossible de charger les détails du groupe.'));
    detailOpen.value = false;
  } finally {
    detailLoading.value = false;
  }
}

async function refreshDetailAndList(groupId: string): Promise<void> {
  const [freshDetail] = await Promise.all([fetchGroupDetailApi(groupId), groupsStore.load(true)]);
  detailData.value = freshDetail;
}

async function handleAddSortieToGroup(): Promise<void> {
  if (!detailData.value) return;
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

  addingSortie.value = true;
  try {
    await createExtractApi({
      date: sortieDate.value,
      amount: sortieAmount.value,
      description: desc,
      categoryId: sortieCategoryId.value,
      groupId: detailData.value.group.id,
    });
    sortieAmount.value = '';
    sortieDesc.value = '';
    await refreshDetailAndList(detailData.value.group.id);
    toastStore.success('Sortie ajoutée au groupe.');
  } catch (err: unknown) {
    sortieError.value = extractApiErrorMessage(err, "Impossible d'ajouter la sortie au groupe.");
  } finally {
    addingSortie.value = false;
  }
}

async function handleAddEntryToGroup(): Promise<void> {
  if (!detailData.value) return;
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

  addingEntry.value = true;
  try {
    await createEntryApi({
      date: entryDate.value,
      amount: entryAmount.value,
      description: desc,
      groupId: detailData.value.group.id,
    });
    entryAmount.value = '';
    entryDesc.value = '';
    await refreshDetailAndList(detailData.value.group.id);
    toastStore.success('Entrée ajoutée au groupe.');
  } catch (err: unknown) {
    entryError.value = extractApiErrorMessage(err, "Impossible d'ajouter l'entrée au groupe.");
  } finally {
    addingEntry.value = false;
  }
}

async function handleDeleteSortieFromGroup(extractId: string): Promise<void> {
  if (!detailData.value) return;
  try {
    await deleteExtractApi(extractId);
    await refreshDetailAndList(detailData.value.group.id);
    toastStore.success('Sortie supprimée du groupe.');
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, 'Impossible de supprimer cette sortie.'));
  }
}

async function handleDeleteEntryFromGroup(entryId: string): Promise<void> {
  if (!detailData.value) return;
  try {
    await deleteEntryApi(entryId);
    await refreshDetailAndList(detailData.value.group.id);
    toastStore.success('Entrée supprimée du groupe.');
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, 'Impossible de supprimer cette entrée.'));
  }
}

async function handleDelete(): Promise<void> {
  if (!deletingItem.value) return;
  deleting.value = true;
  try {
    await groupsStore.remove(deletingItem.value.id);
    toastStore.success('Groupe supprimé.');
    deletingItem.value = null;
  } catch (err: unknown) {
    toastStore.error(
      extractApiErrorMessage(
        err,
        'Impossible de supprimer ce groupe car il contient des opérations (clôturez-le à la place).',
      ),
    );
    deletingItem.value = null;
  } finally {
    deleting.value = false;
  }
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Groupes</h1>
        <p class="mt-1 text-sm text-slate-500">
          Gérez vos lots et enveloppes (sorties, entrées ou les deux) avec référence automatique
          (<span class="font-mono">dep-mois-année</span> /
          <span class="font-mono">grp-id-année</span>), montant, dépensé et reste.
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <label class="inline-flex items-center gap-2 text-sm text-slate-600 cursor-pointer">
          <input
            v-model="showArchived"
            type="checkbox"
            class="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
          />
          <span>Afficher les archivés</span>
        </label>
        <button
          type="button"
          class="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-800"
          @click="openCreate"
        >
          + Nouveau groupe
        </button>
      </div>
    </div>

    <DataTable
      :loading="groupsStore.loading"
      :empty="visibleGroups.length === 0"
      empty-message="Aucun groupe pour le moment. Créez-en un ou importez un fichier JSON."
    >
      <table class="min-w-full divide-y divide-slate-200 text-left text-sm">
        <thead class="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th class="px-4 py-3.5">Réf.</th>
            <th class="px-4 py-3.5">Nom &amp; Description</th>
            <th class="px-4 py-3.5">Date création</th>
            <th class="px-4 py-3.5">Statut / Clôture</th>
            <th class="px-4 py-3.5 text-right">Montant</th>
            <th class="px-4 py-3.5 text-right">Sorties</th>
            <th class="px-4 py-3.5 text-right">Reste</th>
            <th class="px-4 py-3.5 text-right">Actions</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100 bg-white">
          <tr
            v-for="grp in visibleGroups"
            :key="grp.id"
            class="transition hover:bg-slate-50/70"
            :class="grp.isArchived ? 'opacity-65' : ''"
          >
            <td class="whitespace-nowrap px-4 py-4">
              <span
                class="inline-flex rounded-md bg-slate-100 px-2 py-1 font-mono text-xs font-semibold text-slate-800"
              >
                {{ grp.ref }}
              </span>
            </td>
            <td class="px-4 py-4">
              <div class="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  class="text-left font-semibold text-slate-900 hover:text-indigo-600"
                  @click="openDetail(grp)"
                >
                  {{ grp.name }}
                </button>
                <span
                  class="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700"
                >
                  {{ scopeLabel(grp.scope) }}
                </span>
              </div>
              <p v-if="grp.description" class="mt-0.5 text-xs text-slate-500 line-clamp-1">
                {{ grp.description }}
              </p>
              <p class="mt-0.5 text-[11px] text-slate-400">
                {{ grp.extractsCount }} sortie(s)
                <template v-if="grp.entriesCount > 0">
                  · {{ grp.entriesCount }} entrée(s)
                </template>
              </p>
            </td>
            <td class="whitespace-nowrap px-4 py-4 font-mono text-xs text-slate-600">
              {{ formatDateDisplay(grp.createdDate) }}
            </td>
            <td class="whitespace-nowrap px-4 py-4">
              <span
                v-if="!grp.isClosed"
                class="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800"
              >
                Actif
              </span>
              <span
                v-else
                class="inline-flex rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700"
              >
                Clôturé ({{ grp.closedAt ? formatDateDisplay(grp.closedAt) : '' }})
              </span>
            </td>
            <td class="whitespace-nowrap px-4 py-4 text-right font-semibold text-slate-900">
              <MoneyText :amount="grp.amount" />
              <div v-if="grp.entriesCount > 0" class="text-[11px] text-emerald-700">
                + <MoneyText :amount="grp.entriesAmount" />
              </div>
            </td>
            <td class="whitespace-nowrap px-4 py-4 text-right font-semibold text-rose-700">
              <MoneyText :amount="grp.spentAmount" />
            </td>
            <td class="whitespace-nowrap px-4 py-4 text-right font-bold">
              <MoneyText :amount="grp.remainingAmount" colored />
            </td>
            <td class="whitespace-nowrap px-4 py-4 text-right">
              <div class="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  class="rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                  @click="openDetail(grp)"
                >
                  Détails
                </button>
                <button
                  type="button"
                  class="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  @click="openEdit(grp)"
                >
                  Modifier
                </button>
                <button
                  type="button"
                  class="rounded-lg border border-amber-200 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-50"
                  @click="toggleClosed(grp)"
                >
                  {{ grp.isClosed ? 'Réouvrir' : 'Clôturer' }}
                </button>
                <button
                  type="button"
                  class="rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                  @click="deletingItem = grp"
                >
                  Supprimer
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </DataTable>

    <!-- Create / Edit Group Modal -->
    <Modal
      :open="modalOpen"
      :title="editingItem ? 'Modifier le groupe' : 'Nouveau groupe'"
      @close="modalOpen = false"
    >
      <form class="space-y-4" @submit.prevent="handleSave">
        <div
          v-if="formError"
          class="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {{ formError }}
        </div>

        <div
          v-if="editingItem"
          class="flex items-center justify-between rounded-lg bg-slate-50 px-3.5 py-2 text-xs"
        >
          <span class="font-medium text-slate-600">Référence (générée automatiquement)</span>
          <span class="font-mono font-bold text-slate-900">{{ editingItem.ref }}</span>
        </div>

        <div>
          <label for="grp-name" class="block text-sm font-medium text-slate-700">
            Nom du groupe
          </label>
          <input
            id="grp-name"
            v-model="formName"
            type="text"
            required
            maxlength="120"
            placeholder="Ex. Dépenses décembre 2026"
            class="mt-1 block w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
          />
        </div>

        <div>
          <label for="grp-desc" class="block text-sm font-medium text-slate-700">
            Description (optionnel)
          </label>
          <textarea
            id="grp-desc"
            v-model="formDescription"
            rows="2"
            maxlength="500"
            placeholder="Ex. Charges et dépenses du mois..."
            class="mt-1 block w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
          />
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label for="grp-scope" class="block text-sm font-medium text-slate-700">
              Type de groupe
            </label>
            <select
              id="grp-scope"
              v-model="formScope"
              class="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            >
              <option value="extract">Sorties uniquement (défaut)</option>
              <option value="entry">Entrées uniquement</option>
              <option value="both">Entrées &amp; Sorties</option>
            </select>
          </div>

          <div>
            <label for="grp-amount" class="block text-sm font-medium text-slate-700">
              Montant initial du groupe
            </label>
            <div class="mt-1">
              <MoneyInput id="grp-amount" v-model="formAmount" />
            </div>
          </div>
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label for="grp-created" class="block text-sm font-medium text-slate-700">
              Date de création
            </label>
            <input
              id="grp-created"
              v-model="formCreatedDate"
              type="date"
              required
              class="mt-1 block w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            />
          </div>

          <div>
            <label for="grp-closed" class="block text-sm font-medium text-slate-700">
              Date de clôture (vide = Actif)
            </label>
            <input
              id="grp-closed"
              v-model="formClosedAt"
              type="date"
              class="mt-1 block w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            />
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
            class="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            :disabled="saving"
          >
            {{ saving ? 'Enregistrement...' : editingItem ? 'Enregistrer' : 'Créer' }}
          </button>
        </div>
      </form>
    </Modal>

    <!-- Group Detail & Add Sortie/Entry Modal -->
    <Modal
      :open="detailOpen"
      :title="
        detailData ? `${detailData.group.ref} — ${detailData.group.name}` : 'Détails du groupe'
      "
      max-width-class="max-w-4xl"
      @close="detailOpen = false"
    >
      <div v-if="detailLoading" class="p-8 text-center text-sm text-slate-500">
        Chargement des détails...
      </div>

      <div v-else-if="detailData" class="space-y-5">
        <div
          v-if="detailData.group.description"
          class="rounded-lg bg-slate-50 px-4 py-2.5 text-sm text-slate-600"
        >
          {{ detailData.group.description }}
        </div>

        <div class="grid gap-3 sm:grid-cols-4">
          <StatCard label="Montant initial">
            <MoneyText :amount="detailData.group.amount" />
          </StatCard>
          <StatCard label="Entrées du groupe" variant="positive">
            <MoneyText :amount="detailData.group.entriesAmount" class="text-emerald-700" />
          </StatCard>
          <StatCard label="Sorties (Dépensé)" variant="negative">
            <MoneyText :amount="detailData.group.spentAmount" class="text-rose-700" />
          </StatCard>
          <StatCard label="Reste" variant="highlight">
            <MoneyText :amount="detailData.group.remainingAmount" />
          </StatCard>
        </div>

        <!-- Tabs if group supports both -->
        <div class="flex gap-2 border-b border-slate-200">
          <button
            v-if="
              detailData.group.scope === 'extract' ||
              detailData.group.scope === 'both' ||
              detailData.extracts.length > 0
            "
            type="button"
            class="px-4 py-2 text-sm font-semibold transition"
            :class="
              activeDetailTab === 'extracts'
                ? 'border-b-2 border-rose-600 text-rose-700'
                : 'text-slate-500 hover:text-slate-800'
            "
            @click="activeDetailTab = 'extracts'"
          >
            Sorties ({{ detailData.extracts.length }})
          </button>
          <button
            v-if="
              detailData.group.scope === 'entry' ||
              detailData.group.scope === 'both' ||
              detailData.entries.length > 0
            "
            type="button"
            class="px-4 py-2 text-sm font-semibold transition"
            :class="
              activeDetailTab === 'entries'
                ? 'border-b-2 border-emerald-600 text-emerald-700'
                : 'text-slate-500 hover:text-slate-800'
            "
            @click="activeDetailTab = 'entries'"
          >
            Entrées ({{ detailData.entries.length }})
          </button>
        </div>

        <!-- Sorties Tab -->
        <template v-if="activeDetailTab === 'extracts'">
          <form
            v-if="
              !detailData.group.isClosed &&
              (detailData.group.scope === 'extract' || detailData.group.scope === 'both')
            "
            class="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"
            @submit.prevent="handleAddSortieToGroup"
          >
            <p class="text-xs font-bold uppercase tracking-wide text-slate-700">
              + Ajouter une sortie dans ce groupe
            </p>
            <div
              v-if="sortieError"
              class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
            >
              {{ sortieError }}
            </div>
            <div class="grid gap-3 sm:grid-cols-4">
              <div>
                <label class="block text-xs font-medium text-slate-600">Date</label>
                <input
                  v-model="sortieDate"
                  type="date"
                  :max="todayIsoDate()"
                  required
                  class="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label class="block text-xs font-medium text-slate-600">Montant</label>
                <div class="mt-1">
                  <MoneyInput v-model="sortieAmount" />
                </div>
              </div>
              <div>
                <label class="block text-xs font-medium text-slate-600">Catégorie</label>
                <select
                  v-model="sortieCategoryId"
                  required
                  class="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                >
                  <option v-for="cat in categoriesStore.activeItems" :key="cat.id" :value="cat.id">
                    {{ cat.name }}
                  </option>
                </select>
              </div>
              <div>
                <label class="block text-xs font-medium text-slate-600">Description</label>
                <input
                  v-model="sortieDesc"
                  type="text"
                  required
                  maxlength="255"
                  placeholder="Ex. Achat matériel"
                  class="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                />
              </div>
            </div>
            <div class="flex justify-end">
              <button
                type="submit"
                :disabled="addingSortie"
                class="rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {{ addingSortie ? 'Ajout...' : 'Ajouter la sortie' }}
              </button>
            </div>
          </form>

          <div
            v-else-if="detailData.group.isClosed"
            class="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800"
          >
            Ce groupe est clôturé : réouvrez-le pour y ajouter de nouvelles opérations.
          </div>

          <div class="max-h-72 overflow-y-auto rounded-xl border border-slate-200">
            <table class="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead
                class="sticky top-0 bg-slate-50 text-xs font-semibold uppercase text-slate-500"
              >
                <tr>
                  <th class="px-4 py-2.5">Date</th>
                  <th class="px-4 py-2.5">Description</th>
                  <th class="px-4 py-2.5">Catégorie</th>
                  <th class="px-4 py-2.5 text-right">Montant</th>
                  <th class="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 bg-white">
                <tr v-if="detailData.extracts.length === 0">
                  <td colspan="5" class="px-4 py-6 text-center text-slate-400">
                    Aucune sortie dans ce groupe pour le moment.
                  </td>
                </tr>
                <tr v-for="ex in detailData.extracts" :key="ex.id">
                  <td class="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-slate-600">
                    {{ formatDateDisplay(ex.date) }}
                  </td>
                  <td class="px-4 py-2.5 text-slate-900">{{ ex.description }}</td>
                  <td class="px-4 py-2.5 text-xs text-slate-700">
                    {{ ex.category?.name ?? '—' }}
                  </td>
                  <td class="whitespace-nowrap px-4 py-2.5 text-right font-semibold text-rose-700">
                    <MoneyText :amount="ex.amount" />
                  </td>
                  <td class="whitespace-nowrap px-4 py-2.5 text-right">
                    <button
                      type="button"
                      class="text-xs font-semibold text-rose-600 hover:underline"
                      @click="handleDeleteSortieFromGroup(ex.id)"
                    >
                      Supprimer
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>

        <!-- Entries Tab -->
        <template v-else>
          <form
            v-if="
              !detailData.group.isClosed &&
              (detailData.group.scope === 'entry' || detailData.group.scope === 'both')
            "
            class="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"
            @submit.prevent="handleAddEntryToGroup"
          >
            <p class="text-xs font-bold uppercase tracking-wide text-slate-700">
              + Ajouter une entrée dans ce groupe
            </p>
            <div
              v-if="entryError"
              class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
            >
              {{ entryError }}
            </div>
            <div class="grid gap-3 sm:grid-cols-3">
              <div>
                <label class="block text-xs font-medium text-slate-600">Date</label>
                <input
                  v-model="entryDate"
                  type="date"
                  :max="todayIsoDate()"
                  required
                  class="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label class="block text-xs font-medium text-slate-600">Montant</label>
                <div class="mt-1">
                  <MoneyInput v-model="entryAmount" />
                </div>
              </div>
              <div>
                <label class="block text-xs font-medium text-slate-600">Description</label>
                <input
                  v-model="entryDesc"
                  type="text"
                  required
                  maxlength="255"
                  placeholder="Ex. Apport ou règlement"
                  class="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                />
              </div>
            </div>
            <div class="flex justify-end">
              <button
                type="submit"
                :disabled="addingEntry"
                class="rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {{ addingEntry ? 'Ajout...' : 'Ajouter l’entrée' }}
              </button>
            </div>
          </form>

          <div class="max-h-72 overflow-y-auto rounded-xl border border-slate-200">
            <table class="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead
                class="sticky top-0 bg-slate-50 text-xs font-semibold uppercase text-slate-500"
              >
                <tr>
                  <th class="px-4 py-2.5">Date</th>
                  <th class="px-4 py-2.5">Description</th>
                  <th class="px-4 py-2.5 text-right">Montant</th>
                  <th class="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 bg-white">
                <tr v-if="detailData.entries.length === 0">
                  <td colspan="4" class="px-4 py-6 text-center text-slate-400">
                    Aucune entrée dans ce groupe pour le moment.
                  </td>
                </tr>
                <tr v-for="en in detailData.entries" :key="en.id">
                  <td class="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-slate-600">
                    {{ formatDateDisplay(en.date) }}
                  </td>
                  <td class="px-4 py-2.5 text-slate-900">{{ en.description }}</td>
                  <td
                    class="whitespace-nowrap px-4 py-2.5 text-right font-semibold text-emerald-700"
                  >
                    <MoneyText :amount="en.amount" />
                  </td>
                  <td class="whitespace-nowrap px-4 py-2.5 text-right">
                    <button
                      type="button"
                      class="text-xs font-semibold text-rose-600 hover:underline"
                      @click="handleDeleteEntryFromGroup(en.id)"
                    >
                      Supprimer
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
      </div>
    </Modal>

    <ConfirmDialog
      :open="deletingItem !== null"
      title="Supprimer le groupe"
      :message="
        deletingItem
          ? `Voulez-vous vraiment supprimer le groupe « ${deletingItem.ref} — ${deletingItem.name} » ? S'il contient des opérations, l'opération sera refusée (règle R6).`
          : ''
      "
      confirm-label="Supprimer"
      danger
      :loading="deleting"
      @confirm="handleDelete"
      @close="deletingItem = null"
    />
  </div>
</template>
