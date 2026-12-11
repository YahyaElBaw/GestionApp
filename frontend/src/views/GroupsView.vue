<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type { GroupItem } from '../api/groups.api';
import { extractApiErrorMessage } from '../api/http';
import ConfirmDialog from '../components/ConfirmDialog.vue';
import DataTable from '../components/DataTable.vue';
import Modal from '../components/Modal.vue';
import { useGroupsStore } from '../stores/groups';
import { useToastStore } from '../stores/toast';

const groupsStore = useGroupsStore();
const toastStore = useToastStore();

const showArchived = ref(true);

const visibleGroups = computed(() =>
  showArchived.value ? groupsStore.items : groupsStore.items.filter((g) => !g.isArchived),
);

const modalOpen = ref(false);
const editingItem = ref<GroupItem | null>(null);
const formName = ref('');
const formError = ref<string | null>(null);
const saving = ref(false);

const deletingItem = ref<GroupItem | null>(null);
const deleting = ref(false);

onMounted(async () => {
  try {
    await groupsStore.load(true);
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, 'Impossible de charger les groupes.'));
  }
});

function openCreate(): void {
  editingItem.value = null;
  formName.value = '';
  formError.value = null;
  modalOpen.value = true;
}

function openEdit(item: GroupItem): void {
  editingItem.value = item;
  formName.value = item.name;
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

  saving.value = true;
  try {
    if (editingItem.value) {
      await groupsStore.update(editingItem.value.id, { name });
      toastStore.success('Groupe mis à jour.');
    } else {
      await groupsStore.create({ name });
      toastStore.success('Groupe créé.');
    }
    modalOpen.value = false;
  } catch (err: unknown) {
    formError.value = extractApiErrorMessage(err, "Impossible d'enregistrer le groupe.");
  } finally {
    saving.value = false;
  }
}

async function toggleArchive(item: GroupItem): Promise<void> {
  try {
    const nextState = !item.isArchived;
    await groupsStore.setArchived(item.id, nextState);
    toastStore.success(nextState ? 'Groupe archivé.' : 'Groupe réactivé.');
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, 'Impossible de modifier le statut.'));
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
        "Impossible de supprimer ce groupe. Archivez-le s'il est utilisé.",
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
          Regroupez vos sorties par nature de charge (indépendant des catégories).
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
      empty-message="Aucun groupe trouvé."
    >
      <table class="min-w-full divide-y divide-slate-200 text-left text-sm">
        <thead class="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th class="px-6 py-3.5">Nom</th>
            <th class="px-6 py-3.5">Statut</th>
            <th class="px-6 py-3.5 text-right">Actions</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100 bg-white">
          <tr
            v-for="grp in visibleGroups"
            :key="grp.id"
            class="transition hover:bg-slate-50/70"
            :class="grp.isArchived ? 'opacity-65' : ''"
          >
            <td class="px-6 py-4 font-medium text-slate-900">{{ grp.name }}</td>
            <td class="px-6 py-4">
              <span
                class="inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold"
                :class="
                  grp.isArchived ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                "
              >
                {{ grp.isArchived ? 'Archivé' : 'Actif' }}
              </span>
            </td>
            <td class="px-6 py-4 text-right">
              <div class="inline-flex items-center gap-2">
                <button
                  type="button"
                  class="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  @click="openEdit(grp)"
                >
                  Modifier
                </button>
                <button
                  type="button"
                  class="rounded-lg border border-amber-200 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-50"
                  @click="toggleArchive(grp)"
                >
                  {{ grp.isArchived ? 'Réactiver' : 'Archiver' }}
                </button>
                <button
                  type="button"
                  class="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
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

        <div>
          <label for="grp-name" class="block text-sm font-medium text-slate-700">
            Nom du groupe
          </label>
          <input
            id="grp-name"
            v-model="formName"
            type="text"
            required
            maxlength="80"
            placeholder="Ex. Charges fixes"
            class="mt-1 block w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
          />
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

    <ConfirmDialog
      :open="deletingItem !== null"
      title="Supprimer le groupe"
      :message="
        deletingItem
          ? `Voulez-vous vraiment supprimer le groupe « ${deletingItem.name} » ? S'il est utilisé par une sortie, l'opération sera refusée (règle R6).`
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
