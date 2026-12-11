<script setup lang="ts">
import { useToastStore, type ToastType } from '../stores/toast';

const toastStore = useToastStore();

function badgeClasses(type: ToastType): string {
  switch (type) {
    case 'success':
      return 'border-emerald-200 bg-emerald-50 text-emerald-900';
    case 'error':
      return 'border-rose-200 bg-rose-50 text-rose-900';
    default:
      return 'border-slate-200 bg-white text-slate-900';
  }
}
</script>

<template>
  <div
    class="pointer-events-none fixed right-4 top-4 z-50 flex w-full max-w-sm flex-col gap-2"
    aria-live="polite"
  >
    <div
      v-for="item in toastStore.items"
      :key="item.id"
      class="pointer-events-auto flex items-start justify-between gap-3 rounded-lg border px-4 py-3 text-sm shadow-md transition"
      :class="badgeClasses(item.type)"
      role="status"
    >
      <span class="font-medium">{{ item.message }}</span>
      <button
        type="button"
        class="text-xs font-semibold opacity-60 hover:opacity-100"
        aria-label="Fermer la notification"
        @click="toastStore.remove(item.id)"
      >
        ✕
      </button>
    </div>
  </div>
</template>
