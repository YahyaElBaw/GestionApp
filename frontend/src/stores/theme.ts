import { defineStore } from 'pinia';
import { ref } from 'vue';

const STORAGE_KEY = 'gestion.theme';

function readStoredTheme(): 'light' | 'dark' | null {
  try {
    const val = window.localStorage.getItem(STORAGE_KEY);
    if (val === 'light' || val === 'dark') {
      return val;
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
  return null;
}

function writeStoredTheme(value: 'light' | 'dark'): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // Ignore storage errors
  }
}

export const useThemeStore = defineStore('theme', () => {
  const isDark = ref(false);

  function applyClass(dark: boolean): void {
    isDark.value = dark;
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', dark);
    }
  }

  function init(): void {
    const stored = readStoredTheme();
    if (stored) {
      applyClass(stored === 'dark');
      return;
    }
    const prefersDark =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyClass(prefersDark);
  }

  function toggle(): void {
    const next = !isDark.value;
    applyClass(next);
    writeStoredTheme(next ? 'dark' : 'light');
  }

  return {
    isDark,
    init,
    toggle,
  };
});
