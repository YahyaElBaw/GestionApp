<script setup lang="ts">
import { LayoutTemplate, Pencil, Plus, Star, Trash2 } from 'lucide-vue-next';
import { computed, onMounted, ref } from 'vue';
import {
  createHeaderApi,
  deleteHeaderApi,
  fetchHeadersApi,
  updateHeaderApi,
  type HeaderAlignment,
  type PdfHeaderItem,
} from '../api/headers.api';
import { extractApiErrorMessage } from '../api/http';
import ConfirmDialog from '../components/ConfirmDialog.vue';
import Modal from '../components/Modal.vue';
import { useAuthStore } from '../stores/auth';
import { useSettingsStore } from '../stores/settings';
import { useToastStore } from '../stores/toast';

const ACCENT_PRESETS = [
  '#4F46E5',
  '#7C3AED',
  '#059669',
  '#0284C7',
  '#E11D48',
  '#D97706',
  '#0F172A',
];

const authStore = useAuthStore();
const settingsStore = useSettingsStore();
const toastStore = useToastStore();

const isAdmin = computed(() => authStore.user?.role === 'admin');
const items = ref<PdfHeaderItem[]>([]);
const loading = ref(true);

const modalOpen = ref(false);
const editingItem = ref<PdfHeaderItem | null>(null);
const formName = ref('');
const formTitle = ref('');
const formSubtitle = ref('');
const formDetails = ref('');
const formShowLogo = ref(true);
const formAccentColor = ref('#4F46E5');
const formAlignment = ref<HeaderAlignment>('left');
const formIsDefault = ref(false);
const formError = ref<string | null>(null);
const saving = ref(false);

const deletingItem = ref<PdfHeaderItem | null>(null);
const deleting = ref(false);

async function loadHeaders(): Promise<void> {
  loading.value = true;
  try {
    items.value = await fetchHeadersApi();
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, 'Impossible de charger les en-têtes.'));
  } finally {
    loading.value = false;
  }
}

function openCreate(): void {
  editingItem.value = null;
  formName.value = '';
  formTitle.value = settingsStore.companyName || '';
  formSubtitle.value = '';
  formDetails.value = [settingsStore.settings?.address, settingsStore.settings?.phone]
    .filter(Boolean)
    .join(' · ');
  formShowLogo.value = true;
  formAccentColor.value = '#4F46E5';
  formAlignment.value = 'left';
  formIsDefault.value = items.value.length === 0;
  formError.value = null;
  modalOpen.value = true;
}

function openEdit(item: PdfHeaderItem): void {
  editingItem.value = item;
  formName.value = item.name;
  formTitle.value = item.title;
  formSubtitle.value = item.subtitle;
  formDetails.value = item.details;
  formShowLogo.value = item.showLogo;
  formAccentColor.value = item.accentColor || '#4F46E5';
  formAlignment.value = item.alignment || 'left';
  formIsDefault.value = item.isDefault;
  formError.value = null;
  modalOpen.value = true;
}

async function handleSubmit(): Promise<void> {
  formError.value = null;
  const name = formName.value.trim();
  const title = formTitle.value.trim();
  if (!name || !title) {
    formError.value = "Le nom et le titre de l'en-tête sont obligatoires.";
    return;
  }

  saving.value = true;
  try {
    const payload = {
      name,
      title,
      subtitle: formSubtitle.value.trim(),
      details: formDetails.value.trim(),
      showLogo: formShowLogo.value,
      accentColor: formAccentColor.value,
      alignment: formAlignment.value,
      isDefault: formIsDefault.value,
    };
    if (editingItem.value) {
      await updateHeaderApi(editingItem.value.id, payload);
      toastStore.success('En-tête mis à jour.');
    } else {
      await createHeaderApi(payload);
      toastStore.success('En-tête créé.');
    }
    modalOpen.value = false;
    await loadHeaders();
  } catch (err: unknown) {
    formError.value = extractApiErrorMessage(err, "Impossible d'enregistrer l'en-tête.");
  } finally {
    saving.value = false;
  }
}

