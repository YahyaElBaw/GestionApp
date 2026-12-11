<script setup lang="ts">
import dayjs from 'dayjs';
import { onMounted, ref } from 'vue';
import { extractApiErrorMessage } from '../api/http';
import {
  downloadReportPdfApi,
  fetchReportPreviewApi,
  type ReportPreviewData,
  type ReportType,
} from '../api/reports.api';
import DateRangePicker from '../components/DateRangePicker.vue';
import MoneyText from '../components/MoneyText.vue';
import StatCard from '../components/StatCard.vue';
import { useCategoriesStore } from '../stores/categories';
import { useGroupsStore } from '../stores/groups';
import { useToastStore } from '../stores/toast';
import { formatDateDisplay } from '../utils/date';

const categoriesStore = useCategoriesStore();
const groupsStore = useGroupsStore();
const toastStore = useToastStore();

const reportType = ref<ReportType>('period');
const fromDate = ref(dayjs().startOf('month').format('YYYY-MM-DD'));
const toDate = ref(dayjs().endOf('month').format('YYYY-MM-DD'));
const categoryId = ref('');
const groupId = ref('');

const loadingPreview = ref(false);
const downloadingPdf = ref(false);
const report = ref<ReportPreviewData | null>(null);

function formatMonthLabel(yyyyMm: string): string {
  const [y, m] = yyyyMm.split('-');
  return `${m}/${y}`;
}

function validateForm(): boolean {
  if (reportType.value === 'period' && (!fromDate.value || !toDate.value)) {
    toastStore.error(
      'Veuillez sélectionner une date de début et une date de fin pour le rapport par période.',
    );
    return false;
  }
  if (reportType.value === 'category' && !categoryId.value) {
    toastStore.error('Veuillez choisir une catégorie.');
    return false;
  }
  if (reportType.value === 'group' && !groupId.value) {
    toastStore.error('Veuillez choisir un groupe.');
    return false;
  }
  return true;
}

async function handlePreview(): Promise<void> {
  if (!validateForm()) return;
  loadingPreview.value = true;
  try {
    report.value = await fetchReportPreviewApi({
      type: reportType.value,
      from: fromDate.value || undefined,
      to: toDate.value || undefined,
      categoryId: categoryId.value || undefined,
      groupId: groupId.value || undefined,
    });
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, 'Impossible de générer la prévisualisation.'));
  } finally {
    loadingPreview.value = false;
  }
}

async function handleDownloadPdf(): Promise<void> {
  if (!validateForm()) return;
  downloadingPdf.value = true;
  try {
    const { blob, fileName } = await downloadReportPdfApi({
      type: reportType.value,
      from: fromDate.value || undefined,
      to: toDate.value || undefined,
      categoryId: categoryId.value || undefined,
      groupId: groupId.value || undefined,
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toastStore.success(`Rapport PDF téléchargé (${fileName}).`);
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, 'Impossible de télécharger le PDF.'));
  } finally {
    downloadingPdf.value = false;
  }
}

