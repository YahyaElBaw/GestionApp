<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type { CategoryItem } from '../api/categories.api';
import { extractApiErrorMessage } from '../api/http';
import ConfirmDialog from '../components/ConfirmDialog.vue';
import DataTable from '../components/DataTable.vue';
import Modal from '../components/Modal.vue';
import { useAuthStore } from '../stores/auth';
import { useCategoriesStore } from '../stores/categories';
import { useToastStore } from '../stores/toast';

const PRESET_COLORS = [
  '#6366f1',
  '#10b981',
  '#f59e0b',
  '#3b82f6',
  '#06b6d4',
  '#8b5cf6',
  '#f97316',
  '#ec4899',
  '#ef4444',
  '#64748b',
];

const categoriesStore = useCategoriesStore();
const authStore = useAuthStore();
const isAdmin = computed(() => authStore.user?.role === 'admin');
const toastStore = useToastStore();

const showArchived = ref(true);

const visibleCategories = computed(() =>
  showArchived.value ? categoriesStore.items : categoriesStore.items.filter((c) => !c.isArchived),
);

// Create / Edit modal state
const modalOpen = ref(false);
const editingItem = ref<CategoryItem | null>(null);
const formName = ref('');
const formColor = ref('#6366f1');
const formError = ref<string | null>(null);
const saving = ref(false);

// Delete state
const deletingItem = ref<CategoryItem | null>(null);
const deleting = ref(false);

onMounted(async () => {
  try {
    await categoriesStore.load(true);
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, 'Impossible de charger les catégories.'));
  }
});

function openCreate(): void {
  editingItem.value = null;
  formName.value = '';
  formColor.value = '#6366f1';
  formError.value = null;
  modalOpen.value = true;
}

function openEdit(item: CategoryItem): void {
  editingItem.value = item;
  formName.value = item.name;
  formColor.value = item.color;
  formError.value = null;
  modalOpen.value = true;
}

async function handleSave(): Promise<void> {
  formError.value = null;
  const name = formName.value.trim();
  if (!name) {
    formError.value = 'Le nom de la catégorie est obligatoire.';
    return;
  }

  saving.value = true;
  try {
    if (editingItem.value) {
      await categoriesStore.update(editingItem.value.id, {
        name,
        color: formColor.value,
      });
      toastStore.success('Catégorie mise à jour.');
    } else {
      await categoriesStore.create({
        name,
        color: formColor.value,
      });
      toastStore.success('Catégorie créée.');
    }
    modalOpen.value = false;
  } catch (err: unknown) {
    formError.value = extractApiErrorMessage(err, "Impossible d'enregistrer la catégorie.");
  } finally {
    saving.value = false;
  }
}

async function toggleArchive(item: CategoryItem): Promise<void> {
  try {
    const nextState = !item.isArchived;
    await categoriesStore.setArchived(item.id, nextState);
    toastStore.success(nextState ? 'Catégorie archivée.' : 'Catégorie réactivée.');
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, 'Impossible de modifier le statut.'));
  }
}

