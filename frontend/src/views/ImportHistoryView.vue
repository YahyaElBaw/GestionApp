<script setup lang="ts">
import axios from 'axios';
import { computed, onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { extractApiErrorMessage } from '../api/http';
import {
  fetchImportsHistoryApi,
  rollbackImportApi,
  type EditedImportedRowSummary,
  type ImportBatchItem,
} from '../api/imports.api';
import ConfirmDialog from '../components/ConfirmDialog.vue';
import DataTable from '../components/DataTable.vue';
import Modal from '../components/Modal.vue';
import { useToastStore } from '../stores/toast';
import { formatDateDisplay } from '../utils/date';

const toastStore = useToastStore();

const items = ref<ImportBatchItem[]>([]);
const loading = ref(true);
const page = ref(1);
const limit = 20;

const paginatedItems = computed(() => {
  const start = (page.value - 1) * limit;
  return items.value.slice(start, start + limit);
});

// Normal rollback confirm
const rollbackTarget = ref<ImportBatchItem | null>(null);
const rollingBack = ref(false);

// Edited rows warning confirm (Rule R12)
const forceBatchId = ref<string | null>(null);
const editedRows = ref<EditedImportedRowSummary[]>([]);

async function loadHistory(): Promise<void> {
  loading.value = true;
  try {
    const res = await fetchImportsHistoryApi();
    items.value = res.items;
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, "Impossible de charger l'historique d'import."));
  } finally {
    loading.value = false;
  }
}

function statusBadge(status: ImportBatchItem['status']): {
  label: string;
  classes: string;
} {
  switch (status) {
    case 'committed':
      return { label: 'Importé', classes: 'bg-income-soft text-income' };
    case 'rolled_back':
      return { label: 'Annulé', classes: 'bg-slate-200 text-text' };
    default:
      return { label: status, classes: 'bg-warning-soft text-warning' };
  }
}

async function handleRollback(force = false): Promise<void> {
  const targetId = force ? forceBatchId.value : rollbackTarget.value?.id;
  if (!targetId) return;

  rollingBack.value = true;
  try {
    const res = await rollbackImportApi(targetId, force);
    rollbackTarget.value = null;
    forceBatchId.value = null;
    editedRows.value = [];
    toastStore.success(
      `Import annulé : ${res.rolledBackEntries} entrée(s) et ${res.rolledBackExtracts} sortie(s) supprimées.`,
    );
    await loadHistory();
  } catch (err: unknown) {
    if (axios.isAxiosError(err) && err.response?.status === 409) {
      const body = err.response.data as {
        requiresConfirmation?: boolean;
        editedRows?: EditedImportedRowSummary[];
      };
      if (body?.requiresConfirmation && Array.isArray(body.editedRows)) {
        rollbackTarget.value = null;
        forceBatchId.value = targetId;
        editedRows.value = body.editedRows;
        return;
      }
    }
    toastStore.error(extractApiErrorMessage(err, "Impossible d'annuler cet import."));
  } finally {
    rollingBack.value = false;
  }
}

