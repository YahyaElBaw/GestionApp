<script setup lang="ts">
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  FolderKanban,
  History,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Settings,
  Sun,
  Tag,
  FileText,
  Upload,
  Users,
  X,
} from 'lucide-vue-next';
import { computed, onMounted, ref, watch, type Component } from 'vue';
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth';
import { useAppUpdater } from '../composables/useAppUpdater';
import { useSettingsStore } from '../stores/settings';
import { useTheme } from '../composables/useTheme';
import { useToastStore } from '../stores/toast';

interface NavItem {
  label: string;
  to: string;
  adminOnly?: boolean;
  icon: Component;
}

const SIDEBAR_COLLAPSED_KEY = 'gestion.sidebarCollapsed';

interface ElectronWindowBridge {
  isElectron?: boolean;
  setTitleBarTheme?: (isDark: boolean) => void;
}

const electronBridge =
  typeof window !== 'undefined'
    ? (window as unknown as { electronWindow?: ElectronWindowBridge }).electronWindow
    : undefined;
const isElectron = Boolean(electronBridge?.isElectron);

function refreshApp(): void {
  window.location.reload();
}

const allNavItems: NavItem[] = [
  { label: 'Tableau de bord', to: '/', icon: LayoutDashboard },
  { label: 'Entrées', to: '/entries', icon: ArrowDownLeft },
  { label: 'Sorties', to: '/extracts', icon: ArrowUpRight },
  { label: 'Catégories', to: '/categories', icon: Tag },
  { label: 'Groupes', to: '/groups', icon: FolderKanban },
  { label: 'Import JSON', to: '/import', icon: Upload },
  { label: "Historique d'import", to: '/import/history', adminOnly: true, icon: History },
  { label: 'Rapports PDF', to: '/reports', icon: FileText },
  { label: 'En-tête', to: '/headers', icon: LayoutTemplate },
  { label: 'Utilisateurs', to: '/users', adminOnly: true, icon: Users },
  { label: 'Paramètres', to: '/settings', icon: Settings },
];

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const settingsStore = useSettingsStore();
const { isDark, toggleTheme } = useTheme();
const toastStore = useToastStore();
const { isElectronDesktop, updaterState, checkForUpdates, installUpdate } = useAppUpdater();

watch(
  isDark,
  (val) => {
    electronBridge?.setTitleBarTheme?.(val);
  },
  { immediate: true },
);

const sidebarOpen = ref(false);
const collapsed = ref(false);

try {
  collapsed.value = window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true';
} catch {
  collapsed.value = false;
}

function toggleCollapsed(): void {
  collapsed.value = !collapsed.value;
  try {
    window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(collapsed.value));
  } catch {
    // Ignore storage errors
  }
}

const visibleNavItems = computed(() =>
  allNavItems.filter((item) => !item.adminOnly || authStore.user?.role === 'admin'),
);

const currentPageTitle = computed(() => {
  if (route.path.startsWith('/groups/')) return 'Détails du groupe';
  const match = allNavItems.find((item) => isActive(item.to));
  return match?.label ?? settingsStore.companyName;
});

function isActive(targetPath: string): boolean {
  if (targetPath === '/groups') {
    return route.path === '/groups' || route.path.startsWith('/groups/');
  }
  return route.path === targetPath;
}

