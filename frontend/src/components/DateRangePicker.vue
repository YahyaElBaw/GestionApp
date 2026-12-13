<script setup lang="ts">
import dayjs from 'dayjs';

defineProps<{
  from: string;
  to: string;
}>();

const emit = defineEmits<{
  (e: 'update:from', value: string): void;
  (e: 'update:to', value: string): void;
  (e: 'change'): void;
}>();

function applyRange(newFrom: string, newTo: string): void {
  emit('update:from', newFrom);
  emit('update:to', newTo);
  emit('change');
}

function setThisMonth(): void {
  const start = dayjs().startOf('month').format('YYYY-MM-DD');
  const end = dayjs().endOf('month').format('YYYY-MM-DD');
  applyRange(start, end);
}

function setLastMonth(): void {
  const last = dayjs().subtract(1, 'month');
  applyRange(last.startOf('month').format('YYYY-MM-DD'), last.endOf('month').format('YYYY-MM-DD'));
}

function setThisYear(): void {
  applyRange(
    dayjs().startOf('year').format('YYYY-MM-DD'),
    dayjs().endOf('year').format('YYYY-MM-DD'),
  );
}

function clearDates(): void {
  applyRange('', '');
}
</script>

<template>
  <div class="flex flex-wrap items-end gap-3">
    <div>
      <label class="block text-xs font-medium text-muted">Du</label>
      <input
        :value="from"
        type="date"
        class="mt-1 block rounded-control border border-border-strong bg-surface px-3 py-1.5 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
        @input="
          emit('update:from', ($event.target as HTMLInputElement).value);
          emit('change');
        "
      />
    </div>

    <div>
      <label class="block text-xs font-medium text-muted">Au</label>
      <input
        :value="to"
        type="date"
        class="mt-1 block rounded-control border border-border-strong bg-surface px-3 py-1.5 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
        @input="
          emit('update:to', ($event.target as HTMLInputElement).value);
          emit('change');
        "
      />
    </div>

    <div class="flex flex-wrap items-center gap-1.5 pb-0.5">
      <button
        type="button"
        class="rounded-control border border-border bg-surface-2 px-2.5 py-1.5 text-xs font-medium text-text hover:bg-border/60"
        @click="setThisMonth"
      >
        Ce mois
      </button>
      <button
        type="button"
        class="rounded-control border border-border bg-surface-2 px-2.5 py-1.5 text-xs font-medium text-text hover:bg-border/60"
        @click="setLastMonth"
      >
        Mois dernier
      </button>
      <button
        type="button"
        class="rounded-control border border-border bg-surface-2 px-2.5 py-1.5 text-xs font-medium text-text hover:bg-border/60"
        @click="setThisYear"
      >
        Cette année
      </button>
      <button
        v-if="from || to"
        type="button"
        class="rounded-control px-2.5 py-1.5 text-xs font-medium text-expense hover:bg-expense-soft"
        @click="clearDates"
      >
        Effacer
      </button>
    </div>
  </div>
</template>