async function handleDelete(): Promise<void> {
  if (!deletingItem.value) return;
  deleting.value = true;
  try {
    await deleteHeaderApi(deletingItem.value.id);
    toastStore.success('En-tête supprimé.');
    deletingItem.value = null;
    await loadHeaders();
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, "Impossible de supprimer l'en-tête."));
  } finally {
    deleting.value = false;
  }
}

onMounted(() => {
  void loadHeaders();
});
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 class="text-2xl font-bold text-text">En-têtes PDF</h1>
        <p class="mt-1 text-sm text-muted">
          Modèles d'en-tête personnalisés réutilisables lors de l'export PDF.
          <span v-if="!isAdmin" class="italic">
            (Lecture seule — seuls les administrateurs peuvent créer ou modifier des en-têtes.)
          </span>
        </p>
      </div>
      <button v-if="isAdmin" type="button" class="btn btn-primary" @click="openCreate">
        <Plus :size="16" :stroke-width="2" />
        <span>Nouvel en-tête</span>
      </button>
    </div>

    <div v-if="loading" class="grid gap-4 md:grid-cols-2">
      <div v-for="n in 2" :key="n" class="card p-6 space-y-3">
        <div class="skeleton h-4 w-1/3" />
        <div class="skeleton h-20 w-full" />
      </div>
    </div>

    <div
      v-else-if="items.length === 0"
      class="card flex flex-col items-center justify-center p-12 text-center"
    >
      <div class="icon-tile primary mb-4">
        <LayoutTemplate :size="22" :stroke-width="1.75" />
      </div>
      <h2 class="text-base font-semibold text-text">Aucun en-tête personnalisé</h2>
      <p class="mt-1 max-w-md text-sm text-muted">
        {{
          isAdmin
            ? "Créez des modèles d'en-tête pour les sélectionner rapidement dans l'aperçu PDF."
            : "Aucun en-tête personnalisé n'a encore été configuré par un administrateur."
        }}
      </p>
      <button v-if="isAdmin" type="button" class="btn btn-primary mt-4" @click="openCreate">
        <Plus :size="16" :stroke-width="2" />
        <span>Créer un en-tête</span>
      </button>
    </div>

    <div v-else class="grid gap-5 md:grid-cols-2">
      <div v-for="hdr in items" :key="hdr.id" class="card overflow-hidden p-5 space-y-4">
        <div class="flex items-start justify-between gap-3">
          <div class="flex items-center gap-2">
            <h2 class="text-base font-bold text-text">{{ hdr.name }}</h2>
            <span v-if="hdr.isDefault" class="badge info">
              <Star :size="11" :stroke-width="2" />
              Par défaut
            </span>
          </div>
          <div v-if="isAdmin" class="flex items-center gap-1.5">
            <button
              type="button"
              class="btn btn-secondary btn-sm"
              aria-label="Modifier"
              @click="openEdit(hdr)"
            >
              <Pencil :size="14" :stroke-width="1.75" />
              <span>Modifier</span>
            </button>
            <button
              type="button"
              class="btn btn-sm border border-expense/30 bg-surface text-expense hover:bg-expense-soft"
              aria-label="Supprimer"
              @click="deletingItem = hdr"
            >
              <Trash2 :size="14" :stroke-width="1.75" />
            </button>
          </div>
        </div>

        <!-- Live visual mini-preview of the header -->
        <div
          class="overflow-hidden rounded-xl border border-border bg-white p-4 text-slate-900 shadow-sm"
        >
          <div class="mb-3 h-1 w-full rounded-full" :style="{ backgroundColor: hdr.accentColor }" />
          <div
            class="flex items-start gap-3"
            :class="{
              'flex-row': hdr.alignment === 'left',
              'flex-col items-center text-center': hdr.alignment === 'center',
              'flex-row-reverse text-right': hdr.alignment === 'right',
            }"
          >
            <img
              v-if="hdr.showLogo && settingsStore.logoFullUrl"
              :src="settingsStore.logoFullUrl"
              alt="Logo"
              class="h-10 w-10 shrink-0 rounded-lg border border-slate-200 object-contain p-0.5"
            />
            <div class="min-w-0 flex-1">
              <p class="text-sm font-bold text-slate-900">{{ hdr.title }}</p>
              <p
                v-if="hdr.subtitle"
                class="text-xs font-semibold"
                :style="{ color: hdr.accentColor }"
              >
                {{ hdr.subtitle }}
              </p>
              <p v-if="hdr.details" class="mt-1 whitespace-pre-line text-[11px] text-slate-600">
                {{ hdr.details }}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Create / Edit Header Modal (admin only) -->
    <Modal
      :open="modalOpen"
      :title="editingItem ? 'Modifier l’en-tête' : 'Nouvel en-tête PDF'"
      max-width-class="max-w-4xl"
      @close="modalOpen = false"
    >
      <form class="space-y-4" @submit.prevent="handleSubmit">
        <!-- Live Header Design Preview -->
        <div>
          <p class="label">Aperçu en direct</p>
          <div class="overflow-hidden rounded-xl border border-border bg-white p-4 text-slate-900 shadow-sm">
            <div
              class="mb-3 h-1 w-full rounded-full transition-colors"
              :style="{ backgroundColor: formAccentColor }"
            />
            <div
              class="flex items-start gap-3"
              :class="{
                'flex-row': formAlignment === 'left',
                'flex-col items-center text-center': formAlignment === 'center',
                'flex-row-reverse text-right': formAlignment === 'right',
              }"
            >
              <img
                v-if="formShowLogo && settingsStore.logoFullUrl"
                :src="settingsStore.logoFullUrl"
                alt="Logo"
                class="h-11 w-11 shrink-0 rounded-lg border border-slate-200 object-contain p-0.5"
              />
              <div
                v-else-if="formShowLogo"
                class="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-[10px] font-semibold text-slate-400"
              >
                LOGO
              </div>
              <div class="min-w-0 flex-1">
                <p class="text-sm font-bold text-slate-900">
                  {{ formTitle.trim() || 'Titre principal de votre en-tête' }}
                </p>
                <p
                  v-if="formSubtitle.trim()"
                  class="text-xs font-semibold"
                  :style="{ color: formAccentColor }"
                >
                  {{ formSubtitle }}
                </p>
                <p
                  v-if="formDetails.trim()"
                  class="mt-1 whitespace-pre-line text-[11px] text-slate-600"
                >
                  {{ formDetails }}
                </p>
                <p class="mt-1.5 text-[10px] text-slate-400">
                  Période : du 01/12/2026 au 31/12/2026
                </p>
              </div>
            </div>
            <div class="mt-3 border-t border-slate-200 pt-2.5 space-y-1.5 opacity-45">
              <div class="h-2 w-2/5 rounded bg-slate-200" />
              <div class="h-2 w-full rounded bg-slate-100" />
            </div>
          </div>
        </div>

        <div class="grid gap-5 md:grid-cols-2">
          <!-- Left Column -->
          <div class="space-y-4">
            <div>
              <label for="hdr-name" class="label">Nom du modèle</label>
              <input
                id="hdr-name"
                v-model="formName"
                type="text"
                required
                maxlength="80"
                placeholder="Ex. En-tête Officiel"
                class="input"
              />
            </div>

            <div>
              <label for="hdr-title" class="label">Titre principal</label>
              <input
                id="hdr-title"
                v-model="formTitle"
                type="text"
                required
                maxlength="140"
                placeholder="Ex. SOCIÉTÉ GESTION SARL"
                class="input"
              />
            </div>

            <div>
              <label for="hdr-subtitle" class="label">Sous-titre (optionnel)</label>
              <input
                id="hdr-subtitle"
                v-model="formSubtitle"
                type="text"
                maxlength="160"
                placeholder="Ex. Direction Administrative & Financière"
                class="input"
              />
            </div>
          </div>

          <!-- Right Column -->
          <div class="space-y-4">
            <div>
              <label for="hdr-details" class="label">Détails / Coordonnées (optionnel)</label>
              <textarea
                id="hdr-details"
                v-model="formDetails"
                rows="3"
                maxlength="500"
                placeholder="Adresse, Matricule Fiscal, Téléphone, Email..."
                class="w-full rounded-control border border-border-strong bg-surface px-3.5 py-2 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div class="grid gap-4 sm:grid-cols-2">
              <div>
                <label class="label">Alignement</label>
                <div class="grid grid-cols-3 gap-1.5 rounded-xl bg-surface-2 p-1">
                  <button
                    v-for="opt in [
                      { value: 'left', label: 'Gauche' },
                      { value: 'center', label: 'Centré' },
                      { value: 'right', label: 'Droite' },
                    ]"
                    :key="opt.value"
                    type="button"
                    class="rounded-lg py-1.5 text-xs font-semibold transition"
                    :class="
                      formAlignment === opt.value
                        ? 'bg-surface text-text shadow-card'
                        : 'text-muted hover:text-text'
                    "
                    @click="formAlignment = opt.value as HeaderAlignment"
                  >
                    {{ opt.label }}
                  </button>
                </div>
              </div>

              <div>
                <label class="label">Couleur d'accent</label>
                <div class="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    v-for="c in ACCENT_PRESETS"
                    :key="c"
                    type="button"
                    class="h-7 w-7 rounded-full border-2 transition"
                    :style="{ backgroundColor: c }"
                    :class="
                      formAccentColor.toLowerCase() === c.toLowerCase()
                        ? 'border-text scale-110'
                        : 'border-transparent'
                    "
                    @click="formAccentColor = c"
                  />
                  <label
                    class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-2 py-1 text-xs font-mono text-text hover:border-primary/50"
                    title="Couleur personnalisée"
                  >
                    <input
                      v-model="formAccentColor"
                      type="color"
                      aria-label="Couleur personnalisée"
                      class="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                    />
                    <span class="uppercase">{{ formAccentColor }}</span>
                  </label>
                </div>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-6 pt-1">
              <label class="flex cursor-pointer items-center gap-2.5 text-sm text-text">
                <button
                  type="button"
                  role="switch"
                  :aria-checked="formShowLogo"
                  class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
                  :class="formShowLogo ? 'bg-primary' : 'bg-border-strong'"
                  @click="formShowLogo = !formShowLogo"
                >
                  <span
                    class="inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform"
                    :class="formShowLogo ? 'translate-x-6' : 'translate-x-1'"
                  />
                </button>
                <span>Afficher le logo</span>
              </label>

              <label class="flex cursor-pointer items-center gap-2.5 text-sm text-text">
                <button
                  type="button"
                  role="switch"
                  :aria-checked="formIsDefault"
                  class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
                  :class="formIsDefault ? 'bg-primary' : 'bg-border-strong'"
                  @click="formIsDefault = !formIsDefault"
                >
                  <span
                    class="inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform"
                    :class="formIsDefault ? 'translate-x-6' : 'translate-x-1'"
                  />
                </button>
                <span>Définir par défaut</span>
              </label>
            </div>
          </div>
        </div>

        <div
          v-if="formError"
          class="rounded-lg border border-expense/30 bg-expense-soft px-3 py-2 text-xs text-expense"
        >
          {{ formError }}
        </div>

        <div class="flex justify-end gap-3 pt-2">
          <button type="button" class="btn btn-secondary" @click="modalOpen = false">
            Annuler
          </button>
          <button type="submit" class="btn btn-primary" :disabled="saving">
            {{ saving ? 'Enregistrement...' : 'Enregistrer' }}
          </button>
        </div>
      </form>
    </Modal>

    <ConfirmDialog
      :open="deletingItem !== null"
      title="Supprimer l'en-tête"
      :message="deletingItem ? `Voulez-vous supprimer l'en-tête « ${deletingItem.name} » ?` : ''"
      confirm-label="Supprimer"
      danger
      :loading="deleting"
      @confirm="handleDelete"
      @close="deletingItem = null"
    />
  </div>
</template>
