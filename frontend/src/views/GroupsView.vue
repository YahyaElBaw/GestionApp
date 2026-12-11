<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { createExtractApi, deleteExtractApi } from '../api/extracts.api';
import { fetchGroupDetailApi, type GroupDetailResponse, type GroupItem } from '../api/groups.api';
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
const formCreatedDate = ref(todayIsoDate());
const formClosedAt = ref('');
const formAmount = ref('');
const formError = ref<string | null>(null);
const saving = ref(false);

// Delete Group state
const deletingItem = ref<GroupItem | null>(null);
const deleting = ref(false);

// Group Detail + Add Sortie into Group modal
const detailOpen = ref(false);
const detailLoading = ref(false);
const detailData = ref<GroupDetailResponse | null>(null);
const sortieDate = ref(todayIsoDate());
const sortieAmount = ref('');
const sortieDesc = ref('');
const sortieCategoryId = ref('');
const sortieError = ref<string | null>(null);
const addingSortie = ref(false);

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
  formCreatedDate.value = todayIsoDate();
  formClosedAt.value = '';
  formAmount.value = '0.000';
  formError.value = null;
  modalOpen.value = true;
}

function openEdit(item: GroupItem): void {
  editingItem.value = item;
  formName.value = item.name;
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
        createdDate: formCreatedDate.value || undefined,
        closedAt: formClosedAt.value ? formClosedAt.value : null,
        amount: formAmount.value || '0.000',
      });
      toastStore.success('Groupe mis à jour.');
    } else {
      await groupsStore.create({
        name,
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
  sortieDate.value = todayIsoDate();
  sortieAmount.value = '';
  sortieDesc.value = '';
  sortieCategoryId.value = categoriesStore.activeItems[0]?.id ?? '';
  sortieError.value = null;
  try {
    detailData.value = await fetchGroupDetailApi(item.id);
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, 'Impossible de charger les détails du groupe.'));
    detailOpen.value = false;
  } finally {
    detailLoading.value = false;
  }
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
    const [freshDetail] = await Promise.all([
      fetchGroupDetailApi(detailData.value.group.id),
      groupsStore.load(true),
    ]);
    detailData.value = freshDetail;
    toastStore.success('Sortie ajoutée au groupe.');
  } catch (err: unknown) {
    sortieError.value = extractApiErrorMessage(err, "Impossible d'ajouter la sortie au groupe.");
  } finally {
    addingSortie.value = false;
  }
}

