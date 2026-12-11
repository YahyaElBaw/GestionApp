<script setup lang="ts">
import { computed, ref } from 'vue';
import type { ImportPreviewRow } from '../api/imports.api';
import { formatDateDisplay } from '../utils/date';
import MoneyText from './MoneyText.vue';

const props = defineProps<{
  rows: ImportPreviewRow[];
}>();

const activeTab = ref<'entry' | 'extract'>('entry');

const entryRows = computed(() => props.rows.filter((r) => r.kind === 'entry'));
const extractRows = computed(() => props.rows.filter((r) => r.kind === 'extract'));

const displayedRows = computed(() =>
  activeTab.value === 'entry' ? entryRows.value : extractRows.value,
);

function rowStatusClasses(row: ImportPreviewRow): string {
  if (row.errors.length > 0) {
    return 'bg-rose-50 text-rose-900';
  }
  if (row.isDuplicate) {
    return 'bg-slate-100 text-slate-500';
  }
  return 'bg-emerald-50/50 text-slate-900';
}

function safeDateDisplay(iso: string | null): string {
  if (!iso) return '—';
  try {
    return formatDateDisplay(iso);
  } catch {
    return iso;
  }
}
</script>

<template>
  <div class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
    <!-- Tabs -->
    <div class="flex border-b border-slate-200 bg-slate-50 px-4 pt-3 gap-2">
      <button
        type="button"
        class="rounded-t-lg px-4 py-2 text-sm font-semibold transition"
        :class="
          activeTab === 'entry'
            ? 'border border-b-0 border-slate-200 bg-white text-emerald-700'
            : 'text-slate-600 hover:text-slate-900'
        "
        @click="activeTab = 'entry'"
      >
        Recettes -> Entrées ({{ entryRows.length }})
      </button>
      <button
        type="button"
        class="rounded-t-lg px-4 py-2 text-sm font-semibold transition"
        :class="
          activeTab === 'extract'
            ? 'border border-b-0 border-slate-200 bg-white text-rose-700'
            : 'text-slate-600 hover:text-slate-900'
        "
        @click="activeTab = 'extract'"
      >
        Dépenses -> Sorties ({{ extractRows.length }})
      </button>
    </div>

    <div v-if="displayedRows.length === 0" class="p-8 text-center text-sm text-slate-400">
      Aucune ligne dans cet onglet.
    </div>

    <div v-else class="overflow-x-auto max-h-[460px] overflow-y-auto">
      <table class="min-w-full divide-y divide-slate-200 text-left text-sm">
        <thead
          class="sticky top-0 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500"
        >
          <tr>
            <th class="px-4 py-3">#</th>
            <th class="px-4 py-3">Statut</th>
            <th class="px-4 py-3">Date</th>
            <th class="px-4 py-3">Description</th>
            <th v-if="activeTab === 'extract'" class="px-4 py-3">Catégorie</th>
            <th v-if="activeTab === 'extract'" class="px-4 py-3">Groupe</th>
            <th class="px-4 py-3 text-right">Montant</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          <tr
            v-for="row in displayedRows"
            :key="row.index"
            :class="rowStatusClasses(row)"
            :title="row.errors.join(' | ')"
          >
            <td class="px-4 py-3 font-mono text-xs text-slate-500">
              {{ row.index + 1 }}
            </td>
            <td class="px-4 py-3 whitespace-nowrap">
              <span
                v-if="row.errors.length > 0"
                class="inline-flex items-center rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800"
                :title="row.errors.join(' | ')"
              >
                Erreur : {{ row.errors[0] }}
              </span>
              <span
                v-else-if="row.isDuplicate"
                class="inline-flex items-center rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700"
              >
                Doublon
              </span>
              <span
                v-else
                class="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800"
              >
                Prêt
              </span>
            </td>
            <td class="whitespace-nowrap px-4 py-3 font-mono text-xs">
              {{ safeDateDisplay(row.normalized.date) }}
            </td>
            <td class="px-4 py-3">
              <span>{{ row.normalized.description }}</span>
              <span
                v-if="row.warnings.length > 0"
                class="ml-2 text-xs text-amber-700"
                :title="row.warnings.join(' | ')"
              >
                ({{ row.warnings[0] }})
              </span>
            </td>
            <td v-if="activeTab === 'extract'" class="px-4 py-3 text-xs">
              <span
                v-if="row.normalized.categoryName"
                :class="
                  row.normalized.matchedCategoryId
                    ? 'text-slate-700'
                    : 'font-semibold text-amber-700'
                "
              >
                {{ row.normalized.categoryName }}
                <template v-if="!row.normalized.matchedCategoryId"> (inconnue) </template>
              </span>
              <span v-else class="italic text-slate-400">Défaut</span>
            </td>
            <td v-if="activeTab === 'extract'" class="px-4 py-3 text-xs">
              <span
                v-if="row.normalized.groupName"
                :class="
                  row.normalized.matchedGroupId ? 'text-slate-700' : 'font-semibold text-amber-700'
                "
              >
                {{ row.normalized.groupName }}
                <template v-if="!row.normalized.matchedGroupId"> (inconnu) </template>
              </span>
              <span v-else class="italic text-slate-400">Défaut</span>
            </td>
            <td class="whitespace-nowrap px-4 py-3 text-right font-semibold">
              <MoneyText v-if="row.normalized.amount" :amount="row.normalized.amount" />
              <span v-else class="text-rose-600">—</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
