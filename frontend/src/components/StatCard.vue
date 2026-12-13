<script setup lang="ts">
withDefaults(
  defineProps<{
    label: string;
    subtext?: string;
    variant?: 'default' | 'positive' | 'negative' | 'highlight';
  }>(),
  {
    subtext: undefined,
    variant: 'default',
  },
);
</script>

<template>
  <div
    class="rounded-card border p-5 shadow-card transition-shadow duration-base hover:shadow-card-hover"
    :class="
      variant === 'highlight'
        ? 'border-primary/25 bg-primary-soft/60 text-text'
        : 'border-border bg-surface text-text'
    "
  >
    <p
      class="text-xs font-medium uppercase tracking-wider"
      :class="{
        'text-primary': variant === 'highlight',
        'text-income': variant === 'positive',
        'text-expense': variant === 'negative',
        'text-muted': variant === 'default',
      }"
    >
      {{ label }}
    </p>
    <div class="mt-2 text-2xl font-bold tracking-tight tabular-nums">
      <slot />
    </div>
    <p v-if="subtext" class="mt-1.5 text-xs text-muted">
      {{ subtext }}
    </p>
  </div>
</template>