async function handleDeleteSortieFromGroup(extractId: string): Promise<void> {
  if (!detailData.value) return;
  try {
    await deleteExtractApi(extractId);
    const [freshDetail] = await Promise.all([
      fetchGroupDetailApi(detailData.value.group.id),
      groupsStore.load(true),
    ]);
    detailData.value = freshDetail;
    toastStore.success('Sortie supprimée du groupe.');
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, 'Impossible de supprimer cette sortie.'));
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
        'Impossible de supprimer ce groupe car il contient des sorties (clôturez-le à la place).',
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
        <h1 class="text-2xl font-bold text-slate-900">Groupes de sorties</h1>
        <p class="mt-1 text-sm text-slate-500">
          Créez des enveloppes ou lots de dépenses (ex.
          <span class="font-mono">dep-dec-2026 [dépenses décembre 2026]</span>), suivez le montant
          alloué, le dépensé et le reste.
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
      empty-message="Aucun groupe de sorties pour le moment. Créez-en un ou importez un fichier JSON."
    >
      <table class="min-w-full divide-y divide-slate-200 text-left text-sm">
        <thead class="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th class="px-5 py-3.5">Nom</th>
            <th class="px-5 py-3.5">Date création</th>
            <th class="px-5 py-3.5">Statut / Clôture</th>
            <th class="px-5 py-3.5 text-right">Montant</th>
            <th class="px-5 py-3.5 text-right">Dépensé</th>
            <th class="px-5 py-3.5 text-right">Reste</th>
            <th class="px-5 py-3.5 text-right">Actions</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100 bg-white">
          <tr
            v-for="grp in visibleGroups"
            :key="grp.id"
            class="transition hover:bg-slate-50/70"
            :class="grp.isArchived ? 'opacity-65' : ''"
          >
            <td class="px-5 py-4">
              <button
                type="button"
                class="text-left font-semibold text-slate-900 hover:text-indigo-600"
                @click="openDetail(grp)"
              >
                {{ grp.name }}
              </button>
              <p class="text-xs text-slate-500">
                {{ grp.extractsCount }} sortie{{ grp.extractsCount > 1 ? 's' : '' }}
              </p>
            </td>
            <td class="whitespace-nowrap px-5 py-4 font-mono text-xs text-slate-600">
              {{ formatDateDisplay(grp.createdDate) }}
            </td>
            <td class="whitespace-nowrap px-5 py-4">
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
            <td class="whitespace-nowrap px-5 py-4 text-right font-semibold text-slate-900">
              <MoneyText :amount="grp.amount" />
            </td>
            <td class="whitespace-nowrap px-5 py-4 text-right font-semibold text-rose-700">
              <MoneyText :amount="grp.spentAmount" />
            </td>
            <td class="whitespace-nowrap px-5 py-4 text-right font-bold">
              <MoneyText :amount="grp.remainingAmount" colored />
            </td>
            <td class="whitespace-nowrap px-5 py-4 text-right">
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
      :title="editingItem ? 'Modifier le groupe' : 'Nouveau groupe de sorties'"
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
          <label for="grp-name" class="block text-sm font-medium text-slate-700">
            Nom du groupe
          </label>
          <input
            id="grp-name"
            v-model="formName"
            type="text"
            required
            maxlength="120"
            placeholder="Ex. dep-dec-2026 [dépenses décembre 2026]"
            class="mt-1 block w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
          />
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

        <div>
          <label for="grp-amount" class="block text-sm font-medium text-slate-700">
            Montant du groupe
          </label>
          <div class="mt-1">
            <MoneyInput id="grp-amount" v-model="formAmount" />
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

    <!-- Group Detail & Add Sortie Modal -->
    <Modal
      :open="detailOpen"
      :title="detailData ? detailData.group.name : 'Détails du groupe'"
      max-width-class="max-w-4xl"
      @close="detailOpen = false"
    >
      <div v-if="detailLoading" class="p-8 text-center text-sm text-slate-500">
        Chargement des détails...
      </div>

      <div v-else-if="detailData" class="space-y-5">
        <div class="grid gap-3 sm:grid-cols-3">
          <StatCard label="Montant alloué">
            <MoneyText :amount="detailData.group.amount" />
          </StatCard>
          <StatCard label="Total dépensé" variant="negative">
            <MoneyText :amount="detailData.group.spentAmount" class="text-rose-700" />
          </StatCard>
          <StatCard label="Reste" variant="highlight">
            <MoneyText :amount="detailData.group.remainingAmount" />
          </StatCard>
        </div>

        <!-- Add Sortie inside this Group (only when active) -->
        <form
          v-if="!detailData.group.isClosed"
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
          v-else
          class="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800"
        >
          Ce groupe est clôturé : réouvrez-le pour y ajouter de nouvelles sorties.
        </div>

        <!-- Extracts in this group -->
        <div class="max-h-72 overflow-y-auto rounded-xl border border-slate-200">
          <table class="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead class="sticky top-0 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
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
                    Retirer
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </Modal>

    <ConfirmDialog
      :open="deletingItem !== null"
      title="Supprimer le groupe"
      :message="
        deletingItem
          ? `Voulez-vous vraiment supprimer le groupe « ${deletingItem.name} » ? S'il contient des sorties, l'opération sera refusée (règle R6).`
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