const userInitials = computed(() => {
  const name = authStore.user?.name?.trim() ?? 'U';
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
});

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
  <div class="flex min-h-screen bg-bg text-text">
    <!-- Mobile backdrop -->
    <Transition name="fade">
      <div
        v-if="sidebarOpen"
        class="fixed inset-0 z-30 bg-black/40 backdrop-blur-sm lg:hidden"
        @click="sidebarOpen = false"
      />
    </Transition>

    <!-- Left Sidebar -->
    <aside
      class="fixed inset-y-0 left-0 z-40 flex flex-col border-r border-border bg-surface transition-all duration-base ease-smooth lg:sticky lg:top-0 lg:h-screen lg:shrink-0 lg:translate-x-0"
      :class="[
        collapsed ? 'lg:w-[72px]' : 'lg:w-[248px]',
        sidebarOpen ? 'w-[248px] translate-x-0 shadow-popover' : 'w-[248px] -translate-x-full',
      ]"
    >
      <div
        class="flex h-16 shrink-0 items-center justify-between border-b border-border px-4"
        :class="collapsed ? 'lg:justify-center lg:px-2' : ''"
      >
        <button
          type="button"
          title="Actualiser l'application"
          style="-webkit-app-region: no-drag"
          class="flex min-w-0 cursor-pointer items-center gap-3 rounded-control px-1.5 py-1 text-left transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          @click="refreshApp"
        >
          <img
            v-if="settingsStore.logoFullUrl"
            :src="settingsStore.logoFullUrl"
            alt="Logo"
            class="h-9 w-9 shrink-0 rounded-control border border-border object-contain p-0.5"
          />
          <div
            v-else
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-primary text-sm font-bold text-white shadow-card"
          >
            G
          </div>
          <div v-if="!collapsed" class="min-w-0">
            <p class="truncate text-sm font-semibold leading-tight text-text">
              {{ settingsStore.companyName }}
            </p>
            <p class="text-[11px] font-medium text-muted">Trésorerie</p>
          </div>
        </button>

        <button
          type="button"
          class="rounded-control p-1.5 text-muted hover:bg-surface-2 hover:text-text lg:hidden"
          aria-label="Fermer le menu"
          @click="sidebarOpen = false"
        >
          <X :size="18" :stroke-width="1.75" />
        </button>
      </div>

      <nav class="flex-1 space-y-1 overflow-y-auto px-2.5 py-4" aria-label="Navigation principale">
        <RouterLink
          v-for="item in visibleNavItems"
          :key="item.to"
          :to="item.to"
          :title="collapsed ? item.label : undefined"
          class="group flex items-center gap-3 rounded-control px-3 py-2.5 text-sm font-medium transition-colors duration-fast"
          :class="[
            collapsed ? 'lg:justify-center lg:px-2' : '',
            isActive(item.to)
              ? 'bg-primary-soft text-primary'
              : 'text-muted hover:bg-surface-2 hover:text-text',
          ]"
          @click="sidebarOpen = false"
        >
          <component
            :is="item.icon"
            :size="20"
            :stroke-width="1.75"
            class="shrink-0"
            :class="isActive(item.to) ? 'text-primary' : 'text-muted group-hover:text-text'"
          />
          <span v-if="!collapsed" class="truncate">{{ item.label }}</span>
        </RouterLink>
      </nav>

      <div class="shrink-0 border-t border-border bg-surface-2/50 p-3">
        <div class="mb-2.5 flex items-center gap-2.5" :class="collapsed ? 'lg:justify-center' : ''">
          <div
            class="flex h-8 w-8 shrink-0 items-center justify-center rounded-pill bg-primary-soft text-xs font-semibold text-primary"
          >
            {{ userInitials }}
          </div>
          <div v-if="!collapsed" class="min-w-0 flex-1">
            <div class="flex items-center justify-between gap-1.5">
              <p class="truncate text-xs font-semibold text-text">
                {{ authStore.user?.name ?? 'Utilisateur' }}
              </p>
              <span
                class="shrink-0 rounded-pill px-2 py-0.5 text-[10px] font-medium"
                :class="
                  authStore.user?.role === 'admin'
                    ? 'bg-primary-soft text-primary'
                    : 'bg-surface-2 text-muted'
                "
              >
                {{ authStore.user?.role === 'admin' ? 'Admin' : 'Utilisateur' }}
              </span>
            </div>
            <p class="truncate text-[11px] text-muted">
              {{ authStore.user?.email ?? '' }}
            </p>
          </div>
        </div>
        <button
          type="button"
          :title="collapsed ? 'Déconnexion' : undefined"
          class="flex w-full items-center justify-center gap-2 rounded-control border border-border bg-surface px-3 py-2 text-xs font-medium text-text shadow-card hover:border-expense/40 hover:bg-expense-soft hover:text-expense"
          :disabled="authStore.loading"
          @click="handleLogout"
        >
          <LogOut :size="15" :stroke-width="1.75" />
          <span v-if="!collapsed">Déconnexion</span>
        </button>
      </div>
    </aside>

    <!-- Main Content Area -->
    <div class="flex min-w-0 flex-1 flex-col">
      <!-- Sticky Topbar -->
      <header
        :style="isElectron ? '-webkit-app-region: drag' : undefined"
        :class="isElectron ? 'pr-[148px]' : 'sm:px-6'"
        class="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-border bg-surface/90 px-4 backdrop-blur-md"
      >
        <div class="flex items-center gap-3" style="-webkit-app-region: no-drag">
          <button
            type="button"
            class="inline-flex h-9 w-9 items-center justify-center rounded-control border border-border bg-surface text-text hover:bg-surface-2 lg:hidden"
            aria-label="Ouvrir le menu"
            @click="sidebarOpen = !sidebarOpen"
          >
            <Menu :size="18" :stroke-width="1.75" />
          </button>

          <button
            type="button"
            class="hidden h-9 w-9 items-center justify-center rounded-control border border-border bg-surface text-muted hover:bg-surface-2 hover:text-text lg:inline-flex"
            :aria-label="collapsed ? 'Déplier la barre latérale' : 'Réduire la barre latérale'"
            @click="toggleCollapsed"
          >
            <PanelLeftOpen v-if="collapsed" :size="18" :stroke-width="1.75" />
            <PanelLeftClose v-else :size="18" :stroke-width="1.75" />
          </button>

          <h2 class="text-base font-semibold tracking-tight text-text">
            {{ currentPageTitle }}
          </h2>
        </div>

        <div class="flex items-center gap-2" style="-webkit-app-region: no-drag">
          <button
            v-if="isElectronDesktop && updaterState.status === 'downloaded'"
            type="button"
            class="inline-flex h-9 items-center gap-1.5 rounded-control bg-primary px-3 text-xs font-semibold text-white shadow-card hover:brightness-110"
            @click="installUpdate"
          >
            <Download :size="15" :stroke-width="1.75" />
            <span>Installer MÀJ v{{ updaterState.version }}</span>
          </button>

          <span
            v-else-if="isElectronDesktop && updaterState.status === 'downloading'"
            class="inline-flex h-9 items-center gap-1.5 rounded-control border border-primary/30 bg-primary-soft px-3 text-xs font-semibold text-primary"
          >
            <RefreshCw :size="14" class="animate-spin" />
            <span>MÀJ {{ updaterState.percent }}%</span>
          </span>

          <button
            v-else-if="isElectronDesktop"
            type="button"
            title="Vérifier les mises à jour"
            class="inline-flex h-9 items-center gap-1.5 rounded-control border border-border bg-surface px-2.5 text-xs font-medium text-muted hover:bg-surface-2 hover:text-text"
            :disabled="updaterState.status === 'checking'"
            @click="checkForUpdates"
          >
            <RefreshCw
              :size="15"
              :stroke-width="1.75"
              :class="updaterState.status === 'checking' ? 'animate-spin text-primary' : ''"
            />
            <span class="hidden sm:inline">
              {{ updaterState.status === 'checking' ? 'Vérification...' : 'Mise à jour' }}
            </span>
          </button>

          <button
            type="button"
            class="inline-flex h-9 w-9 items-center justify-center rounded-control border border-border bg-surface text-muted hover:bg-surface-2 hover:text-text"
            :aria-label="isDark ? 'Passer au thème clair' : 'Passer au thème sombre'"
            @click="toggleTheme($event)"
          >
            <Sun v-if="isDark" :size="18" :stroke-width="1.75" />
            <Moon v-else :size="18" :stroke-width="1.75" />
          </button>
        </div>
      </header>

      <main class="mx-auto w-full max-w-[1360px] flex-1 p-4 sm:p-6">
        <RouterView v-slot="{ Component: routeComponent }">
          <Transition name="page" mode="out-in">
            <component :is="routeComponent" />
          </Transition>
        </RouterView>
      </main>
    </div>
  </div>
</template>
