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
    <p class="text-sm text-slate-600">{{ message }}</p>

    <div class="mt-6 flex items-center justify-end gap-3">
      <button
        type="button"
        class="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        :disabled="loading"
        @click="emit('close')"
      >
        {{ cancelLabel }}
      </button>
      <button
        type="button"
        class="rounded-lg px-4 py-2 text-sm font-semibold text-white transition disabled:opacity-60"
        :class="danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-slate-900 hover:bg-slate-800'"
        :disabled="loading"
        @click="emit('confirm')"
      >
        <span v-if="loading">Traitement...</span>
        <span v-else>{{ confirmLabel }}</span>
      </button>
    </div>
  </Modal>
</template>
