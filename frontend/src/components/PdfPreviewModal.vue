<script setup lang="ts">
import { Download, FileText, RefreshCw } from 'lucide-vue-next';
import { computed, onUnmounted, ref, watch } from 'vue';
import { fetchHeadersApi, type HeaderAlignment, type PdfHeaderItem } from '../api/headers.api';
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

// Standard header toggles
const includeLogo = ref(true);
const includeCompanyName = ref(true);
const includeCompanyInfo = ref(true);
const includeGeneratedAt = ref(true);
const customTitle = ref('');

// Content & section toggles
const includeSummary = ref(true);
const includeDescriptions = ref(true);
const includeCategory = ref(true);
const includeGroup = ref(true);
const includeFilterInfo = ref(true);
const includeEntriesSection = ref(true);
const includeExtractsSection = ref(true);
const includeBreakdown = ref(true);
const includeFooter = ref(true);
const customNote = ref('');

const hasEntriesAndExtractsSection = computed(
  () => props.reportParams?.type === 'period' || props.reportParams?.type === 'group',
);
const hasBreakdownSection = computed(
  () => props.reportParams?.type !== 'entries' && props.reportParams?.type !== 'group',
);

// Custom header ("Détails personnalisés") mode
const useCustomHeader = ref(false);
const savedHeaders = ref<PdfHeaderItem[]>([]);
const selectedHeaderId = ref('');
const customHeaderTitle = ref('');
const customHeaderSubtitle = ref('');
const customHeaderDetails = ref('');
const customHeaderColor = ref('#4F46E5');
const customHeaderAlign = ref<HeaderAlignment>('left');
const customHeaderShowLogo = ref(true);

const loading = ref(false);
const error = ref<string | null>(null);
const previewUrl = ref<string | null>(null);
const currentBlob = ref<Blob | null>(null);
const currentFileName = ref('rapport.pdf');

const iframeSrc = computed(() =>
  previewUrl.value ? `${previewUrl.value}#toolbar=0&navpanes=0&scrollbar=1&view=FitH` : '',
);

let refreshTimer: ReturnType<typeof setTimeout> | null = null;
let requestSeq = 0;

function revokePreviewUrl(): void {
  if (previewUrl.value) {
    URL.revokeObjectURL(previewUrl.value);
    previewUrl.value = null;
  }
}

function applySelectedHeader(headerId: string): void {
  selectedHeaderId.value = headerId;
  const found = savedHeaders.value.find((h) => h.id === headerId);
  if (found) {
    customHeaderTitle.value = found.title;
    customHeaderSubtitle.value = found.subtitle;
    customHeaderDetails.value = found.details;
    customHeaderColor.value = found.accentColor || '#4F46E5';
    customHeaderAlign.value = found.alignment || 'left';
    customHeaderShowLogo.value = found.showLogo;
  }
}

async function loadSavedHeaders(): Promise<void> {
  try {
    savedHeaders.value = await fetchHeadersApi();
    if (!selectedHeaderId.value && savedHeaders.value.length > 0) {
      const def = savedHeaders.value.find((h) => h.isDefault) ?? savedHeaders.value[0];
      if (def) applySelectedHeader(def.id);
    }
  } catch {
    // Non-blocking if headers cannot be loaded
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
      includeCompanyName: includeCompanyName.value,
      includeCompanyInfo: includeCompanyInfo.value,
      includeSummary: includeSummary.value,
      includeDescriptions: includeDescriptions.value,
      includeCategory: includeCategory.value,
      includeGroup: includeGroup.value,
      includeGeneratedAt: includeGeneratedAt.value,
      includeFilterInfo: includeFilterInfo.value,
      includeEntriesSection: includeEntriesSection.value,
      includeExtractsSection: includeExtractsSection.value,
      includeBreakdown: includeBreakdown.value,
      includeFooter: includeFooter.value,
      customTitle: !useCustomHeader.value ? customTitle.value.trim() || undefined : undefined,
      customNote: customNote.value.trim() || undefined,
      useCustomHeader: useCustomHeader.value,
      headerId:
        useCustomHeader.value && selectedHeaderId.value ? selectedHeaderId.value : undefined,
      customHeaderTitle: useCustomHeader.value ? customHeaderTitle.value.trim() : undefined,
      customHeaderSubtitle: useCustomHeader.value ? customHeaderSubtitle.value.trim() : undefined,
      customHeaderDetails: useCustomHeader.value ? customHeaderDetails.value.trim() : undefined,
      customHeaderColor: useCustomHeader.value ? customHeaderColor.value : undefined,
      customHeaderAlign: useCustomHeader.value ? customHeaderAlign.value : undefined,
      customHeaderShowLogo: useCustomHeader.value ? customHeaderShowLogo.value : undefined,
    });

    if (seq !== requestSeq) return;
    revokePreviewUrl();
    currentBlob.value = blob;
    currentFileName.value = fileName;
    previewUrl.value = URL.createObjectURL(blob);
  } catch (err: unknown) {
    if (seq !== requestSeq) return;
    let message = extractApiErrorMessage(err, "Impossible de générer l'aperçu PDF.");
    const maybeAxios = err as { response?: { data?: unknown } };
    if (maybeAxios.response?.data instanceof Blob) {
      try {
        const text = await maybeAxios.response.data.text();
        const parsed = JSON.parse(text) as { message?: string | string[] };
        if (Array.isArray(parsed.message) && parsed.message.length > 0) {
          message = parsed.message[0];
        } else if (typeof parsed.message === 'string' && parsed.message.trim()) {
          message = parsed.message;
        }
      } catch {
        // Keep fallback message
      }
    }
    error.value = message;
  } finally {
    if (seq === requestSeq) {
      loading.value = false;
    }
  }
}

