<script setup lang="ts">
import { useSettingsStore } from '../stores/settings';

const props = withDefaults(
  defineProps<{
    modelValue: string;
    id?: string;
    required?: boolean;
    disabled?: boolean;
    placeholder?: string;
  }>(),
  {
    id: 'money-input',
    required: true,
    disabled: false,
    placeholder: '0.000',
  },
);

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void;
}>();

const settingsStore = useSettingsStore();

function onInput(event: Event): void {
  const target = event.target as HTMLInputElement;
  const cleaned = target.value.replace(',', '.').replace(/[^0-9.]/g, '');
  emit('update:modelValue', cleaned);
}
</script>

<template>
  <div class="relative rounded-control shadow-card">
    <input
      :id="props.id"
      :value="props.modelValue"
      type="text"
      inputmode="decimal"
      :required="props.required"
      :disabled="props.disabled"
      :placeholder="props.placeholder"
      class="block w-full rounded-control border border-border-strong bg-surface py-2 pl-3.5 pr-16 text-sm font-medium tabular-nums text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:bg-surface-2"
      @input="onInput"
    />
    <div
      class="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3.5 text-xs font-semibold text-muted"
    >
      {{ settingsStore.currency }}
    </div>
  </div>
</template>
