<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue';

const props = withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    maxWidthClass?: string;
  }>(),
  {
    maxWidthClass: 'max-w-lg',
  },
);

const emit = defineEmits<{
  (e: 'close'): void;
}>();

function handleKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && props.open) {
    emit('close');
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div class="fixed inset-0 bg-slate-900/50 transition-opacity" @click="emit('close')" />

      <div
        class="relative z-10 w-full rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
        :class="maxWidthClass"
      >
        <div class="flex items-center justify-between border-b border-slate-100 pb-4">
          <h3 class="text-lg font-bold text-slate-900">{{ title }}</h3>
          <button
            type="button"
            class="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label="Fermer"
            @click="emit('close')"
          >
            ✕
          </button>
        </div>

        <div class="mt-4">
          <slot />
        </div>
      </div>
    </div>
  </Teleport>
</template>
