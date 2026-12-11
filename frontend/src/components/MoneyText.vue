<script setup lang="ts">
import { computed } from 'vue';
import { useSettingsStore } from '../stores/settings';
import { formatTND, toMillimes } from '../utils/money';

const props = withDefaults(
  defineProps<{
    amount: string | number;
    currency?: string;
    colored?: boolean;
  }>(),
  {
    currency: undefined,
    colored: false,
  },
);

const settingsStore = useSettingsStore();

const millimes = computed(() => {
  if (typeof props.amount === 'number') {
    return props.amount;
  }
  try {
    return toMillimes(props.amount);
  } catch {
    return 0;
  }
});

const formatted = computed(() =>
  formatTND(millimes.value, props.currency ?? settingsStore.currency),
);

const colorClass = computed(() => {
  if (!props.colored) return '';
  if (millimes.value > 0) return 'text-emerald-700';
  if (millimes.value < 0) return 'text-rose-700';
  return 'text-slate-700';
});
</script>

<template>
  <span class="font-mono tabular-nums" :class="colorClass">{{ formatted }}</span>
</template>
