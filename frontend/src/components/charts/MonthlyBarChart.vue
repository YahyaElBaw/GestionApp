<script setup lang="ts">
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
  type ChartData,
  type ChartOptions,
} from 'chart.js';
import { computed } from 'vue';
import { Bar } from 'vue-chartjs';
import { useSettingsStore } from '../../stores/settings';
import { useThemeStore } from '../../stores/theme';
import { formatTND, toMillimes } from '../../utils/money';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

const props = defineProps<{
  items: Array<{
    month: string;
    label: string;
    entries: string;
    extracts: string;
  }>;
}>();

const settingsStore = useSettingsStore();
const themeStore = useThemeStore();

const chartData = computed<ChartData<'bar'>>(() => ({
  labels: props.items.map((i) => i.label),
  datasets: [
    {
      label: 'Entrées',
      data: props.items.map((i) => toMillimes(i.entries) / 1000),
      backgroundColor: themeStore.isDark ? '#34D399' : '#059669',
      borderRadius: 6,
    },
    {
      label: 'Sorties',
      data: props.items.map((i) => toMillimes(i.extracts) / 1000),
      backgroundColor: themeStore.isDark ? '#FB7185' : '#E11D48',
      borderRadius: 6,
    },
  ],
}));

const chartOptions = computed<ChartOptions<'bar'>>(() => ({
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: {
      position: 'bottom',
      labels: {
        color: themeStore.isDark ? '#94A3B8' : '#64748B',
      },
    },
    tooltip: {
      callbacks: {
        label: (ctx) => {
          const row = props.items[ctx.dataIndex];
          if (!row) return '';
          const rawStr = ctx.datasetIndex === 0 ? row.entries : row.extracts;
          const formatted = formatTND(toMillimes(rawStr), settingsStore.currency);
          return ` ${ctx.dataset.label} : ${formatted}`;
        },
      },
    },
  },
  scales: {
    x: {
      ticks: {
        color: themeStore.isDark ? '#94A3B8' : '#64748B',
      },
      grid: {
        display: false,
      },
    },
    y: {
      beginAtZero: true,
      ticks: {
        color: themeStore.isDark ? '#94A3B8' : '#64748B',
      },
      grid: {
        color: themeStore.isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(15, 23, 42, 0.06)',
      },
    },
  },
}));
</script>

<template>
  <div class="h-72 w-full">
    <Bar :data="chartData" :options="chartOptions" />
  </div>
</template>
