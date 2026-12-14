<script setup lang="ts">
import { X } from 'lucide-vue-next';
import { onMounted, onUnmounted } from 'vue';

const props = withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    maxWidthClass?: string;
  }>(),
  {
    maxWidthClass: 'max-w-xl',
  },
);

const emit = defineEmits<{
  (e: 'close'): void;
}>();

function handleKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && props.open) {
    emit('close');
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
});
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div
        v-if="open"
        class="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto p-3 sm:p-5"
        role="dialog"
        aria-modal="true"
      >
        <div class="fixed inset-0 bg-black/50 backdrop-blur-sm" @click="emit('close')" />

        <Transition name="scale-in" appear>
          <div
            class="relative z-10 flex max-h-[calc(100dvh-1.5rem)] w-full flex-col overflow-hidden rounded-card border border-border bg-surface text-text shadow-popover sm:max-h-[calc(100dvh-2.5rem)]"
            :class="maxWidthClass"
          >
            <div
              class="flex shrink-0 items-center justify-between border-b border-border px-5 pb-3 pt-4 sm:px-6 sm:pb-4 sm:pt-5"
            >
              <h3 class="text-base font-semibold tracking-tight text-text">{{ title }}</h3>
              <button
                type="button"
                class="flex h-8 w-8 items-center justify-center rounded-control text-muted hover:bg-surface-2 hover:text-text"
                aria-label="Fermer"
                @click="emit('close')"
              >
                <X :size="18" :stroke-width="1.75" />
              </button>
            </div>

            <div class="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-4 sm:px-6 sm:pb-6">
              <slot />
            </div>
          </div>
        </Transition>
      </div>
    </Transition>
  </Teleport>
</template>
