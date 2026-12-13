<script setup lang="ts">
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-vue-next';
import { useToastStore, type ToastType } from '../stores/toast';

const toastStore = useToastStore();

function badgeClasses(type: ToastType): string {
  switch (type) {
    case 'success':
      return 'border-income/30 bg-income-soft text-income';
    case 'error':
      return 'border-expense/30 bg-expense-soft text-expense';
    default:
      return 'border-border bg-surface text-text';
  }
}
</script>

<template>
  <div
    class="pointer-events-none fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2"
    aria-live="polite"
  >
    <TransitionGroup name="slide-up">
      <div
        v-for="item in toastStore.items"
        :key="item.id"
        class="pointer-events-auto flex items-center justify-between gap-3 rounded-card border px-4 py-3 text-sm shadow-popover backdrop-blur-md"
        :class="badgeClasses(item.type)"
        role="status"
      >
        <div class="flex items-center gap-2.5">
          <CheckCircle2
            v-if="item.type === 'success'"
            :size="18"
            :stroke-width="1.75"
            class="shrink-0"
          />
          <AlertCircle
            v-else-if="item.type === 'error'"
            :size="18"
            :stroke-width="1.75"
            class="shrink-0"
          />
          <Info v-else :size="18" :stroke-width="1.75" class="shrink-0" />
          <span class="font-medium">{{ item.message }}</span>
        </div>
        <button
          type="button"
          class="rounded-control p-1 opacity-70 hover:opacity-100"
          aria-label="Fermer la notification"
          @click="toastStore.remove(item.id)"
        >
          <X :size="15" :stroke-width="1.75" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>
