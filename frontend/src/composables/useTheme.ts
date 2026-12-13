import { ref } from 'vue';

export type ThemePreference = 'light' | 'dark' | 'system';

const KEY = 'gestion-theme';

const read = (): string | null => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};

const save = (v: string): void => {
  try {
    localStorage.setItem(KEY, v);
  } catch {
    // Ignore storage errors
  }
};

const clearSaved = (): void => {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Ignore storage errors
  }
};

const systemDark = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-color-scheme: dark)').matches;

const stored = read();
export const themePreference = ref<ThemePreference>(
  stored === 'light' || stored === 'dark' ? stored : 'system',
);
export const isDark = ref(stored ? stored === 'dark' : systemDark());

const apply = (d: boolean): void => {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', d);
  }
};

apply(isDark.value);

async function transitionTo(next: boolean, e?: MouseEvent): Promise<void> {
  const reduce =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => { ready: Promise<void> };
  };

  if (!doc.startViewTransition || reduce) {
    document.documentElement.classList.add('theme-anim');
    apply(next);
    isDark.value = next;
    setTimeout(() => document.documentElement.classList.remove('theme-anim'), 400);
    return;
  }

  const x = e?.clientX ?? window.innerWidth - 40;
  const y = e?.clientY ?? 34;
  const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  await doc.startViewTransition(() => {
    apply(next);
    isDark.value = next;
  }).ready;

  document.documentElement.animate(
    { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
    {
      duration: 550,
      easing: 'cubic-bezier(0.2, 0, 0, 1)',
      pseudoElement: '::view-transition-new(root)',
    },
  );
}

export async function toggleTheme(e?: MouseEvent): Promise<void> {
  const next = !isDark.value;
  themePreference.value = next ? 'dark' : 'light';
  save(themePreference.value);
  await transitionTo(next, e);
}

export async function setThemePreference(pref: ThemePreference, e?: MouseEvent): Promise<void> {
  themePreference.value = pref;
  if (pref === 'system') {
    clearSaved();
    await transitionTo(systemDark(), e);
  } else {
    save(pref);
    await transitionTo(pref === 'dark', e);
  }
}

export function useTheme() {
  return {
    isDark,
    themePreference,
    toggleTheme,
    setThemePreference,
  };
}
