<script setup lang="ts">
import { useToastStore, type ToastType } from '../stores/toast';

const toastStore = useToastStore();

function badgeClasses(type: ToastType): string {
  switch (type) {
    case 'success':
      return 'border-emerald-200 bg-emerald-50/95 text-emerald-900';
    case 'error':
      return 'border-rose-200 bg-rose-50/95 text-rose-900';
    default:
      return 'border-slate-200 bg-white/95 text-slate-900';
  }
}
</script>

<template>
  <div
    class="pointer-events-none fixed right-4 top-4 z-50 flex w-full max-w-sm flex-col gap-2"
    aria-live="polite"
  >
    <TransitionGroup
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="translate-x-4 opacity-0"
      enter-to-class="translate-x-0 opacity-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="translate-x-0 opacity-100"
      leave-to-class="translate-x-4 opacity-0"
    >
      <div
        v-for="item in toastStore.items"
        :key="item.id"
        class="pointer-events-auto flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm shadow-lg backdrop-blur-md"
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
    </TransitionGroup>
  </div>
</template>
