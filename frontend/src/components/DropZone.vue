<script setup lang="ts">
import { UploadCloud } from 'lucide-vue-next';
import { ref } from 'vue';
import { validateJsonImportFile } from '../utils/import-file';

const props = withDefaults(
  defineProps<{
    disabled?: boolean;
  }>(),
  {
    disabled: false,
  },
);

const emit = defineEmits<{
  (e: 'file-selected', file: File): void;
  (e: 'error', message: string): void;
}>();

const isDragging = ref(false);
const dragDepth = ref(0);
const fileInputRef = ref<HTMLInputElement | null>(null);

function handleFile(file: File | undefined): void {
  if (!file || props.disabled) return;
  const check = validateJsonImportFile(file);
  if (!check.valid) {
    emit('error', check.error ?? 'Fichier invalide.');
    return;
  }
  emit('file-selected', file);
}

function onDragEnter(event: DragEvent): void {
  if (props.disabled) return;
  event.preventDefault();
  dragDepth.value++;
  isDragging.value = true;
}

function onDragOver(event: DragEvent): void {
  if (props.disabled) return;
  event.preventDefault();
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = 'copy';
  }
  isDragging.value = true;
}

function onDragLeave(event: DragEvent): void {
  if (props.disabled) return;
  event.preventDefault();
  dragDepth.value = Math.max(0, dragDepth.value - 1);
  if (dragDepth.value === 0) {
    isDragging.value = false;
  }
}

function onDrop(event: DragEvent): void {
  if (props.disabled) return;
  event.preventDefault();
  dragDepth.value = 0;
  isDragging.value = false;
  const file = event.dataTransfer?.files?.[0];
  handleFile(file);
}

function openFilePicker(): void {
  if (props.disabled) return;
  fileInputRef.value?.click();
}

function onInputChange(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  handleFile(file);
  input.value = '';
}
</script>

<template>
  <div
    role="button"
    tabindex="0"
    class="flex cursor-pointer flex-col items-center justify-center rounded-card border-2 border-dashed px-6 py-12 text-center transition"
    :class="
      isDragging
        ? 'border-primary bg-primary-soft/60 text-primary'
        : 'border-border-strong bg-surface-2/50 text-text hover:border-primary/60 hover:bg-surface-2'
    "
    @dragenter="onDragEnter"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop="onDrop"
    @click="openFilePicker"
    @keydown.enter.prevent="openFilePicker"
    @keydown.space.prevent="openFilePicker"
  >
    <input
      ref="fileInputRef"
      type="file"
      accept=".json,application/json"
      class="hidden"
      :disabled="disabled"
      @change="onInputChange"
    />

    <div
      class="mb-3 flex h-12 w-12 items-center justify-center rounded-pill bg-surface text-primary shadow-card"
    >
      <UploadCloud :size="24" :stroke-width="1.75" />
    </div>
    <p class="text-base font-semibold text-text">
      Glissez votre fichier JSON ici ou cliquez pour choisir
    </p>
    <p class="mt-1 text-xs text-muted">
      Format accepté : <span class="font-mono">.json</span> uniquement — taille max 5 Mo
    </p>
  </div>
</template>
