<script setup lang="ts">
import { Download, FileText, RefreshCw } from 'lucide-vue-next';
import { onUnmounted, ref, watch } from 'vue';
import { extractApiErrorMessage } from '../api/http';
import { downloadReportPdfApi, type ReportQueryParams } from '../api/reports.api';
import { useToastStore } from '../stores/toast';
import Modal from './Modal.vue';

const props = withDefaults(
  defineProps<{
    open: boolean;
    title?: string;
    reportParams: ReportQueryParams | null;
    showCategoryToggle?: boolean;
    showGroupToggle?: boolean;
  }>(),
  {
    title: 'Aperçu & Options PDF',
    showCategoryToggle: false,
    showGroupToggle: false,
  },
);

const emit = defineEmits<{
  (e: 'close'): void;
}>();

const toastStore = useToastStore();

const includeLogo = ref(true);
const includeCompanyInfo = ref(true);
const includeSummary = ref(true);
const includeDescriptions = ref(true);
const includeCategory = ref(true);
const includeGroup = ref(true);
const includeGeneratedAt = ref(true);
const customTitle = ref('');
const customNote = ref('');

const loading = ref(false);
const error = ref<string | null>(null);
const previewUrl = ref<string | null>(null);
const currentBlob = ref<Blob | null>(null);
const currentFileName = ref('rapport.pdf');

let refreshTimer: ReturnType<typeof setTimeout> | null = null;
let requestSeq = 0;

function revokePreviewUrl(): void {
  if (previewUrl.value) {
    URL.revokeObjectURL(previewUrl.value);
    previewUrl.value = null;
  }
}

async function generatePreview(): Promise<void> {
  if (!props.open || !props.reportParams) return;
  const seq = ++requestSeq;
  loading.value = true;
  error.value = null;

  try {
    const { blob, fileName } = await downloadReportPdfApi({
      ...props.reportParams,
      includeLogo: includeLogo.value,
      includeCompanyInfo: includeCompanyInfo.value,
      includeSummary: includeSummary.value,
      includeDescriptions: includeDescriptions.value,
      includeCategory: includeCategory.value,
      includeGroup: includeGroup.value,
      includeGeneratedAt: includeGeneratedAt.value,
      customTitle: customTitle.value.trim() || undefined,
      customNote: customNote.value.trim() || undefined,
    });

    if (seq !== requestSeq) return;
    revokePreviewUrl();
    currentBlob.value = blob;
    currentFileName.value = fileName;
    previewUrl.value = URL.createObjectURL(blob);
  } catch (err: unknown) {
    if (seq !== requestSeq) return;
    error.value = extractApiErrorMessage(err, "Impossible de générer l'aperçu PDF.");
  } finally {
    if (seq === requestSeq) {
      loading.value = false;
    }
  }
}

function scheduleRefresh(delayMs = 180): void {
  if (!props.open) return;
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    void generatePreview();
  }, delayMs);
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      void generatePreview();
    } else {
      if (refreshTimer) {
        clearTimeout(refreshTimer);
        refreshTimer = null;
      }
      revokePreviewUrl();
      currentBlob.value = null;
    }
  },
);

watch(
  [
    includeLogo,
    includeCompanyInfo,
    includeSummary,
    includeDescriptions,
    includeCategory,
    includeGroup,
    includeGeneratedAt,
  ],
  () => scheduleRefresh(120),
);

watch([customTitle, customNote], () => scheduleRefresh(350));

function handleDownload(): void {
  if (!currentBlob.value) return;
  const url = URL.createObjectURL(currentBlob.value);
  const link = document.createElement('a');
  link.href = url;
  link.download = currentFileName.value;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  toastStore.success('PDF téléchargé.');
}

onUnmounted(() => {
  if (refreshTimer) clearTimeout(refreshTimer);
  revokePreviewUrl();
});
</script>

