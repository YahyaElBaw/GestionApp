<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import type { GroupItem, GroupScope } from '../api/groups.api';
import { extractApiErrorMessage } from '../api/http';
import ConfirmDialog from '../components/ConfirmDialog.vue';
import DataTable from '../components/DataTable.vue';
import Modal from '../components/Modal.vue';
import MoneyInput from '../components/MoneyInput.vue';
import MoneyText from '../components/MoneyText.vue';
import { useAuthStore } from '../stores/auth';
import { useGroupsStore } from '../stores/groups';
import { useToastStore } from '../stores/toast';
import { formatDateDisplay, todayIsoDate } from '../utils/date';
import { toMillimes } from '../utils/money';

const router = useRouter();
const groupsStore = useGroupsStore();
const authStore = useAuthStore();
const isAdmin = computed(() => authStore.user?.role === 'admin');
const toastStore = useToastStore();

const showArchived = ref(false);
const page = ref(1);
const limit = 20;

const visibleGroups = computed(() =>
  showArchived.value ? groupsStore.items : groupsStore.items.filter((g) => !g.isArchived),
);

const paginatedGroups = computed(() => {
  const start = (page.value - 1) * limit;
  return visibleGroups.value.slice(start, start + limit);
});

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
    await groupsStore.load(true);
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, 'Impossible de charger les groupes.'));
  }
});

