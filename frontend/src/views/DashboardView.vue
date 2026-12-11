<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { fetchDashboardSummaryApi, type DashboardSummary } from '../api/dashboard.api';
import { extractApiErrorMessage } from '../api/http';
import CategoryPieChart from '../components/charts/CategoryPieChart.vue';
import MonthlyBarChart from '../components/charts/MonthlyBarChart.vue';
import MoneyText from '../components/MoneyText.vue';
import StatCard from '../components/StatCard.vue';
import { useAuthStore } from '../stores/auth';
import { useToastStore } from '../stores/toast';
import { formatDateDisplay } from '../utils/date';

const authStore = useAuthStore();
const toastStore = useToastStore();

const loading = ref(true);
const summary = ref<DashboardSummary | null>(null);

async function loadSummary(): Promise<void> {
  loading.value = true;
  try {
    summary.value = await fetchDashboardSummaryApi();
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, 'Impossible de charger le tableau de bord.'));
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void loadSummary();
});
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Tableau de bord</h1>
        <p class="text-sm text-slate-500">
          Bienvenue, {{ authStore.user?.name }} — vue synthétique de votre trésorerie.
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <RouterLink
          to="/entries"
          class="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
        >
          + Entrée
        </RouterLink>
        <RouterLink
          to="/extracts"
          class="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700"
        >
          + Sortie
        </RouterLink>
        <RouterLink
          to="/import"
          class="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Importer JSON
        </RouterLink>
        <RouterLink
          to="/reports"
          class="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Rapports PDF
        </RouterLink>
      </div>
    </div>

    <div
      v-if="loading"
      class="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500"
    >
      Chargement des indicateurs de trésorerie...
    </div>

    <template v-else-if="summary">
      <!-- KPI Cards -->
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Solde actuel" subtext="Cumul global entrées - sorties" variant="highlight">
          <MoneyText :amount="summary.currentBalance" />
        </StatCard>

        <StatCard
          label="Entrées (ce mois)"
          :subtext="`Du ${formatDateDisplay(summary.thisMonth.from)} au ${formatDateDisplay(summary.thisMonth.to)}`"
          variant="positive"
        >
          <MoneyText :amount="summary.thisMonth.totalEntries" class="text-emerald-700" />
        </StatCard>

        <StatCard
          label="Sorties (ce mois)"
          :subtext="`Du ${formatDateDisplay(summary.thisMonth.from)} au ${formatDateDisplay(summary.thisMonth.to)}`"
          variant="negative"
        >
          <MoneyText :amount="summary.thisMonth.totalExtracts" class="text-rose-700" />
        </StatCard>

        <StatCard label="Solde net (ce mois)" subtext="Entrées - Sorties du mois">
          <MoneyText :amount="summary.thisMonth.net" colored />
        </StatCard>
      </div>

      <!-- Charts -->
      <div class="grid gap-6 lg:grid-cols-5">
        <div class="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 class="text-base font-bold text-slate-900">Sorties par catégorie (ce mois)</h2>
          <p class="mt-0.5 text-xs text-slate-500">Répartition des dépenses du mois en cours</p>
          <div class="mt-4">
            <CategoryPieChart :items="summary.extractsByCategory" />
          </div>
        </div>

        <div class="lg:col-span-3 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 class="text-base font-bold text-slate-900">Entrées vs Sorties (12 derniers mois)</h2>
          <p class="mt-0.5 text-xs text-slate-500">
            Évolution mensuelle comparée sur une année glissante
          </p>
          <div class="mt-4">
            <MonthlyBarChart :items="summary.last12Months" />
          </div>
        </div>
      </div>
    </template>
  </div>
</template>