<template>
  <Modal :open="open" :title="title" max-width-class="max-w-5xl" @close="emit('close')">
    <div class="grid gap-5 lg:grid-cols-[310px_1fr]">
      <!-- Left: Toggles & Custom Details -->
      <div class="space-y-4 rounded-xl border border-border bg-surface-2/60 p-4">
        <div>
          <h4 class="text-xs font-semibold uppercase tracking-wider text-muted">
            Détails à afficher
          </h4>
          <div class="mt-2.5 space-y-2 text-sm">
            <label class="flex cursor-pointer items-center justify-between gap-2">
              <span class="text-text">Logo de l'entreprise</span>
              <input
                v-model="includeLogo"
                type="checkbox"
                class="h-4 w-4 rounded border-border-strong text-primary focus:ring-primary"
              />
            </label>

            <label class="flex cursor-pointer items-center justify-between gap-2">
              <span class="text-text">Adresse &amp; téléphone</span>
              <input
                v-model="includeCompanyInfo"
                type="checkbox"
                class="h-4 w-4 rounded border-border-strong text-primary focus:ring-primary"
              />
            </label>

            <label class="flex cursor-pointer items-center justify-between gap-2">
              <span class="text-text">Cartes de résumé</span>
              <input
                v-model="includeSummary"
                type="checkbox"
                class="h-4 w-4 rounded border-border-strong text-primary focus:ring-primary"
              />
            </label>

            <label class="flex cursor-pointer items-center justify-between gap-2">
              <span class="text-text">Descriptions</span>
              <input
                v-model="includeDescriptions"
                type="checkbox"
                class="h-4 w-4 rounded border-border-strong text-primary focus:ring-primary"
              />
            </label>

            <label
              v-if="showCategoryToggle"
              class="flex cursor-pointer items-center justify-between gap-2"
            >
              <span class="text-text">Colonne Catégorie</span>
              <input
                v-model="includeCategory"
                type="checkbox"
                class="h-4 w-4 rounded border-border-strong text-primary focus:ring-primary"
              />
            </label>

            <label
              v-if="showGroupToggle"
              class="flex cursor-pointer items-center justify-between gap-2"
            >
              <span class="text-text">Colonne Groupe</span>
              <input
                v-model="includeGroup"
                type="checkbox"
                class="h-4 w-4 rounded border-border-strong text-primary focus:ring-primary"
              />
            </label>

            <label class="flex cursor-pointer items-center justify-between gap-2">
              <span class="text-text">Date de génération</span>
              <input
                v-model="includeGeneratedAt"
                type="checkbox"
                class="h-4 w-4 rounded border-border-strong text-primary focus:ring-primary"
              />
            </label>
          </div>
        </div>

        <div class="border-t border-border pt-3 space-y-3">
          <h4 class="text-xs font-semibold uppercase tracking-wider text-muted">
            Ajouter des détails
          </h4>
          <div>
            <label for="pdf-custom-title" class="block text-xs font-medium text-muted">
              Titre personnalisé (optionnel)
            </label>
            <input
              id="pdf-custom-title"
              v-model="customTitle"
              type="text"
              maxlength="120"
              placeholder="Titre par défaut du document"
              class="input mt-1 h-9 text-xs"
            />
          </div>

          <div>
            <label for="pdf-custom-note" class="block text-xs font-medium text-muted">
              Note / remarque (optionnel)
            </label>
            <textarea
              id="pdf-custom-note"
              v-model="customNote"
              rows="3"
              maxlength="500"
              placeholder="Ex. Document validé par la direction..."
              class="mt-1 w-full rounded-control border border-border-strong bg-surface px-3 py-2 text-xs text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
        </div>
      </div>

      <!-- Right: Live PDF Preview -->
      <div class="flex flex-col">
        <div
          class="relative flex min-h-[460px] flex-1 items-center justify-center overflow-hidden rounded-xl border border-border bg-surface-2"
        >
          <div
            v-if="loading && !previewUrl"
            class="flex flex-col items-center gap-2 text-sm text-muted"
          >
            <RefreshCw :size="22" class="animate-spin text-primary" />
            <span>Génération de l'aperçu PDF...</span>
          </div>

          <div
            v-else-if="error"
            class="max-w-sm rounded-xl border border-expense/30 bg-expense-soft p-4 text-center text-sm text-expense"
          >
            {{ error }}
          </div>

          <iframe
            v-else-if="previewUrl"
            :src="previewUrl"
            title="Aperçu du document PDF"
            class="h-[500px] w-full border-0 bg-white"
          />

          <div v-else class="flex flex-col items-center gap-2 text-sm text-muted">
            <FileText :size="24" />
            <span>Aucun aperçu disponible.</span>
          </div>

          <div
            v-if="loading && previewUrl"
            class="absolute right-3 top-3 flex items-center gap-1.5 rounded-pill bg-surface/90 px-3 py-1 text-xs font-medium text-text shadow-card backdrop-blur-sm"
          >
            <RefreshCw :size="12" class="animate-spin text-primary" />
            <span>Mise à jour...</span>
          </div>
        </div>

        <div class="mt-4 flex items-center justify-end gap-3">
          <button type="button" class="btn btn-secondary" @click="emit('close')">Fermer</button>
          <button
            type="button"
            class="btn btn-primary"
            :disabled="!currentBlob || loading"
            @click="handleDownload"
          >
            <Download :size="16" :stroke-width="1.75" />
            <span>Télécharger le PDF</span>
          </button>
        </div>
      </div>
    </div>
  </Modal>
</template>
