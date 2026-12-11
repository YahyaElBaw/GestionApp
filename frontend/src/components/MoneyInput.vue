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
  <div class="relative rounded-lg shadow-sm">
    <input
      :id="props.id"
      :value="props.modelValue"
      type="text"
      inputmode="decimal"
      :required="props.required"
      :disabled="props.disabled"
      :placeholder="props.placeholder"
      class="block w-full rounded-lg border border-slate-300 py-2 pl-3.5 pr-16 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 disabled:bg-slate-100"
      @input="onInput"
    />
    <div
      class="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3.5 text-xs font-semibold text-slate-500"
    >
      {{ settingsStore.currency }}
    </div>
  </div>
</template>
