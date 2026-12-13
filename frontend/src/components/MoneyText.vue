<script setup lang="ts">
import { ArrowDownLeft, ArrowUpRight } from 'lucide-vue-next';
import { computed } from 'vue';
import { useSettingsStore } from '../stores/settings';
import { formatTND, toMillimes } from '../utils/money';

const props = withDefaults(
  defineProps<{
    amount: string | number;
    currency?: string;
    colored?: boolean;
    showIcon?: boolean;
    kind?: 'entry' | 'extract';
  }>(),
  {
    currency: undefined,
    colored: false,
    showIcon: false,
    kind: undefined,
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

const effectiveSign = computed<'positive' | 'negative' | 'neutral'>(() => {
  if (props.kind === 'entry') return 'positive';
  if (props.kind === 'extract') return 'negative';
  if (millimes.value > 0) return 'positive';
  if (millimes.value < 0) return 'negative';
  return 'neutral';
});

const formatted = computed(() => {
  const raw = formatTND(Math.abs(millimes.value), props.currency ?? settingsStore.currency);
  if (effectiveSign.value === 'negative' && (millimes.value < 0 || props.kind === 'extract')) {
    return `\u2212${raw}`;
  }
  if (
    effectiveSign.value === 'positive' &&
    (props.kind === 'entry' || (props.colored && millimes.value > 0))
  ) {
    return `+${raw}`;
  }
  return formatTND(millimes.value, props.currency ?? settingsStore.currency).replace('-', '\u2212');
});

const colorClass = computed(() => {
  if (!props.colored && !props.kind) return '';
  if (effectiveSign.value === 'positive') return 'text-income';
  if (effectiveSign.value === 'negative') return 'text-expense';
  return 'text-muted';
});
</script>

<template>
  <span class="inline-flex items-center gap-1 font-medium tabular-nums" :class="colorClass">
    <ArrowDownLeft
      v-if="showIcon && effectiveSign === 'positive'"
      :size="14"
      :stroke-width="2"
      aria-hidden="true"
    />
    <ArrowUpRight
      v-else-if="showIcon && effectiveSign === 'negative'"
      :size="14"
      :stroke-width="2"
      aria-hidden="true"
    />
    <span>{{ formatted }}</span>
  </span>
</template>