async function handleDelete(): Promise<void> {
  if (!deletingItem.value) return;
  deleting.value = true;
  try {
    await categoriesStore.remove(deletingItem.value.id);
    toastStore.success('Catégorie supprimée.');
    deletingItem.value = null;
  } catch (err: unknown) {
    toastStore.error(
      extractApiErrorMessage(
        err,
        'Impossible de supprimer cette catégorie. Archivez-la si elle est utilisée.',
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
        <h1 class="text-2xl font-bold text-text">Catégories</h1>
        <p class="mt-1 text-sm text-muted">
          Classez vos sorties par catégorie. Les catégories utilisées par des sorties peuvent être
          archivées (règle R6).
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <label class="inline-flex items-center gap-2 text-sm text-muted cursor-pointer">
          <input
            v-model="showArchived"
            type="checkbox"
            class="h-4 w-4 rounded border-border-strong text-text focus:ring-slate-900"
          />
          <span>Afficher les archivées</span>
        </label>
        <button
          type="button"
          class="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-card hover:bg-primary-hover"
          @click="openCreate"
        >
          + Nouvelle catégorie
        </button>
      </div>
    </div>

    <DataTable
      :loading="categoriesStore.loading"
      :empty="visibleCategories.length === 0"
      empty-message="Aucune catégorie trouvée."
    >
      <table class="min-w-full divide-y divide-border text-left text-sm">
        <thead class="bg-surface-2 text-xs font-semibold uppercase tracking-wide text-muted">
          <tr>
            <th class="px-6 py-3.5">Couleur</th>
            <th class="px-6 py-3.5">Nom</th>
            <th class="px-6 py-3.5">Statut</th>
            <th v-if="isAdmin" class="px-6 py-3.5 text-right">Actions</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border bg-surface">
          <tr
            v-for="cat in visibleCategories"
            :key="cat.id"
            class="transition hover:bg-surface-2/60"
            :class="cat.isArchived ? 'opacity-65' : ''"
          >
            <td class="px-6 py-4">
              <span
                class="inline-block h-5 w-5 rounded-full border border-border shadow-inner"
                :style="{ backgroundColor: cat.color }"
              />
            </td>
            <td class="px-6 py-4 font-medium text-text">
              {{ cat.name }}
            </td>
            <td class="px-6 py-4">
              <span
                class="inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold"
                :class="
                  cat.isArchived ? 'bg-warning-soft text-warning' : 'bg-income-soft text-income'
                "
              >
                {{ cat.isArchived ? 'Archivé' : 'Actif' }}
              </span>
            </td>
            <td v-if="isAdmin" class="px-6 py-4 text-right">
              <div class="inline-flex items-center gap-2">
                <button
                  type="button"
                  class="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-text hover:bg-surface-2"
                  @click="openEdit(cat)"
                >
                  Modifier
                </button>
                <button
                  type="button"
                  class="rounded-lg border border-warning/30 px-3 py-1.5 text-xs font-semibold text-warning hover:bg-warning-soft"
                  @click="toggleArchive(cat)"
                >
                  {{ cat.isArchived ? 'Réactiver' : 'Archiver' }}
                </button>
                <button
                  type="button"
                  class="rounded-lg border border-expense/30 px-3 py-1.5 text-xs font-semibold text-expense hover:bg-expense-soft"
                  @click="deletingItem = cat"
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
      :title="editingItem ? 'Modifier la catégorie' : 'Nouvelle catégorie'"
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
          <label for="cat-name" class="block text-sm font-medium text-text">
            Nom de la catégorie
          </label>
          <input
            id="cat-name"
            v-model="formName"
            type="text"
            required
            maxlength="80"
            placeholder="Ex. Fournitures"
            class="mt-1 block w-full rounded-lg border border-border-strong px-3.5 py-2 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>

        <div>
          <label class="block text-sm font-medium text-text">Couleur</label>
          <div class="mt-2 flex flex-wrap items-center gap-2">
            <button
              v-for="preset in PRESET_COLORS"
              :key="preset"
              type="button"
              class="h-7 w-7 rounded-full border-2 transition"
              :class="
                formColor.toLowerCase() === preset.toLowerCase()
                  ? 'border-slate-900 scale-110'
                  : 'border-transparent'
              "
              :style="{ backgroundColor: preset }"
              @click="formColor = preset"
            />
            <label
              class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-2 py-1 text-xs font-mono text-text hover:border-primary/50"
              title="Couleur personnalisée"
            >
              <input
                v-model="formColor"
                type="color"
                aria-label="Couleur personnalisée"
                class="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
              />
              <span class="uppercase">{{ formColor }}</span>
            </label>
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
            class="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
            :disabled="saving"
          >
            {{ saving ? 'Enregistrement...' : editingItem ? 'Enregistrer' : 'Créer' }}
          </button>
        </div>
      </form>
    </Modal>

    <ConfirmDialog
      :open="deletingItem !== null"
      title="Supprimer la catégorie"
      :message="
        deletingItem
          ? `Voulez-vous vraiment supprimer la catégorie « ${deletingItem.name} » ? Si elle est utilisée par une sortie, l'opération sera refusée (règle R6).`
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
