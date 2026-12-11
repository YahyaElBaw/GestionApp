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
    class="rounded-xl border p-5 shadow-sm"
    :class="
      variant === 'highlight'
        ? 'border-slate-900 bg-slate-900 text-white'
        : 'border-slate-200 bg-white text-slate-900'
    "
  >
    <p
      class="text-xs font-semibold uppercase tracking-wide"
      :class="{
        'text-slate-300': variant === 'highlight',
        'text-emerald-600': variant === 'positive',
        'text-rose-600': variant === 'negative',
        'text-slate-500': variant === 'default',
      }"
    >
      {{ label }}
    </p>
    <div class="mt-2 text-2xl font-bold">
      <slot />
    </div>
    <p
      v-if="subtext"
      class="mt-1 text-xs"
      :class="variant === 'highlight' ? 'text-slate-400' : 'text-slate-500'"
    >
      {{ subtext }}
    </p>
  </div>
</template>
