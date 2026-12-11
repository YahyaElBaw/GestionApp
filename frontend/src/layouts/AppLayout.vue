<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth';
import { useSettingsStore } from '../stores/settings';
import { useToastStore } from '../stores/toast';

interface NavItem {
  label: string;
  to: string;
  adminOnly?: boolean;
}

const allNavItems: NavItem[] = [
  { label: 'Tableau de bord', to: '/' },
  { label: 'Entrées', to: '/entries' },
  { label: 'Sorties', to: '/extracts' },
  { label: 'Catégories', to: '/categories' },
  { label: 'Groupes', to: '/groups' },
  { label: 'Import JSON', to: '/import' },
  { label: "Historique d'import", to: '/import/history' },
  { label: 'Rapports PDF', to: '/reports' },
  { label: 'Utilisateurs', to: '/users', adminOnly: true },
  { label: 'Paramètres', to: '/settings' },
];

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const settingsStore = useSettingsStore();
const toastStore = useToastStore();
const sidebarOpen = ref(false);

onMounted(() => {
  void settingsStore.load();
});

const visibleNavItems = computed(() =>
  allNavItems.filter((item) => !item.adminOnly || authStore.user?.role === 'admin'),
);

function isActive(targetPath: string): boolean {
  return route.path === targetPath;
}

async function handleLogout(): Promise<void> {
  await authStore.logout();
  toastStore.push('Vous êtes déconnecté.', 'info');
  await router.push({ name: 'login' });
}
</script>

<template>
  <div class="flex min-h-screen bg-slate-50 text-slate-900">
    <!-- Mobile backdrop -->
    <div
      v-if="sidebarOpen"
      class="fixed inset-0 z-20 bg-slate-900/40 lg:hidden"
      @click="sidebarOpen = false"
    />

    <!-- Left Sidebar -->
    <aside
      class="fixed inset-y-0 left-0 z-30 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0"
      :class="sidebarOpen ? 'translate-x-0' : '-translate-x-full'"
    >
      <div class="flex h-16 items-center gap-3 border-b border-slate-100 px-6">
        <img
          v-if="settingsStore.logoFullUrl"
          :src="settingsStore.logoFullUrl"
          alt="Logo"
          class="h-9 w-9 rounded-lg object-contain border border-slate-100"
        />
        <div
          v-else
          class="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-sm font-bold text-white"
        >
          G
        </div>
        <div class="min-w-0">
          <p class="truncate text-base font-bold leading-tight text-slate-900">
            {{ settingsStore.companyName }}
          </p>
          <p class="text-xs text-slate-500">Trésorerie</p>
        </div>
      </div>

      <nav class="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        <RouterLink
          v-for="item in visibleNavItems"
          :key="item.to"
          :to="item.to"
          class="flex items-center rounded-lg px-3 py-2.5 text-sm font-medium transition"
          :class="
            isActive(item.to)
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          "
          @click="sidebarOpen = false"
        >
          {{ item.label }}
        </RouterLink>
      </nav>

      <div class="border-t border-slate-100 p-4">
        <div class="mb-3 truncate">
          <div class="flex items-center justify-between gap-2">
            <p class="truncate text-sm font-semibold text-slate-900">
              {{ authStore.user?.name ?? 'Utilisateur' }}
            </p>
            <span
              class="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold"
              :class="
                authStore.user?.role === 'admin'
                  ? 'bg-indigo-100 text-indigo-800'
                  : 'bg-slate-100 text-slate-700'
              "
            >
              {{ authStore.user?.role === 'admin' ? 'Admin' : 'Utilisateur' }}
            </span>
          </div>
          <p class="truncate text-xs text-slate-500">
            {{ authStore.user?.email ?? '' }}
          </p>
        </div>
        <button
          type="button"
          class="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700"
          :disabled="authStore.loading"
          @click="handleLogout"
        >
          Déconnexion
        </button>
      </div>
    </aside>

    <!-- Main Content Area -->
    <div class="flex flex-1 flex-col min-w-0">
      <!-- Mobile Header -->
      <header
        class="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 lg:hidden"
      >
        <button
          type="button"
          class="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          @click="sidebarOpen = !sidebarOpen"
        >
          Menu
        </button>
        <span class="text-base font-bold text-slate-900">Gestion</span>
      </header>

      <main class="flex-1 p-6 lg:p-8">
        <RouterView />
      </main>
    </div>
  </div>
</template>