function goToDetail(item: GroupItem): void {
  void router.push({ name: 'group-detail', params: { id: item.id } });
}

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
        <h1 class="text-2xl font-extrabold tracking-tight text-text">Groupes</h1>
        <p class="mt-1 text-sm text-muted">
          Cliquez sur une ligne pour ouvrir la page complète du groupe, consulter ses opérations et
          ajouter des entrées ou sorties.
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <label class="inline-flex items-center gap-2 text-sm text-muted cursor-pointer">
          <input
            v-model="showArchived"
            type="checkbox"
            class="h-4 w-4 rounded border-border-strong text-text focus:ring-slate-900"
          />
          <span>Afficher les archivés</span>
        </label>
        <button
          type="button"
          class="rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-card hover:bg-primary-hover"
          @click="openCreate"
        >
          + Nouveau groupe
        </button>
      </div>
    </div>

    <DataTable
      :loading="groupsStore.loading"
      :empty="visibleGroups.length === 0"
      :total="visibleGroups.length"
      :page="page"
      :limit="limit"
      paginated
      empty-message="Aucun groupe pour le moment. Créez-en un ou importez un fichier JSON."
      @page-change="page = $event"
    >
      <table class="min-w-full divide-y divide-border text-left text-sm">
        <thead class="bg-surface-2 text-xs font-semibold uppercase tracking-wide text-muted">
          <tr>
            <th class="px-5 py-3.5">Réf.</th>
            <th class="px-5 py-3.5">Nom &amp; Description</th>
            <th class="px-5 py-3.5">Date création</th>
            <th class="px-5 py-3.5">Statut</th>
            <th class="px-5 py-3.5 text-right">Montant</th>
            <th class="px-5 py-3.5 text-right">Sorties</th>
            <th class="px-5 py-3.5 text-right">Reste</th>
            <th v-if="isAdmin" class="px-5 py-3.5 text-right">Actions</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border bg-surface">
          <tr
            v-for="grp in paginatedGroups"
            :key="grp.id"
            class="cursor-pointer transition hover:bg-surface-2/90"
            :class="grp.isArchived ? 'opacity-65' : ''"
            @click="goToDetail(grp)"
          >
            <td class="whitespace-nowrap px-5 py-4">
              <span
                class="inline-flex rounded-lg bg-surface-2 px-2.5 py-1 font-mono text-xs font-semibold text-text"
              >
                {{ grp.ref }}
              </span>
            </td>
            <td class="px-5 py-4">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-semibold text-text">
                  {{ grp.name }}
                </span>
                <span
                  class="rounded-full bg-primary-soft px-2 py-0.5 text-[10px] font-semibold text-primary"
                >
                  {{ scopeLabel(grp.scope) }}
                </span>
              </div>
              <p v-if="grp.description" class="mt-0.5 text-xs text-muted line-clamp-1">
                {{ grp.description }}
              </p>
              <p class="mt-0.5 text-[11px] text-subtle">
                {{ grp.extractsCount }} sortie(s)
                <template v-if="grp.entriesCount > 0">
                  · {{ grp.entriesCount }} entrée(s)
                </template>
              </p>
            </td>
            <td class="whitespace-nowrap px-5 py-4 font-mono text-xs text-muted">
              {{ formatDateDisplay(grp.createdDate) }}
            </td>
            <td class="whitespace-nowrap px-5 py-4">
              <span
                v-if="!grp.isClosed"
                class="inline-flex rounded-full bg-income-soft px-2.5 py-0.5 text-xs font-semibold text-income"
              >
                Actif
              </span>
              <span
                v-else
                class="inline-flex rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-text"
              >
                Clôturé ({{ grp.closedAt ? formatDateDisplay(grp.closedAt) : '' }})
              </span>
            </td>
            <td class="whitespace-nowrap px-5 py-4 text-right font-semibold text-text">
              <MoneyText :amount="grp.amount" />
              <div v-if="grp.entriesCount > 0" class="text-[11px] text-income">
                + <MoneyText :amount="grp.entriesAmount" />
              </div>
            </td>
            <td class="whitespace-nowrap px-5 py-4 text-right font-semibold text-expense">
              <MoneyText :amount="grp.spentAmount" />
            </td>
            <td class="whitespace-nowrap px-5 py-4 text-right font-bold">
              <MoneyText :amount="grp.remainingAmount" colored />
            </td>
            <td v-if="isAdmin" class="whitespace-nowrap px-5 py-4 text-right" @click.stop>
              <div class="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  class="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-semibold text-text hover:bg-surface-2"
                  @click="openEdit(grp)"
                >
                  Modifier
                </button>
                <button
                  type="button"
                  class="rounded-lg border border-warning/30 bg-surface px-2.5 py-1.5 text-xs font-semibold text-warning hover:bg-warning-soft"
                  @click="toggleClosed(grp)"
                >
                  {{ grp.isClosed ? 'Réouvrir' : 'Clôturer' }}
                </button>
                <button
                  type="button"
                  class="rounded-lg border border-expense/30 bg-surface px-2.5 py-1.5 text-xs font-semibold text-expense hover:bg-expense-soft"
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
          class="rounded-lg border border-expense/30 bg-expense-soft px-4 py-3 text-sm text-expense"
        >
          {{ formError }}
        </div>

        <div
          v-if="editingItem"
          class="flex items-center justify-between rounded-xl bg-surface-2 px-3.5 py-2.5 text-xs"
        >
          <span class="font-medium text-muted">Référence (générée automatiquement)</span>
          <span class="font-mono font-bold text-text">{{ editingItem.ref }}</span>
        </div>

        <div>
          <label for="grp-name" class="block text-sm font-medium text-text"> Nom du groupe </label>
          <input
            id="grp-name"
            v-model="formName"
            type="text"
            required
            maxlength="120"
            placeholder="Ex. Dépenses décembre 2026"
            class="mt-1 block w-full rounded-xl border border-border-strong px-3.5 py-2 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>

        <div>
          <label for="grp-desc" class="block text-sm font-medium text-text">
            Description (optionnel)
          </label>
          <textarea
            id="grp-desc"
            v-model="formDescription"
            rows="2"
            maxlength="500"
            placeholder="Ex. Charges et dépenses du mois..."
            class="mt-1 block w-full rounded-xl border border-border-strong px-3.5 py-2 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label for="grp-scope" class="block text-sm font-medium text-text">
              Type de groupe
            </label>
            <select
              id="grp-scope"
              v-model="formScope"
              class="mt-1 block w-full rounded-xl border border-border-strong bg-surface px-3.5 py-2 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="extract">Sorties uniquement (défaut)</option>
              <option value="entry">Entrées uniquement</option>
              <option value="both">Entrées &amp; Sorties</option>
            </select>
          </div>

          <div>
            <label for="grp-amount" class="block text-sm font-medium text-text">
              Montant initial du groupe
            </label>
            <div class="mt-1">
              <MoneyInput id="grp-amount" v-model="formAmount" />
            </div>
          </div>
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label for="grp-created" class="block text-sm font-medium text-text">
              Date de création
            </label>
            <input
              id="grp-created"
              v-model="formCreatedDate"
              type="date"
              required
              class="mt-1 block w-full rounded-xl border border-border-strong px-3.5 py-2 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <div>
            <label for="grp-closed" class="block text-sm font-medium text-text">
              Date de clôture (vide = Actif)
            </label>
            <input
              id="grp-closed"
              v-model="formClosedAt"
              type="date"
              class="mt-1 block w-full rounded-xl border border-border-strong px-3.5 py-2 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
        </div>

        <div class="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            class="rounded-xl border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-text hover:bg-surface-2"
            :disabled="saving"
            @click="modalOpen = false"
          >
            Annuler
          </button>
          <button
            type="submit"
            class="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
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
