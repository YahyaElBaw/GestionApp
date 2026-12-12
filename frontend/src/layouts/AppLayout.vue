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
  icon: string;
}

const allNavItems: NavItem[] = [
  { label: 'Tableau de bord', to: '/', icon: 'dashboard' },
  { label: 'Entrées', to: '/entries', icon: 'entries' },
  { label: 'Sorties', to: '/extracts', icon: 'extracts' },
  { label: 'Catégories', to: '/categories', icon: 'categories' },
  { label: 'Groupes', to: '/groups', icon: 'groups' },
  { label: 'Import JSON', to: '/import', icon: 'import' },
  { label: "Historique d'import", to: '/import/history', icon: 'history' },
  { label: 'Rapports PDF', to: '/reports', icon: 'reports' },
  { label: 'Utilisateurs', to: '/users', adminOnly: true, icon: 'users' },
  { label: 'Paramètres', to: '/settings', icon: 'settings' },
];

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const settingsStore = useSettingsStore();
const toastStore = useToastStore();
const sidebarOpen = ref(false);

const visibleNavItems = computed(() =>
  allNavItems.filter((item) => !item.adminOnly || authStore.user?.role === 'admin'),
);

function isActive(targetPath: string): boolean {
  if (targetPath === '/groups') {
    return route.path === '/groups' || route.path.startsWith('/groups/');
  }
  return route.path === targetPath;
}

async function handleLogout(): Promise<void> {
  await authStore.logout();
  toastStore.push('Vous êtes déconnecté.', 'info');
  await router.push({ name: 'login' });
}

onMounted(() => {
  void settingsStore.load();
});
</script>

<template>
  <div class="flex min-h-screen bg-slate-50/80 text-slate-900">
    <!-- Mobile backdrop -->
    <div
      v-if="sidebarOpen"
      class="fixed inset-0 z-20 bg-slate-900/40 backdrop-blur-xs lg:hidden"
      @click="sidebarOpen = false"
    />

    <!-- Left Sidebar -->
    <aside
      class="fixed inset-y-0 left-0 z-30 flex w-64 flex-col border-r border-slate-200/80 bg-white transition-transform duration-200 lg:static lg:translate-x-0"
      :class="sidebarOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'"
    >
      <div class="flex h-16 items-center gap-3 border-b border-slate-100 px-5">
        <img
          v-if="settingsStore.logoFullUrl"
          :src="settingsStore.logoFullUrl"
          alt="Logo"
          class="h-9 w-9 rounded-xl border border-slate-100 object-contain p-0.5"
        />
        <div
          v-else
          class="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-slate-900 to-indigo-950 text-sm font-bold text-white shadow-sm"
        >
          G
        </div>
        <div class="min-w-0">
          <p class="truncate text-base font-bold leading-tight text-slate-900">
            {{ settingsStore.companyName }}
          </p>
          <p class="text-[11px] font-medium text-slate-400">Trésorerie</p>
        </div>
      </div>

      <nav class="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        <RouterLink
          v-for="item in visibleNavItems"
          :key="item.to"
          :to="item.to"
          class="group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all"
          :class="
            isActive(item.to)
              ? 'bg-slate-900 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
          "
          @click="sidebarOpen = false"
        >
          <span
            class="h-1.5 w-1.5 rounded-full transition-all"
            :class="
              isActive(item.to)
                ? 'bg-indigo-400 scale-125'
                : 'bg-slate-300 group-hover:bg-slate-500'
            "
          />
          <span>{{ item.label }}</span>
        </RouterLink>
      </nav>

      <div class="border-t border-slate-100 bg-slate-50/50 p-4">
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
                  : 'bg-slate-200 text-slate-700'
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
          class="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
          :disabled="authStore.loading"
          @click="handleLogout"
        >
          Déconnexion
        </button>
      </div>
    </aside>

    <!-- Main Content Area -->
    <div class="flex min-w-0 flex-1 flex-col">
      <!-- Mobile Header -->
      <header
        class="sticky top-0 z-10 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-md lg:hidden"
      >
        <button
          type="button"
          class="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
          @click="sidebarOpen = !sidebarOpen"
        >
          Menu
        </button>
        <span class="text-base font-bold text-slate-900">{{ settingsStore.companyName }}</span>
      </header>

      <main class="mx-auto w-full max-w-7xl flex-1 p-5 sm:p-6 lg:p-8">
        <RouterView />
      </main>
    </div>
  </div>
</template>
