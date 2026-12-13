<script setup lang="ts">
import Modal from './Modal.vue';

withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    danger?: boolean;
    loading?: boolean;
  }>(),
  {
    confirmLabel: 'Confirmer',
    cancelLabel: 'Annuler',
    danger: false,
    loading: false,
  },
);

const emit = defineEmits<{
  (e: 'confirm'): void;
  (e: 'close'): void;
}>();
</script>

<template>
  <Modal :open="open" :title="title" max-width-class="max-w-md" @close="emit('close')">
    <p class="text-sm text-muted">{{ message }}</p>

    <div class="mt-6 flex items-center justify-end gap-3">
      <button
        type="button"
        class="rounded-control border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-text hover:bg-surface-2"
        :disabled="loading"
        @click="emit('close')"
      >
        {{ cancelLabel }}
      </button>
      <button
        type="button"
        class="rounded-control px-4 py-2 text-sm font-semibold text-white transition disabled:opacity-60"
        :class="danger ? 'bg-expense hover:bg-expense/90' : 'bg-primary hover:bg-primary-hover'"
        :disabled="loading"
        @click="emit('confirm')"
      >
        <span v-if="loading">Traitement...</span>
        <span v-else>{{ confirmLabel }}</span>
      </button>
    </div>
  </Modal>
</template>