function scheduleRefresh(delayMs = 150): void {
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
      void loadSavedHeaders();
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
    includeCompanyName,
    includeCompanyInfo,
    includeSummary,
    includeDescriptions,
    includeCategory,
    includeGroup,
    includeGeneratedAt,
    includeFilterInfo,
    includeEntriesSection,
    includeExtractsSection,
    includeBreakdown,
    includeFooter,
    useCustomHeader,
    selectedHeaderId,
    customHeaderAlign,
    customHeaderShowLogo,
  ],
  () => scheduleRefresh(120),
);

watch([customTitle, customNote, customHeaderTitle, customHeaderSubtitle, customHeaderDetails], () =>
  scheduleRefresh(350),
);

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
  <Modal :open="open" :title="title" max-width-class="max-w-6xl" @close="emit('close')">
    <div class="grid gap-5 lg:grid-cols-[340px_1fr]">
      <!-- Left: Switch Toggles & Custom Header -->
      <div class="space-y-4 rounded-xl border border-border bg-surface-2/60 p-4">
        <!-- Mode switch: En-tête personnalisé -->
        <div class="rounded-xl border border-primary/25 bg-primary-soft/50 p-3">
          <div class="flex items-center justify-between gap-2">
            <div>
              <p class="text-xs font-semibold text-text">Détails personnalisés</p>
              <p class="text-[11px] text-muted">Remplace l'en-tête par défaut</p>
            </div>
            <button
              type="button"
              role="switch"
              :aria-checked="useCustomHeader"
              aria-label="Activer l'en-tête personnalisé"
              class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
              :class="useCustomHeader ? 'bg-primary' : 'bg-border-strong'"
              @click="useCustomHeader = !useCustomHeader"
            >
              <span
                class="inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform"
                :class="useCustomHeader ? 'translate-x-6' : 'translate-x-1'"
              />
            </button>
          </div>
        </div>

        <!-- Custom Header Selector & Editor (when useCustomHeader is ON) -->
        <div v-if="useCustomHeader" class="space-y-3 border-b border-border pb-4">
          <div v-if="savedHeaders.length > 0">
            <label for="pdf-saved-header" class="block text-xs font-medium text-muted">
              Choisir un en-tête enregistré
            </label>
            <select
              id="pdf-saved-header"
              :value="selectedHeaderId"
              class="input mt-1 h-9 text-xs"
              @change="applySelectedHeader(($event.target as HTMLSelectElement).value)"
            >
              <option value="">Personnaliser manuellement</option>
              <option v-for="hdr in savedHeaders" :key="hdr.id" :value="hdr.id">
                {{ hdr.name }}{{ hdr.isDefault ? ' (par défaut)' : '' }}
              </option>
            </select>
          </div>

          <div>
            <label for="pdf-ch-title" class="block text-xs font-medium text-muted">
              Titre de l'en-tête
            </label>
            <input
              id="pdf-ch-title"
              v-model="customHeaderTitle"
              type="text"
              maxlength="140"
              placeholder="Ex. SOCIÉTÉ XYZ"
              class="input mt-1 h-9 text-xs"
            />
          </div>

          <div>
            <label for="pdf-ch-sub" class="block text-xs font-medium text-muted">
              Sous-titre
            </label>
            <input
              id="pdf-ch-sub"
              v-model="customHeaderSubtitle"
              type="text"
              maxlength="160"
              placeholder="Ex. Service Trésorerie"
              class="input mt-1 h-9 text-xs"
            />
          </div>

          <div>
            <label for="pdf-ch-details" class="block text-xs font-medium text-muted">
              Détails / Coordonnées
            </label>
            <textarea
              id="pdf-ch-details"
              v-model="customHeaderDetails"
              rows="2"
              maxlength="500"
              placeholder="Adresse, MF, Téléphone..."
              class="mt-1 w-full rounded-control border border-border-strong bg-surface px-3 py-2 text-xs text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <div class="flex items-center justify-between gap-2 text-xs">
            <span class="text-text">Logo dans l'en-tête</span>
            <button
              type="button"
              role="switch"
              :aria-checked="customHeaderShowLogo"
              class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
              :class="customHeaderShowLogo ? 'bg-primary' : 'bg-border-strong'"
              @click="customHeaderShowLogo = !customHeaderShowLogo"
            >
              <span
                class="inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform"
                :class="customHeaderShowLogo ? 'translate-x-6' : 'translate-x-1'"
              />
            </button>
          </div>
        </div>

        <!-- Standard Header Toggles (when useCustomHeader is OFF) -->
        <div v-else class="space-y-2.5 border-b border-border pb-4">
          <h4 class="text-xs font-semibold uppercase tracking-wider text-muted">
            En-tête par défaut
          </h4>

          <div class="flex items-center justify-between gap-2 text-sm">
            <span class="text-text">Logo de l'entreprise</span>
            <button
              type="button"
              role="switch"
              :aria-checked="includeLogo"
              class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
              :class="includeLogo ? 'bg-primary' : 'bg-border-strong'"
              @click="includeLogo = !includeLogo"
            >
              <span
                class="inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform"
                :class="includeLogo ? 'translate-x-6' : 'translate-x-1'"
              />
            </button>
          </div>

          <div class="flex items-center justify-between gap-2 text-sm">
            <span class="text-text">Nom de l'agence</span>
            <button
              type="button"
              role="switch"
              :aria-checked="includeCompanyName"
              class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
              :class="includeCompanyName ? 'bg-primary' : 'bg-border-strong'"
              @click="includeCompanyName = !includeCompanyName"
            >
              <span
                class="inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform"
                :class="includeCompanyName ? 'translate-x-6' : 'translate-x-1'"
              />
            </button>
          </div>

          <div class="flex items-center justify-between gap-2 text-sm">
            <span class="text-text">Adresse &amp; téléphone</span>
            <button
              type="button"
              role="switch"
              :aria-checked="includeCompanyInfo"
              class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
              :class="includeCompanyInfo ? 'bg-primary' : 'bg-border-strong'"
              @click="includeCompanyInfo = !includeCompanyInfo"
            >
              <span
                class="inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform"
                :class="includeCompanyInfo ? 'translate-x-6' : 'translate-x-1'"
              />
            </button>
          </div>

          <div class="flex items-center justify-between gap-2 text-sm">
            <span class="text-text">Date de génération</span>
            <button
              type="button"
              role="switch"
              :aria-checked="includeGeneratedAt"
              class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
              :class="includeGeneratedAt ? 'bg-primary' : 'bg-border-strong'"
              @click="includeGeneratedAt = !includeGeneratedAt"
            >
              <span
                class="inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform"
                :class="includeGeneratedAt ? 'translate-x-6' : 'translate-x-1'"
              />
            </button>
          </div>

          <div class="pt-1">
            <label for="pdf-custom-title" class="block text-xs font-medium text-muted">
              Titre du document (optionnel)
            </label>
            <input
              id="pdf-custom-title"
              v-model="customTitle"
              type="text"
              maxlength="120"
              placeholder="Titre par défaut"
              class="input mt-1 h-9 text-xs"
            />
          </div>
        </div>

        <!-- Content Toggles -->
        <div class="space-y-2.5">
          <h4 class="text-xs font-semibold uppercase tracking-wider text-muted">
            Contenu du tableau
          </h4>

          <div class="flex items-center justify-between gap-2 text-sm">
            <span class="text-text">Cartes de résumé</span>
            <button
              type="button"
              role="switch"
              :aria-checked="includeSummary"
              class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
              :class="includeSummary ? 'bg-primary' : 'bg-border-strong'"
              @click="includeSummary = !includeSummary"
            >
              <span
                class="inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform"
                :class="includeSummary ? 'translate-x-6' : 'translate-x-1'"
              />
            </button>
          </div>

          <div class="flex items-center justify-between gap-2 text-sm">
            <span class="text-text">Descriptions</span>
            <button
              type="button"
              role="switch"
              :aria-checked="includeDescriptions"
              class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
              :class="includeDescriptions ? 'bg-primary' : 'bg-border-strong'"
              @click="includeDescriptions = !includeDescriptions"
            >
              <span
                class="inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform"
                :class="includeDescriptions ? 'translate-x-6' : 'translate-x-1'"
              />
            </button>
          </div>

          <div v-if="showCategoryToggle" class="flex items-center justify-between gap-2 text-sm">
            <span class="text-text">Colonne Catégorie</span>
            <button
              type="button"
              role="switch"
              :aria-checked="includeCategory"
              class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
              :class="includeCategory ? 'bg-primary' : 'bg-border-strong'"
              @click="includeCategory = !includeCategory"
            >
              <span
                class="inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform"
                :class="includeCategory ? 'translate-x-6' : 'translate-x-1'"
              />
            </button>
          </div>

          <div v-if="showGroupToggle" class="flex items-center justify-between gap-2 text-sm">
            <span class="text-text">Colonne Groupe</span>
            <button
              type="button"
              role="switch"
              :aria-checked="includeGroup"
              class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
              :class="includeGroup ? 'bg-primary' : 'bg-border-strong'"
              @click="includeGroup = !includeGroup"
            >
              <span
                class="inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform"
                :class="includeGroup ? 'translate-x-6' : 'translate-x-1'"
              />
            </button>
          </div>

          <div class="border-t border-border pt-3 space-y-2.5">
            <h4 class="text-xs font-semibold uppercase tracking-wider text-muted">
              Sections du PDF
            </h4>

            <div class="flex items-center justify-between gap-2 text-sm">
              <span class="text-text">Période / filtres</span>
              <button
                type="button"
                role="switch"
                :aria-checked="includeFilterInfo"
                class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
                :class="includeFilterInfo ? 'bg-primary' : 'bg-border-strong'"
                @click="includeFilterInfo = !includeFilterInfo"
              >
                <span
                  class="inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform"
                  :class="includeFilterInfo ? 'translate-x-6' : 'translate-x-1'"
                />
              </button>
            </div>

            <div
              v-if="hasEntriesAndExtractsSection"
              class="flex items-center justify-between gap-2 text-sm"
            >
              <span class="text-text">Section Entrées</span>
              <button
                type="button"
                role="switch"
                :aria-checked="includeEntriesSection"
                class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
                :class="includeEntriesSection ? 'bg-primary' : 'bg-border-strong'"
                @click="includeEntriesSection = !includeEntriesSection"
              >
                <span
                  class="inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform"
                  :class="includeEntriesSection ? 'translate-x-6' : 'translate-x-1'"
                />
              </button>
            </div>

            <div
              v-if="hasEntriesAndExtractsSection"
              class="flex items-center justify-between gap-2 text-sm"
            >
              <span class="text-text">Section Sorties</span>
              <button
                type="button"
                role="switch"
                :aria-checked="includeExtractsSection"
                class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
                :class="includeExtractsSection ? 'bg-primary' : 'bg-border-strong'"
                @click="includeExtractsSection = !includeExtractsSection"
              >
                <span
                  class="inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform"
                  :class="includeExtractsSection ? 'translate-x-6' : 'translate-x-1'"
                />
              </button>
            </div>

            <div v-if="hasBreakdownSection" class="flex items-center justify-between gap-2 text-sm">
              <span class="text-text">Sous-totaux / Répartition</span>
              <button
                type="button"
                role="switch"
                :aria-checked="includeBreakdown"
                class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
                :class="includeBreakdown ? 'bg-primary' : 'bg-border-strong'"
                @click="includeBreakdown = !includeBreakdown"
              >
                <span
                  class="inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform"
                  :class="includeBreakdown ? 'translate-x-6' : 'translate-x-1'"
                />
              </button>
            </div>

            <div class="flex items-center justify-between gap-2 text-sm">
              <span class="text-text">Pied de page (Page X/Y)</span>
              <button
                type="button"
                role="switch"
                :aria-checked="includeFooter"
                class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
                :class="includeFooter ? 'bg-primary' : 'bg-border-strong'"
                @click="includeFooter = !includeFooter"
              >
                <span
                  class="inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform"
                  :class="includeFooter ? 'translate-x-6' : 'translate-x-1'"
                />
              </button>
            </div>
          </div>

          <div class="pt-1">
            <label for="pdf-custom-note" class="block text-xs font-medium text-muted">
              Note / remarque (optionnel)
            </label>
            <textarea
              id="pdf-custom-note"
              v-model="customNote"
              rows="2"
              maxlength="500"
              placeholder="Ex. Document validé par la direction..."
              class="mt-1 w-full rounded-control border border-border-strong bg-surface px-3 py-2 text-xs text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
        </div>
      </div>

      <!-- Right: Clean PDF-Only Preview -->
      <div class="flex flex-col">
        <div
          class="relative flex h-[62dvh] min-h-[340px] max-h-[680px] flex-1 items-center justify-center overflow-hidden rounded-xl border border-border bg-white shadow-inner"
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
            :src="iframeSrc"
            title="Aperçu du document PDF"
            class="h-full w-full border-0 bg-white"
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
