<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { fetchHealth, type HealthStatus } from '../api/health.api';
import { useAuthStore } from '../stores/auth';
import { formatTND } from '../utils/money';

const authStore = useAuthStore();
const health = ref<HealthStatus | null>(null);

onMounted(async () => {
  try {
    health.value = await fetchHealth();
  } catch {
    health.value = null;
  }
});
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Tableau de bord</h1>
        <p class="text-sm text-slate-500">
          Bienvenue, {{ authStore.user?.name }} ({{ authStore.user?.email }})
        </p>
      </div>
      <span
        v-if="health?.status === 'ok'"
        class="inline-flex items-center self-start rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800"
      >
        API &amp; MongoDB : {{ health.database }}
      </span>
    </div>

    <div class="grid gap-4 sm:grid-cols-3">
      <div class="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <p class="text-xs font-medium uppercase tracking-wide text-slate-500">Solde actuel</p>
        <p class="mt-2 font-mono text-2xl font-bold text-slate-900">{{ formatTND(0) }}</p>
        <p class="mt-1 text-xs text-slate-400">Calculé en Phase P8</p>
      </div>
      <div class="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <p class="text-xs font-medium uppercase tracking-wide text-emerald-600">
          Entrées (ce mois)
        </p>
        <p class="mt-2 font-mono text-2xl font-bold text-slate-900">{{ formatTND(0) }}</p>
      </div>
      <div class="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <p class="text-xs font-medium uppercase tracking-wide text-rose-600">Sorties (ce mois)</p>
        <p class="mt-2 font-mono text-2xl font-bold text-slate-900">{{ formatTND(0) }}</p>
      </div>
    </div>
  </div>
</template>
