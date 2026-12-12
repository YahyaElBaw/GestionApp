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
    class="rounded-2xl border p-5 shadow-sm transition hover:shadow-md"
    :class="
      variant === 'highlight'
        ? 'border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 text-white'
        : 'border-slate-200/80 bg-white text-slate-900'
    "
  >
    <p
      class="text-[11px] font-semibold uppercase tracking-wider"
      :class="{
        'text-indigo-200': variant === 'highlight',
        'text-emerald-600': variant === 'positive',
        'text-rose-600': variant === 'negative',
        'text-slate-500': variant === 'default',
      }"
    >
      {{ label }}
    </p>
    <div class="mt-2 text-2xl font-bold tracking-tight">
      <slot />
    </div>
    <p
      v-if="subtext"
      class="mt-1.5 text-xs"
      :class="variant === 'highlight' ? 'text-slate-300' : 'text-slate-500'"
    >
      {{ subtext }}
    </p>
  </div>
</template>
