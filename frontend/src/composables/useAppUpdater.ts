import { onMounted, onUnmounted, ref } from 'vue';
import { useToastStore } from '../stores/toast';

export type UpdaterStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error'
  | 'dev';

export interface UpdaterState {
  status: UpdaterStatus;
  version: string | null;
  percent: number;
  message: string | null;
}

interface ElectronUpdaterBridge {
  isAvailable?: boolean;
  getVersion: () => Promise<string>;
  getStatus: () => Promise<UpdaterState>;
  checkForUpdates: () => Promise<UpdaterState>;
  installUpdate: () => void;
  onStatus: (callback: (payload: UpdaterState) => void) => () => void;
}

function getBridge(): ElectronUpdaterBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { electronUpdater?: ElectronUpdaterBridge }).electronUpdater;
}

const currentVersion = ref<string>('');
const updaterState = ref<UpdaterState>({
  status: 'idle',
  version: null,
  percent: 0,
  message: null,
});

let initialized = false;
let subscriberCount = 0;
let unsubscribe: (() => void) | null = null;

export function useAppUpdater() {
  const bridge = getBridge();
  const isElectronDesktop = Boolean(bridge?.isAvailable);

  onMounted(async () => {
    if (!bridge) return;
    subscriberCount += 1;

    if (!initialized) {
      initialized = true;
      try {
        const [ver, st] = await Promise.all([bridge.getVersion(), bridge.getStatus()]);
        currentVersion.value = ver;
        updaterState.value = st;
      } catch {
        // Ignore IPC startup errors
      }
      unsubscribe = bridge.onStatus((payload) => {
        updaterState.value = payload;
      });
    }
  });

  onUnmounted(() => {
    subscriberCount = Math.max(0, subscriberCount - 1);
    if (subscriberCount === 0 && unsubscribe) {
      unsubscribe();
      unsubscribe = null;
      initialized = false;
    }
  });

  async function checkForUpdates(): Promise<void> {
    if (!bridge) return;
    const toast = useToastStore();
    updaterState.value = { ...updaterState.value, status: 'checking', message: null };
    try {
      const next = await bridge.checkForUpdates();
      if (next) {
        updaterState.value = next;
        if (next.status === 'not-available') {
          toast.success('Votre application est déjà à jour.');
        } else if (next.status === 'dev' && next.message) {
          toast.push(next.message, 'info');
        } else if (next.status === 'error' && next.message) {
          toast.error(next.message);
        }
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erreur lors de la vérification.';
      updaterState.value = {
        ...updaterState.value,
        status: 'error',
        message,
      };
      toast.error(message);
    }
  }

  function installUpdate(): void {
    bridge?.installUpdate();
  }

  return {
    isElectronDesktop,
    currentVersion,
    updaterState,
    checkForUpdates,
    installUpdate,
  };
}
