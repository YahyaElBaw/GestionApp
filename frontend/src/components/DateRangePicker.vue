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
      <label class="block text-xs font-medium text-slate-600">Du</label>
      <input
        :value="from"
        type="date"
        class="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
        @input="
          emit('update:from', ($event.target as HTMLInputElement).value);
          emit('change');
        "
      />
    </div>

    <div>
      <label class="block text-xs font-medium text-slate-600">Au</label>
      <input
        :value="to"
        type="date"
        class="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
        @input="
          emit('update:to', ($event.target as HTMLInputElement).value);
          emit('change');
        "
      />
    </div>

    <div class="flex flex-wrap items-center gap-1.5 pb-0.5">
      <button
        type="button"
        class="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
        @click="setThisMonth"
      >
        Ce mois
      </button>
      <button
        type="button"
        class="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
        @click="setLastMonth"
      >
        Mois dernier
      </button>
      <button
        type="button"
        class="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
        @click="setThisYear"
      >
        Cette année
      </button>
      <button
        v-if="from || to"
        type="button"
        class="rounded-md px-2 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
        @click="clearDates"
      >
        Effacer
      </button>
    </div>
  </div>
</template>
