<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { fetchHealth, type HealthStatus } from '../api/health.api';
import { formatDateDisplay, todayIsoDate } from '../utils/date';
import { formatTND } from '../utils/money';

const loading = ref(true);
const health = ref<HealthStatus | null>(null);
const errorMessage = ref<string | null>(null);

const sampleBalance = formatTND(1250500);
const todayFormatted = formatDateDisplay(todayIsoDate());

async function checkBackendHealth() {
  loading.value = true;
  errorMessage.value = null;
  try {
    health.value = await fetchHealth();
  } catch {
    health.value = null;
    errorMessage.value =
      "Impossible de joindre l'API (/api/health). Vérifiez que le serveur NestJS et MongoDB sont démarrés.";
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void checkBackendHealth();
});
</script>

<template>
  <main class="min-h-screen flex items-center justify-center bg-slate-50 p-6">
    <div class="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
      <div class="flex items-center justify-between border-b border-slate-100 pb-4">
        <div>
          <h1 class="text-2xl font-bold text-slate-900">Gestion</h1>
          <p class="text-sm text-slate-500">
            Gestion des entrées, sorties, rapports PDF et import JSON
          </p>
        </div>
        <span class="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
          Phase P1
        </span>
      </div>

      <div class="mt-6 space-y-4">
        <div class="rounded-lg bg-slate-50 p-4">
          <div class="flex items-center justify-between">
            <span class="text-sm font-medium text-slate-600">État de l'API Backend</span>
            <span
              v-if="loading"
              class="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800"
            >
              Vérification...
            </span>
            <span
              v-else-if="health?.status === 'ok'"
              class="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800"
            >
              Connecté (MongoDB : {{ health.database }})
            </span>
            <span
              v-else
              class="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-medium text-rose-800"
            >
              Hors ligne
            </span>
          </div>

          <p v-if="errorMessage" class="mt-2 text-xs text-rose-600">
            {{ errorMessage }}
          </p>
        </div>

        <div class="grid grid-cols-2 gap-4">
          <div class="rounded-lg border border-slate-200 p-4">
            <p class="text-xs text-slate-500">Format monétaire (millimes -> TND)</p>
            <p class="mt-1 font-mono text-base font-semibold text-slate-900">
              {{ sampleBalance }}
            </p>
          </div>
          <div class="rounded-lg border border-slate-200 p-4">
            <p class="text-xs text-slate-500">Date du jour (dd/mm/yyyy)</p>
            <p class="mt-1 font-mono text-base font-semibold text-slate-900">
              {{ todayFormatted }}
            </p>
          </div>
        </div>

        <div class="flex items-center justify-between pt-2">
          <a
            href="http://localhost:3000/api/docs"
            target="_blank"
            rel="noreferrer"
            class="text-sm font-medium text-indigo-600 hover:text-indigo-500"
          >
            Ouvrir la documentation Swagger (/api/docs) ->
          </a>
          <button
            type="button"
            class="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
            @click="checkBackendHealth"
          >
            Actualiser
          </button>
        </div>
      </div>
    </div>
  </main>
</template>
