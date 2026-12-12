<script setup lang="ts">
import { computed } from 'vue';

const props = withDefaults(
  defineProps<{
    loading?: boolean;
    empty?: boolean;
    emptyMessage?: string;
    total?: number;
    page?: number;
    limit?: number;
    paginated?: boolean;
  }>(),
  {
    loading: false,
    empty: false,
    emptyMessage: 'Aucune donnée à afficher.',
    total: 0,
    page: 1,
    limit: 20,
    paginated: false,
  },
);

const emit = defineEmits<{
  (e: 'page-change', nextPage: number): void;
}>();

const totalPages = computed(() => Math.max(1, Math.ceil(props.total / Math.max(1, props.limit))));
</script>

<template>
  <div class="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
    <div
      v-if="loading"
      class="flex flex-col items-center justify-center gap-2 p-12 text-sm text-slate-500"
    >
      <div class="h-6 w-6 animate-spin rounded-full border-2 border-slate-300 border-t-slate-900" />
      <span>Chargement en cours...</span>
    </div>

    <div v-else-if="empty" class="p-12 text-center text-sm text-slate-500">
      {{ emptyMessage }}
    </div>

    <div v-else class="overflow-x-auto">
      <slot />
    </div>

    <div
      v-if="paginated && !loading && total > 0"
      class="flex flex-col gap-2 border-t border-slate-100 bg-slate-50/60 px-6 py-3.5 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between"
    >
      <span>
        Page <strong>{{ page }}</strong> sur <strong>{{ totalPages }}</strong> — Total :
        <strong>{{ total }}</strong> ligne{{ total > 1 ? 's' : '' }}
      </span>
      <div class="flex items-center gap-2">
        <button
          type="button"
          class="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          :disabled="page <= 1"
          @click="emit('page-change', page - 1)"
        >
          Précédent
        </button>
        <button
          type="button"
          class="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          :disabled="page >= totalPages"
          @click="emit('page-change', page + 1)"
        >
          Suivant
        </button>
      </div>
    </div>
  </div>
</template>
