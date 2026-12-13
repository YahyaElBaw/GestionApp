<script setup lang="ts">
import {
  ArcElement,
  Chart as ChartJS,
  Legend,
  Tooltip,
  type ChartData,
  type ChartOptions,
} from 'chart.js';
import { computed } from 'vue';
import { Pie } from 'vue-chartjs';
import { useSettingsStore } from '../../stores/settings';
import { useThemeStore } from '../../stores/theme';
import { formatTND, toMillimes } from '../../utils/money';

ChartJS.register(ArcElement, Tooltip, Legend);

const props = defineProps<{
  items: Array<{
    categoryId: string;
    categoryName: string;
    color: string;
    amount: string;
    percentage: number;
  }>;
}>();

const settingsStore = useSettingsStore();
const themeStore = useThemeStore();

const chartData = computed<ChartData<'pie'>>(() => ({
  labels: props.items.map((i) => i.categoryName),
  datasets: [
    {
      data: props.items.map((i) => toMillimes(i.amount) / 1000),
      backgroundColor: props.items.map((i) => i.color),
      borderWidth: 2,
      borderColor: themeStore.isDark ? '#111827' : '#FFFFFF',
    },
  ],
}));

const chartOptions = computed<ChartOptions<'pie'>>(() => ({
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: {
      position: 'bottom',
      labels: {
        color: themeStore.isDark ? '#94A3B8' : '#64748B',
        boxWidth: 12,
        padding: 14,
      },
    },
    tooltip: {
      callbacks: {
        label: (ctx) => {
          const item = props.items[ctx.dataIndex];
          if (!item) return '';
          const formatted = formatTND(toMillimes(item.amount), settingsStore.currency);
          return ` ${item.categoryName} : ${formatted} (${item.percentage.toFixed(2).replace('.', ',')} %)`;
        },
      },
    },
  },
}));
</script>

<template>
  <div class="h-72 w-full">
    <div
      v-if="items.length === 0"
      class="flex h-full items-center justify-center text-sm text-muted"
    >
      Aucune sortie enregistrée ce mois-ci.
    </div>
    <Pie v-else :data="chartData" :options="chartOptions" />
  </div>
</template>
