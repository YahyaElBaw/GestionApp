<script setup lang="ts">
import { ChevronLeft, ChevronRight } from 'lucide-vue-next';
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
  <div class="overflow-hidden rounded-card border border-border bg-surface shadow-card">
    <div
      v-if="loading"
      class="flex flex-col items-center justify-center gap-2 p-12 text-sm text-muted"
    >
      <div
        class="h-6 w-6 animate-spin rounded-full border-2 border-border-strong border-t-primary"
      />
      <span>Chargement en cours...</span>
    </div>

    <div v-else-if="empty" class="p-12 text-center text-sm text-muted">
      {{ emptyMessage }}
    </div>

    <div v-else class="overflow-x-auto">
      <slot />
    </div>

    <div
      v-if="paginated && !loading && total > 0"
      class="flex flex-col gap-2 border-t border-border bg-surface-2/60 px-6 py-3.5 text-xs text-muted sm:flex-row sm:items-center sm:justify-between"
    >
      <span>
        Page <strong class="text-text">{{ page }}</strong> sur
        <strong class="text-text">{{ totalPages }}</strong> — Total :
        <strong class="text-text">{{ total }}</strong> ligne{{ total > 1 ? 's' : '' }}
      </span>
      <div class="flex items-center gap-2">
        <button
          type="button"
          class="inline-flex items-center gap-1 rounded-control border border-border-strong bg-surface px-3 py-1.5 font-medium text-text shadow-card hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40"
          :disabled="page <= 1"
          @click="emit('page-change', page - 1)"
        >
          <ChevronLeft :size="14" :stroke-width="1.75" />
          Précédent
        </button>
        <button
          type="button"
          class="inline-flex items-center gap-1 rounded-control border border-border-strong bg-surface px-3 py-1.5 font-medium text-text shadow-card hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40"
          :disabled="page >= totalPages"
          @click="emit('page-change', page + 1)"
        >
          Suivant
          <ChevronRight :size="14" :stroke-width="1.75" />
        </button>
      </div>
    </div>
  </div>
</template>
