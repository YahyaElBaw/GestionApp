import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { fetchMeApi, loginApi, logoutApi, type AuthUser } from '../api/auth.api';

export const useAuthStore = defineStore('auth', () => {
  const user = ref<AuthUser | null>(null);
  const initialized = ref(false);
  const loading = ref(false);
  let initPromise: Promise<void> | null = null;

  const isAuthenticated = computed(() => user.value !== null);

  async function initAuth(): Promise<void> {
    if (initialized.value) {
      return;
    }
    if (initPromise) {
      return initPromise;
    }

    initPromise = (async () => {
      loading.value = true;
      try {
        user.value = await fetchMeApi();
      } catch {
        user.value = null;
      } finally {
        initialized.value = true;
        loading.value = false;
        initPromise = null;
      }
    })();

    return initPromise;
  }

  async function login(email: string, password: string): Promise<AuthUser> {
    loading.value = true;
    try {
      const authenticatedUser = await loginApi(email, password);
      user.value = authenticatedUser;
      initialized.value = true;
      return authenticatedUser;
    } finally {
      loading.value = false;
    }
  }

  async function logout(): Promise<void> {
    loading.value = true;
    try {
      await logoutApi();
    } catch {
      // Ignore network/401 errors when clearing local session
    } finally {
      user.value = null;
      initialized.value = true;
      loading.value = false;
    }
  }

  function clearSession(): void {
    user.value = null;
    initialized.value = true;
  }

  return {
    user,
    initialized,
    loading,
    isAuthenticated,
    initAuth,
    login,
    logout,
    clearSession,
  };
});
