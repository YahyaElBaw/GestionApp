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

const chartData = computed<ChartData<'bar'>>(() => ({
  labels: props.items.map((i) => i.label),
  datasets: [
    {
      label: 'Entrées',
      data: props.items.map((i) => toMillimes(i.entries) / 1000),
      backgroundColor: '#10b981',
      borderRadius: 4,
    },
    {
      label: 'Sorties',
      data: props.items.map((i) => toMillimes(i.extracts) / 1000),
      backgroundColor: '#f43f5e',
      borderRadius: 4,
    },
  ],
}));

const chartOptions = computed<ChartOptions<'bar'>>(() => ({
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: {
      position: 'bottom',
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
    y: {
      beginAtZero: true,
    },
  },
}));
</script>

<template>
  <div class="h-72 w-full">
    <Bar :data="chartData" :options="chartOptions" />
  </div>
</template>