onMounted(() => {
  void loadHistory();
});
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 class="text-2xl font-bold text-text">Historique d'import</h1>
        <p class="mt-1 text-sm text-muted">
          Consultez les lots importés et annulez un import complet si nécessaire (règle R12).
        </p>
      </div>
      <RouterLink
        to="/import"
        class="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-hover"
      >
        + Nouvel import JSON
      </RouterLink>
    </div>

    <DataTable
      :loading="loading"
      :empty="items.length === 0"
      :total="items.length"
      :page="page"
      :limit="limit"
      paginated
      empty-message="Aucun import validé pour le moment."
      @page-change="page = $event"
    >
      <table class="min-w-full divide-y divide-border text-left text-sm">
        <thead class="bg-surface-2 text-xs font-semibold uppercase tracking-wide text-muted">
          <tr>
            <th class="px-6 py-3.5">Date</th>
            <th class="px-6 py-3.5">Fichier</th>
            <th class="px-6 py-3.5">Source</th>
            <th class="px-6 py-3.5">Lignes importées</th>
            <th class="px-6 py-3.5">Statut</th>
            <th class="px-6 py-3.5 text-right">Actions</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border bg-surface">
          <tr v-for="batch in paginatedItems" :key="batch.id">
            <td class="whitespace-nowrap px-6 py-4 font-mono text-xs text-muted">
              {{ batch.createdAt ? formatDateDisplay(batch.createdAt) : '—' }}
            </td>
            <td class="px-6 py-4 font-medium text-text">
              {{ batch.fileName }}
            </td>
            <td class="px-6 py-4 text-muted">
              {{ batch.sourceLabel || '—' }}
            </td>
            <td class="px-6 py-4 text-text">
              {{ batch.stats.imported }} ({{ batch.stats.entries }} E /
              {{ batch.stats.extracts }} S)
            </td>
            <td class="px-6 py-4">
              <span
                class="inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold"
                :class="statusBadge(batch.status).classes"
              >
                {{ statusBadge(batch.status).label }}
              </span>
            </td>
            <td class="px-6 py-4 text-right">
              <button
                v-if="batch.status === 'committed'"
                type="button"
                class="rounded-lg border border-expense/30 px-3 py-1.5 text-xs font-semibold text-expense hover:bg-expense-soft"
                @click="rollbackTarget = batch"
              >
                Annuler l'import
              </button>
              <span v-else class="text-xs text-subtle">Annulé</span>
            </td>
          </tr>
        </tbody>
      </table>
    </DataTable>

    <ConfirmDialog
      :open="rollbackTarget !== null"
      title="Annuler l'import"
      :message="
        rollbackTarget
          ? `Voulez-vous vraiment annuler l'import « ${rollbackTarget.fileName} » ? Toutes les entrées et sorties créées par ce lot seront supprimées.`
          : ''
      "
      confirm-label="Annuler l'import"
      danger
      :loading="rollingBack"
      @confirm="handleRollback(false)"
      @close="rollbackTarget = null"
    />

    <!-- Rule R12 Edited Rows Confirmation Modal -->
    <Modal
      :open="forceBatchId !== null"
      title="Lignes modifiées détectées"
      @close="forceBatchId = null"
    >
      <div class="space-y-4">
        <p class="text-sm text-muted">
          Les lignes suivantes ont été modifiées manuellement après leur importation. Voulez-vous
          tout de même forcer l'annulation complète ?
        </p>

        <div class="max-h-52 overflow-y-auto rounded-lg border border-border">
          <table class="min-w-full divide-y divide-border text-left text-xs">
            <thead class="bg-surface-2 font-semibold text-muted">
              <tr>
                <th class="px-3 py-2">Type</th>
                <th class="px-3 py-2">Date</th>
                <th class="px-3 py-2">Description</th>
                <th class="px-3 py-2 text-right">Montant</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              <tr v-for="r in editedRows" :key="r.id">
                <td class="px-3 py-2">
                  {{ r.kind === 'entry' ? 'Entrée' : 'Sortie' }}
                </td>
                <td class="px-3 py-2 font-mono">
                  {{ formatDateDisplay(r.date) }}
                </td>
                <td class="px-3 py-2">{{ r.description }}</td>
                <td class="px-3 py-2 text-right font-mono">{{ r.amount }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="flex justify-end gap-3">
          <button
            type="button"
            class="rounded-lg border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-text hover:bg-surface-2"
            :disabled="rollingBack"
            @click="forceBatchId = null"
          >
            Fermer
          </button>
          <button
            type="button"
            class="rounded-lg bg-expense px-4 py-2 text-sm font-semibold text-white hover:bg-expense/90 disabled:opacity-60"
            :disabled="rollingBack"
            @click="handleRollback(true)"
          >
            {{ rollingBack ? 'Annulation...' : 'Forcer l’annulation' }}
          </button>
        </div>
      </div>
    </Modal>
  </div>
</template>
