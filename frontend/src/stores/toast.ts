import { defineStore } from 'pinia';
import { ref } from 'vue';

export type ToastType = 'success' | 'error' | 'info';

export interface ToastItem {
  id: number;
  type: ToastType;
  message: string;
}

export const useToastStore = defineStore('toast', () => {
  const items = ref<ToastItem[]>([]);
  let nextId = 1;

  function remove(id: number): void {
    items.value = items.value.filter((item) => item.id !== id);
  }

  function push(message: string, type: ToastType = 'info', durationMs = 4000): number {
    const id = nextId++;
    items.value.push({ id, type, message });
    if (durationMs > 0) {
      setTimeout(() => remove(id), durationMs);
    }
    return id;
  }

  function success(message: string): number {
    return push(message, 'success');
  }

  function error(message: string): number {
    return push(message, 'error', 5000);
  }

  return {
    items,
    push,
    success,
    error,
    remove,
  };
});