onMounted(async () => {
  await Promise.all([categoriesStore.load(true), groupsStore.load(true)]);
  categoryId.value = categoriesStore.items[0]?.id ?? '';
  groupId.value = groupsStore.items[0]?.id ?? '';
  await handlePreview();
});
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold text-slate-900">Rapports PDF</h1>
      <p class="mt-1 text-sm text-slate-500">
        Prévisualisez vos états de trésorerie par période, catégorie ou groupe, puis téléchargez le
        PDF A4 imprimable.
      </p>
    </div>

    <!-- Filter Form -->
    <div class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
      <div class="grid gap-4 sm:grid-cols-3">
        <div>
          <label class="block text-xs font-semibold uppercase tracking-wide text-slate-600">
            Type de rapport
          </label>
          <select
            v-model="reportType"
            class="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            @change="report = null"
          >
            <option value="period">Rapport par période</option>
            <option value="category">Rapport par catégorie</option>
            <option value="group">Rapport par groupe</option>
          </select>
        </div>

        <div v-if="reportType === 'category'">
          <label class="block text-xs font-semibold uppercase tracking-wide text-slate-600">
            Catégorie
          </label>
          <select
            v-model="categoryId"
            class="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
          >
            <option v-for="cat in categoriesStore.items" :key="cat.id" :value="cat.id">
              {{ cat.name }}{{ cat.isArchived ? ' (archivé)' : '' }}
            </option>
          </select>
        </div>

        <div v-if="reportType === 'group'">
          <label class="block text-xs font-semibold uppercase tracking-wide text-slate-600">
            Groupe
          </label>
          <select
            v-model="groupId"
            class="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
          >
            <option v-for="grp in groupsStore.items" :key="grp.id" :value="grp.id">
              {{ grp.name }}{{ grp.isArchived ? ' (archivé)' : '' }}
            </option>
          </select>
        </div>
      </div>

      <div class="flex flex-wrap items-end justify-between gap-4 border-t border-slate-100 pt-4">
        <DateRangePicker v-model:from="fromDate" v-model:to="toDate" />

        <div class="flex items-center gap-3">
          <button
            type="button"
            :disabled="loadingPreview"
            class="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            @click="handlePreview"
          >
            {{ loadingPreview ? 'Calcul...' : 'Prévisualiser' }}
          </button>
          <button
            type="button"
            :disabled="downloadingPdf"
            class="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
            @click="handleDownloadPdf"
          >
            {{ downloadingPdf ? 'Génération PDF...' : 'Télécharger PDF' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Report Preview -->
    <div
      v-if="loadingPreview"
      class="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500"
    >
      Génération de l'aperçu du rapport...
    </div>

    <!-- A) PERIOD PREVIEW -->
    <div v-else-if="report?.type === 'period'" class="space-y-6">
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Solde initial" :subtext="`Avant le ${formatDateDisplay(report.from)}`">
          <MoneyText :amount="report.summary.openingBalance" colored />
        </StatCard>
        <StatCard label="Total entrées" variant="positive">
          <MoneyText :amount="report.summary.totalEntries" class="text-emerald-700" />
        </StatCard>
        <StatCard label="Total sorties" variant="negative">
          <MoneyText :amount="report.summary.totalExtracts" class="text-rose-700" />
        </StatCard>
        <StatCard
          label="Solde final"
          :subtext="`Au ${formatDateDisplay(report.to)}`"
          variant="highlight"
        >
          <MoneyText :amount="report.summary.closingBalance" />
        </StatCard>
      </div>

      <!-- Entries Table -->
      <div class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div class="border-b border-slate-100 px-6 py-4 font-bold text-slate-900">
          Entrées de la période ({{ report.entries.length }})
        </div>
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead class="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th class="px-6 py-3">Date</th>
                <th class="px-6 py-3">Description</th>
                <th class="px-6 py-3 text-right">Montant</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-if="report.entries.length === 0">
                <td colspan="3" class="px-6 py-6 text-center text-slate-400">
                  Aucune entrée sur cette période.
                </td>
              </tr>
              <tr v-for="e in report.entries" :key="e.id">
                <td class="whitespace-nowrap px-6 py-3 font-mono text-xs text-slate-600">
                  {{ formatDateDisplay(e.date) }}
                </td>
                <td class="px-6 py-3 text-slate-900">{{ e.description }}</td>
                <td class="whitespace-nowrap px-6 py-3 text-right font-semibold text-emerald-700">
                  <MoneyText :amount="e.amount" />
                </td>
              </tr>
            </tbody>
            <tfoot class="bg-slate-50 font-bold">
              <tr>
                <td colspan="2" class="px-6 py-3">Total des entrées</td>
                <td class="px-6 py-3 text-right text-emerald-800">
                  <MoneyText :amount="report.summary.totalEntries" />
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <!-- Extracts Table -->
      <div class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div class="border-b border-slate-100 px-6 py-4 font-bold text-slate-900">
          Sorties de la période ({{ report.extracts.length }})
        </div>
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead class="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th class="px-6 py-3">Date</th>
                <th class="px-6 py-3">Description</th>
                <th class="px-6 py-3">Catégorie</th>
                <th class="px-6 py-3">Groupe</th>
                <th class="px-6 py-3 text-right">Montant</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-if="report.extracts.length === 0">
                <td colspan="5" class="px-6 py-6 text-center text-slate-400">
                  Aucune sortie sur cette période.
                </td>
              </tr>
              <tr v-for="ex in report.extracts" :key="ex.id">
                <td class="whitespace-nowrap px-6 py-3 font-mono text-xs text-slate-600">
                  {{ formatDateDisplay(ex.date) }}
                </td>
                <td class="px-6 py-3 text-slate-900">{{ ex.description }}</td>
                <td class="px-6 py-3 text-slate-700">{{ ex.categoryName }}</td>
                <td class="px-6 py-3 text-slate-700">{{ ex.groupName }}</td>
                <td class="whitespace-nowrap px-6 py-3 text-right font-semibold text-rose-700">
                  <MoneyText :amount="ex.amount" />
                </td>
              </tr>
            </tbody>
            <tfoot class="bg-slate-50 font-bold">
              <tr>
                <td colspan="4" class="px-6 py-3">Total des sorties</td>
                <td class="px-6 py-3 text-right text-rose-800">
                  <MoneyText :amount="report.summary.totalExtracts" />
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <!-- Category Breakdown -->
      <div class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div class="border-b border-slate-100 px-6 py-4 font-bold text-slate-900">
          Répartition des sorties par catégorie
        </div>
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead class="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th class="px-6 py-3">Catégorie</th>
                <th class="px-6 py-3 text-right">Total</th>
                <th class="px-6 py-3 text-right">% des sorties</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-if="report.categoryBreakdown.length === 0">
                <td colspan="3" class="px-6 py-6 text-center text-slate-400">
                  Aucune sortie à répartir.
                </td>
              </tr>
              <tr v-for="cb in report.categoryBreakdown" :key="cb.categoryId">
                <td class="px-6 py-3 font-medium text-slate-900">
                  <div class="inline-flex items-center gap-2">
                    <span class="h-2.5 w-2.5 rounded-full" :style="{ backgroundColor: cb.color }" />
                    <span>{{ cb.categoryName }}</span>
                  </div>
                </td>
                <td class="px-6 py-3 text-right font-semibold">
                  <MoneyText :amount="cb.total" />
                </td>
                <td class="px-6 py-3 text-right font-mono text-xs text-slate-600">
                  {{ cb.percentage.toFixed(2).replace('.', ',') }} %
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- B) CATEGORY PREVIEW -->
    <div v-else-if="report?.type === 'category'" class="space-y-6">
      <div class="grid gap-4 sm:grid-cols-3">
        <StatCard :label="`Total — ${report.category.name}`" variant="negative">
          <MoneyText :amount="report.summary.totalCategoryExtracts" class="text-rose-700" />
        </StatCard>
        <StatCard label="Total de toutes les sorties (période)">
          <MoneyText :amount="report.summary.allPeriodExtracts" />
        </StatCard>
        <StatCard label="Part de la catégorie" variant="highlight">
          <span class="font-mono">
            {{ report.summary.percentageOfAllExtracts.toFixed(2).replace('.', ',') }} %
          </span>
        </StatCard>
      </div>

      <div class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div class="border-b border-slate-100 px-6 py-4 font-bold text-slate-900">
          Sorties de la catégorie ({{ report.extracts.length }})
        </div>
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead class="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th class="px-6 py-3">Date</th>
                <th class="px-6 py-3">Description</th>
                <th class="px-6 py-3">Groupe</th>
                <th class="px-6 py-3 text-right">Montant</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-if="report.extracts.length === 0">
                <td colspan="4" class="px-6 py-6 text-center text-slate-400">
                  Aucune sortie pour cette catégorie.
                </td>
              </tr>
              <tr v-for="ex in report.extracts" :key="ex.id">
                <td class="whitespace-nowrap px-6 py-3 font-mono text-xs text-slate-600">
                  {{ formatDateDisplay(ex.date) }}
                </td>
                <td class="px-6 py-3 text-slate-900">{{ ex.description }}</td>
                <td class="px-6 py-3 text-slate-700">{{ ex.groupName }}</td>
                <td class="whitespace-nowrap px-6 py-3 text-right font-semibold text-rose-700">
                  <MoneyText :amount="ex.amount" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div class="border-b border-slate-100 px-6 py-4 font-bold text-slate-900">
          Sous-totaux par mois
        </div>
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead class="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th class="px-6 py-3">Mois</th>
                <th class="px-6 py-3 text-right">Nombre</th>
                <th class="px-6 py-3 text-right">Sous-total</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-if="report.subtotalsByMonth.length === 0">
                <td colspan="3" class="px-6 py-6 text-center text-slate-400">
                  Aucun sous-total mensuel.
                </td>
              </tr>
              <tr v-for="m in report.subtotalsByMonth" :key="m.month">
                <td class="px-6 py-3 font-mono font-medium">
                  {{ formatMonthLabel(m.month) }}
                </td>
                <td class="px-6 py-3 text-right text-slate-600">{{ m.count }}</td>
                <td class="px-6 py-3 text-right font-semibold">
                  <MoneyText :amount="m.total" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- C) GROUP PREVIEW -->
    <div v-else-if="report?.type === 'group'" class="space-y-6">
      <div class="grid gap-4 sm:grid-cols-3">
        <StatCard :label="`Total — ${report.group.name}`" variant="negative">
          <MoneyText :amount="report.summary.totalGroupExtracts" class="text-rose-700" />
        </StatCard>
        <StatCard label="Total de toutes les sorties (période)">
          <MoneyText :amount="report.summary.allPeriodExtracts" />
        </StatCard>
        <StatCard label="Part du groupe" variant="highlight">
          <span class="font-mono">
            {{ report.summary.percentageOfAllExtracts.toFixed(2).replace('.', ',') }} %
          </span>
        </StatCard>
      </div>

      <div class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div class="border-b border-slate-100 px-6 py-4 font-bold text-slate-900">
          Sorties du groupe ({{ report.extracts.length }})
        </div>
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead class="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th class="px-6 py-3">Date</th>
                <th class="px-6 py-3">Description</th>
                <th class="px-6 py-3">Catégorie</th>
                <th class="px-6 py-3 text-right">Montant</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-if="report.extracts.length === 0">
                <td colspan="4" class="px-6 py-6 text-center text-slate-400">
                  Aucune sortie pour ce groupe.
                </td>
              </tr>
              <tr v-for="ex in report.extracts" :key="ex.id">
                <td class="whitespace-nowrap px-6 py-3 font-mono text-xs text-slate-600">
                  {{ formatDateDisplay(ex.date) }}
                </td>
                <td class="px-6 py-3 text-slate-900">{{ ex.description }}</td>
                <td class="px-6 py-3 text-slate-700">{{ ex.categoryName }}</td>
                <td class="whitespace-nowrap px-6 py-3 text-right font-semibold text-rose-700">
                  <MoneyText :amount="ex.amount" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div class="border-b border-slate-100 px-6 py-4 font-bold text-slate-900">
          Sous-totaux par catégorie
        </div>
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead class="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th class="px-6 py-3">Catégorie</th>
                <th class="px-6 py-3 text-right">Nombre</th>
                <th class="px-6 py-3 text-right">% du groupe</th>
                <th class="px-6 py-3 text-right">Sous-total</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-if="report.subtotalsByCategory.length === 0">
                <td colspan="4" class="px-6 py-6 text-center text-slate-400">
                  Aucun sous-total par catégorie.
                </td>
              </tr>
              <tr v-for="cb in report.subtotalsByCategory" :key="cb.categoryId">
                <td class="px-6 py-3 font-medium text-slate-900">
                  {{ cb.categoryName }}
                </td>
                <td class="px-6 py-3 text-right text-slate-600">{{ cb.count }}</td>
                <td class="px-6 py-3 text-right font-mono text-xs text-slate-600">
                  {{ cb.percentage.toFixed(2).replace('.', ',') }} %
                </td>
                <td class="px-6 py-3 text-right font-semibold">
                  <MoneyText :amount="cb.total" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</template>
