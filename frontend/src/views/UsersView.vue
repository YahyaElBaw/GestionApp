<script setup lang="ts">
import { Copy, Eye, EyeOff, KeyRound } from 'lucide-vue-next';
import { computed, onMounted, ref } from 'vue';
import type { UserRole } from '../api/auth.api';
import { extractApiErrorMessage } from '../api/http';
import {
  createUserApi,
  deleteUserApi,
  fetchUsersApi,
  revealAllUserPasswordsApi,
  revealUserPasswordApi,
  updateUserApi,
  type UserItem,
} from '../api/users.api';
import ConfirmDialog from '../components/ConfirmDialog.vue';
import DataTable from '../components/DataTable.vue';
import Modal from '../components/Modal.vue';
import { useAuthStore } from '../stores/auth';
import { useToastStore } from '../stores/toast';
import { formatDateDisplay } from '../utils/date';

const authStore = useAuthStore();
const toastStore = useToastStore();

const users = ref<UserItem[]>([]);
const loading = ref(true);
const loadError = ref<string | null>(null);
const page = ref(1);
const limit = 20;

const paginatedUsers = computed(() => {
  const start = (page.value - 1) * limit;
  return users.value.slice(start, start + limit);
});

// Add / Edit modal state
const modalOpen = ref(false);
const editingUser = ref<UserItem | null>(null);
const formName = ref('');
const formEmail = ref('');
const formRole = ref<UserRole>('user');
const formPassword = ref('');
const showFormPassword = ref(false);
const formError = ref<string | null>(null);
const saving = ref(false);

// Delete confirmation state
const deletingUser = ref<UserItem | null>(null);
const deleting = ref(false);

// Reveal password state
const revealTargetUser = ref<UserItem | null>(null);
const revealAdminPassword = ref('');
const showRevealAdminPassword = ref(false);
const revealedPassword = ref<string | null>(null);
const revealError = ref<string | null>(null);
const revealing = ref(false);

function openRevealModal(user: UserItem): void {
  revealTargetUser.value = user;
  revealAdminPassword.value = '';
  showRevealAdminPassword.value = false;
  revealedPassword.value = null;
  revealError.value = null;
}

function closeRevealModal(): void {
  revealTargetUser.value = null;
  revealAdminPassword.value = '';
  showRevealAdminPassword.value = false;
  revealedPassword.value = null;
  revealError.value = null;
}

// Bulk unlock all passwords state
const allPasswordsUnlocked = ref(false);
const revealedPasswordsMap = ref<Record<string, string | null>>({});
const unlockAllModalOpen = ref(false);
const unlockAllAdminPassword = ref('');
const showUnlockAllPassword = ref(false);
const unlockAllError = ref<string | null>(null);
const unlockingAll = ref(false);

function openUnlockAllModal(): void {
  unlockAllAdminPassword.value = '';
  showUnlockAllPassword.value = false;
  unlockAllError.value = null;
  unlockAllModalOpen.value = true;
}

function hideAllPasswords(): void {
  allPasswordsUnlocked.value = false;
  revealedPasswordsMap.value = {};
}

async function handleUnlockAllPasswords(): Promise<void> {
  if (!unlockAllAdminPassword.value) {
    unlockAllError.value = 'Veuillez saisir votre mot de passe administrateur.';
    return;
  }
  unlockingAll.value = true;
  unlockAllError.value = null;
  try {
    revealedPasswordsMap.value = await revealAllUserPasswordsApi(unlockAllAdminPassword.value);
    allPasswordsUnlocked.value = true;
    unlockAllModalOpen.value = false;
    unlockAllAdminPassword.value = '';
  } catch (err: unknown) {
    unlockAllError.value = extractApiErrorMessage(err, 'Mot de passe administrateur incorrect.');
  } finally {
    unlockingAll.value = false;
  }
}

async function copyText(value: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(value);
    toastStore.success('Mot de passe copié.');
  } catch {
    toastStore.error('Impossible de copier automatiquement.');
  }
}

function switchToEditFromReveal(): void {
  const target = revealTargetUser.value;
  closeRevealModal();
  if (target) {
    openEditModal(target);
  }
}

async function handleRevealPassword(): Promise<void> {
  if (!revealTargetUser.value) return;
  if (!revealAdminPassword.value) {
    revealError.value = 'Veuillez saisir votre mot de passe administrateur.';
    return;
  }
  revealing.value = true;
  revealError.value = null;
  try {
    revealedPassword.value = await revealUserPasswordApi(
      revealTargetUser.value.id,
      revealAdminPassword.value,
    );
  } catch (err: unknown) {
    revealError.value = extractApiErrorMessage(err, 'Mot de passe administrateur incorrect.');
  } finally {
    revealing.value = false;
  }
}

async function copyRevealedPassword(): Promise<void> {
  if (!revealedPassword.value) return;
  try {
    await navigator.clipboard.writeText(revealedPassword.value);
    toastStore.success('Mot de passe copié.');
  } catch {
    toastStore.error('Impossible de copier automatiquement.');
  }
}

const isEditingSelf = computed(
  () => editingUser.value !== null && editingUser.value.id === authStore.user?.id,
);

function formatCreatedAt(iso?: string): string {
  if (!iso) {
    return '—';
  }
  try {
    return formatDateDisplay(iso);
  } catch {
    return '—';
  }
}

async function loadUsers(): Promise<void> {
  loading.value = true;
  loadError.value = null;
  try {
    const res = await fetchUsersApi();
    users.value = res.items;
  } catch (err: unknown) {
    loadError.value = extractApiErrorMessage(
      err,
      'Impossible de charger la liste des utilisateurs.',
    );
  } finally {
    loading.value = false;
  }
}

function openCreateModal(): void {
  editingUser.value = null;
  formName.value = '';
  formEmail.value = '';
  formRole.value = 'user';
  formPassword.value = '';
  formError.value = null;
  modalOpen.value = true;
}

function openEditModal(user: UserItem): void {
  editingUser.value = user;
  formName.value = user.name;
  formEmail.value = user.email;
  formRole.value = user.role;
  formPassword.value = '';
  formError.value = null;
  modalOpen.value = true;
}

function closeModal(): void {
  if (!saving.value) {
    modalOpen.value = false;
  }
}

async function handleSave(): Promise<void> {
  formError.value = null;
  const name = formName.value.trim();
  const email = formEmail.value.trim().toLowerCase();
  const password = formPassword.value;

  if (!name || !email) {
    formError.value = 'Le nom et l’adresse e-mail sont obligatoires.';
    return;
  }

  if (!editingUser.value && password.length < 6) {
    formError.value = 'Le mot de passe doit contenir au moins 6 caractères.';
    return;
  }

  if (editingUser.value && password.length > 0 && password.length < 6) {
    formError.value = 'Le nouveau mot de passe doit contenir au moins 6 caractères.';
    return;
  }

  saving.value = true;
  try {
    if (editingUser.value) {
      const updated = await updateUserApi(editingUser.value.id, {
        name,
        email,
        role: formRole.value,
        ...(password.length > 0 ? { password } : {}),
      });
      if (updated.id === authStore.user?.id && authStore.user) {
        authStore.user = {
          id: updated.id,
          name: updated.name,
          email: updated.email,
          role: updated.role,
        };
      }
      if (password.length > 0 && allPasswordsUnlocked.value) {
        revealedPasswordsMap.value = {
          ...revealedPasswordsMap.value,
          [updated.id]: password,
        };
      }
      toastStore.success('Utilisateur mis à jour avec succès.');
    } else {
      const created = await createUserApi({
        name,
        email,
        password,
        role: formRole.value,
      });
      if (allPasswordsUnlocked.value) {
        revealedPasswordsMap.value = {
          ...revealedPasswordsMap.value,
          [created.id]: password,
        };
      }
      toastStore.success('Utilisateur créé avec succès.');
    }
    modalOpen.value = false;
    await loadUsers();
  } catch (err: unknown) {
    formError.value = extractApiErrorMessage(err, "Impossible d'enregistrer l'utilisateur.");
  } finally {
    saving.value = false;
  }
}

function confirmDelete(user: UserItem): void {
  deletingUser.value = user;
}

async function handleDelete(): Promise<void> {
  if (!deletingUser.value) {
    return;
  }
  deleting.value = true;
  try {
    await deleteUserApi(deletingUser.value.id);
    toastStore.success('Utilisateur supprimé.');
    deletingUser.value = null;
    await loadUsers();
  } catch (err: unknown) {
    toastStore.error(extractApiErrorMessage(err, "Impossible de supprimer l'utilisateur."));
  } finally {
    deleting.value = false;
  }
}

onMounted(() => {
  void loadUsers();
});
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 class="text-2xl font-bold text-text">Utilisateurs</h1>
        <p class="mt-1 text-sm text-muted">
          Gérez les comptes ayant accès à l'application et leurs rôles.
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2.5">
        <button
          v-if="!allPasswordsUnlocked"
          type="button"
          class="btn btn-secondary"
          @click="openUnlockAllModal"
        >
          <Eye :size="16" :stroke-width="1.75" />
          <span>Afficher les mots de passe</span>
        </button>
        <button v-else type="button" class="btn btn-secondary" @click="hideAllPasswords">
          <EyeOff :size="16" :stroke-width="1.75" />
          <span>Masquer les mots de passe</span>
        </button>
        <button type="button" class="btn btn-primary" @click="openCreateModal">
          + Nouvel utilisateur
        </button>
      </div>
    </div>

    <div
      v-if="loadError"
      class="rounded-xl border border-expense/30 bg-expense-soft p-4 text-sm text-expense"
    >
      {{ loadError }}
    </div>

    <DataTable
      :loading="loading"
      :empty="users.length === 0"
      :total="users.length"
      :page="page"
      :limit="limit"
      paginated
      empty-message="Aucun utilisateur trouvé."
      @page-change="page = $event"
    >
      <table class="min-w-full divide-y divide-border text-left text-sm">
          <thead class="bg-surface-2 text-xs font-semibold uppercase tracking-wide text-muted">
            <tr>
              <th class="px-6 py-3.5">Nom</th>
              <th class="px-6 py-3.5">Adresse e-mail</th>
              <th class="px-6 py-3.5">Rôle</th>
              <th class="px-6 py-3.5">Créé le</th>
              <th v-if="allPasswordsUnlocked" class="px-6 py-3.5">Mot de passe</th>
              <th class="px-6 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-border bg-surface">
            <tr v-for="item in paginatedUsers" :key="item.id" class="transition hover:bg-surface-2/60">
              <td class="px-6 py-4 font-medium text-text">
                <div class="flex items-center gap-2">
                  <span>{{ item.name }}</span>
                  <span
                    v-if="item.id === authStore.user?.id"
                    class="rounded-full bg-surface-2 px-2 py-0.5 text-xs font-semibold text-muted"
                  >
                    Vous
                  </span>
                </div>
              </td>
              <td class="px-6 py-4 text-muted">{{ item.email }}</td>
              <td class="px-6 py-4">
                <span
                  class="inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold"
                  :class="
                    item.role === 'admin'
                      ? 'bg-primary-soft text-primary'
                      : 'bg-surface-2 text-text'
                  "
                >
                  {{ item.role === 'admin' ? 'Administrateur' : 'Utilisateur' }}
                </span>
              </td>
              <td class="px-6 py-4 font-mono text-xs text-muted">
                {{ formatCreatedAt(item.createdAt) }}
              </td>
              <td v-if="allPasswordsUnlocked" class="px-6 py-4">
                <div
                  v-if="revealedPasswordsMap[item.id]"
                  class="inline-flex items-center gap-2 rounded-lg border border-border bg-surface-2 px-2.5 py-1"
                >
                  <code class="font-mono text-xs font-semibold text-text select-all">
                    {{ revealedPasswordsMap[item.id] }}
                  </code>
                  <button
                    type="button"
                    class="text-muted hover:text-primary"
                    title="Copier le mot de passe"
                    aria-label="Copier le mot de passe"
                    @click="copyText(revealedPasswordsMap[item.id]!)"
                  >
                    <Copy :size="13" :stroke-width="1.75" />
                  </button>
                </div>
                <button
                  v-else
                  type="button"
                  class="text-xs font-medium text-warning underline hover:opacity-80"
                  @click="openEditModal(item)"
                >
                  Non défini (Définir)
                </button>
              </td>
              <td class="px-6 py-4 text-right">
                <div class="inline-flex items-center gap-2">
                  <button
                    type="button"
                    class="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-text transition hover:bg-surface-2"
                    title="Voir le mot de passe"
                    @click="openRevealModal(item)"
                  >
                    <Eye :size="14" :stroke-width="1.75" />
                    <span>Mot de passe</span>
                  </button>
                  <button
                    type="button"
                    class="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-text transition hover:bg-surface-2"
                    @click="openEditModal(item)"
                  >
                    Modifier
                  </button>
                  <button
                    type="button"
                    class="rounded-lg border border-expense/30 px-3 py-1.5 text-xs font-semibold text-expense transition hover:bg-expense-soft disabled:cursor-not-allowed disabled:opacity-40"
                    :disabled="item.id === authStore.user?.id"
                    :title="
                      item.id === authStore.user?.id
                        ? 'Vous ne pouvez pas supprimer votre propre compte'
                        : 'Supprimer cet utilisateur'
                    "
                    @click="confirmDelete(item)"
                  >
                    Supprimer
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
    </DataTable>

    <!-- Create / Edit User Modal -->
    <Modal
      :open="modalOpen"
      :title="editingUser ? 'Modifier l’utilisateur' : 'Nouvel utilisateur'"
      @close="closeModal"
    >
      <form class="space-y-4" @submit.prevent="handleSave">
        <div
          v-if="formError"
          class="rounded-lg border border-expense/30 bg-expense-soft px-4 py-3 text-sm text-expense"
          role="alert"
        >
          {{ formError }}
        </div>

        <div>
          <label for="user-name" class="block text-sm font-medium text-text"> Nom complet </label>
          <input
            id="user-name"
            v-model="formName"
            type="text"
            required
            maxlength="100"
            placeholder="Ex. Yahya ElBaw"
            class="mt-1 block w-full rounded-lg border border-border-strong px-3.5 py-2 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>

        <div>
          <label for="user-email" class="block text-sm font-medium text-text">
            Adresse e-mail
          </label>
          <input
            id="user-email"
            v-model="formEmail"
            type="email"
            required
            placeholder="exemple@domaine.com"
            class="mt-1 block w-full rounded-lg border border-border-strong px-3.5 py-2 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>

        <div>
          <label for="user-role" class="block text-sm font-medium text-text"> Rôle </label>
          <select
            id="user-role"
            v-model="formRole"
            :disabled="isEditingSelf"
            class="mt-1 block w-full rounded-lg border border-border-strong bg-surface px-3.5 py-2 text-sm text-text focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:bg-surface-2 disabled:text-muted"
          >
            <option value="user">Utilisateur</option>
            <option value="admin">Administrateur</option>
          </select>
          <p v-if="isEditingSelf" class="mt-1 text-xs text-subtle">
            Vous ne pouvez pas retirer vos propres droits administrateur.
          </p>
        </div>

        <div>
          <label for="user-password" class="block text-sm font-medium text-text">
            {{
              editingUser ? 'Nouveau mot de passe (optionnel)' : 'Mot de passe (min. 6 caractères)'
            }}
          </label>
          <div class="relative mt-1">
            <input
              id="user-password"
              v-model="formPassword"
              :type="showFormPassword ? 'text' : 'password'"
              :required="!editingUser"
              minlength="6"
              :placeholder="
                editingUser ? 'Laisser vide pour conserver le mot de passe actuel' : '••••••••'
              "
              class="input pr-10"
            />
            <button
              type="button"
              class="absolute inset-y-0 right-0 flex items-center pr-3 text-muted hover:text-text"
              :aria-label="
                showFormPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'
              "
              @click="showFormPassword = !showFormPassword"
            >
              <EyeOff v-if="showFormPassword" :size="18" :stroke-width="1.75" />
              <Eye v-else :size="18" :stroke-width="1.75" />
            </button>
          </div>
        </div>

        <div class="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            class="rounded-lg border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-text hover:bg-surface-2"
            :disabled="saving"
            @click="closeModal"
          >
            Annuler
          </button>
          <button
            type="submit"
            class="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
            :disabled="saving"
          >
            <span v-if="saving">Enregistrement...</span>
            <span v-else>{{ editingUser ? 'Enregistrer' : 'Créer' }}</span>
          </button>
        </div>
      </form>
    </Modal>

    <!-- Unlock All Passwords Modal -->
    <Modal
      :open="unlockAllModalOpen"
      title="Afficher les mots de passe"
      max-width-class="max-w-md"
      @close="unlockAllModalOpen = false"
    >
      <form class="space-y-4" @submit.prevent="handleUnlockAllPasswords">
        <div class="flex items-start gap-3 rounded-xl bg-primary-soft/60 p-3 text-xs text-text">
          <KeyRound :size="18" class="mt-0.5 shrink-0 text-primary" />
          <p>
            Veuillez saisir votre <strong>mot de passe administrateur</strong> pour afficher les
            mots de passe de tous les utilisateurs.
          </p>
        </div>

        <div>
          <label for="unlock-all-admin-pwd" class="label">Mot de passe administrateur</label>
          <div class="relative">
            <input
              id="unlock-all-admin-pwd"
              v-model="unlockAllAdminPassword"
              :type="showUnlockAllPassword ? 'text' : 'password'"
              required
              autocomplete="current-password"
              placeholder="Votre mot de passe admin"
              class="input pr-10"
            />
            <button
              type="button"
              class="absolute inset-y-0 right-0 flex items-center pr-3 text-muted hover:text-text"
              :aria-label="
                showUnlockAllPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'
              "
              @click="showUnlockAllPassword = !showUnlockAllPassword"
            >
              <EyeOff v-if="showUnlockAllPassword" :size="18" :stroke-width="1.75" />
              <Eye v-else :size="18" :stroke-width="1.75" />
            </button>
          </div>
        </div>

        <div
          v-if="unlockAllError"
          class="rounded-lg border border-expense/30 bg-expense-soft px-3 py-2 text-xs text-expense"
        >
          {{ unlockAllError }}
        </div>

        <div class="flex justify-end gap-3 pt-1">
          <button type="button" class="btn btn-secondary" @click="unlockAllModalOpen = false">
            Annuler
          </button>
          <button type="submit" class="btn btn-primary" :disabled="unlockingAll">
            {{ unlockingAll ? 'Vérification...' : 'Afficher tous' }}
          </button>
        </div>
      </form>
    </Modal>

    <!-- Reveal Password Modal -->
    <Modal
      :open="revealTargetUser !== null"
      :title="revealTargetUser ? `Mot de passe — ${revealTargetUser.name}` : 'Voir le mot de passe'"
      max-width-class="max-w-md"
      @close="closeRevealModal"
    >
      <form v-if="!revealedPassword" class="space-y-4" @submit.prevent="handleRevealPassword">
        <div class="flex items-start gap-3 rounded-xl bg-primary-soft/60 p-3 text-xs text-text">
          <KeyRound :size="18" class="mt-0.5 shrink-0 text-primary" />
          <p>
            Par sécurité, veuillez confirmer votre <strong>mot de passe administrateur</strong> pour
            afficher le mot de passe de <strong>{{ revealTargetUser?.email }}</strong>.
          </p>
        </div>

        <div>
          <label for="reveal-admin-pwd" class="label">Mot de passe administrateur</label>
          <div class="relative">
            <input
              id="reveal-admin-pwd"
              v-model="revealAdminPassword"
              :type="showRevealAdminPassword ? 'text' : 'password'"
              required
              autocomplete="current-password"
              placeholder="Votre mot de passe admin"
              class="input pr-10"
            />
            <button
              type="button"
              class="absolute inset-y-0 right-0 flex items-center pr-3 text-muted hover:text-text"
              :aria-label="
                showRevealAdminPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'
              "
              @click="showRevealAdminPassword = !showRevealAdminPassword"
            >
              <EyeOff v-if="showRevealAdminPassword" :size="18" :stroke-width="1.75" />
              <Eye v-else :size="18" :stroke-width="1.75" />
            </button>
          </div>
        </div>

        <div
          v-if="revealError"
          class="space-y-2 rounded-lg border border-expense/30 bg-expense-soft px-3 py-2 text-xs text-expense"
        >
          <p>{{ revealError }}</p>
          <button
            v-if="revealError.includes('Modifier')"
            type="button"
            class="font-semibold underline hover:opacity-80"
            @click="switchToEditFromReveal"
          >
            Ouvrir Modifier pour cet utilisateur →
          </button>
        </div>

        <div class="flex justify-end gap-3 pt-1">
          <button type="button" class="btn btn-secondary" @click="closeRevealModal">Annuler</button>
          <button type="submit" class="btn btn-primary" :disabled="revealing">
            {{ revealing ? 'Vérification...' : 'Afficher' }}
          </button>
        </div>
      </form>

      <div v-else class="space-y-4">
        <div>
          <p class="label">Mot de passe de {{ revealTargetUser?.name }}</p>
          <div
            class="flex items-center justify-between gap-2 rounded-control border border-border-strong bg-surface-2 px-3.5 py-2.5"
          >
            <code class="font-mono text-sm font-semibold text-text select-all">
              {{ revealedPassword }}
            </code>
            <button type="button" class="btn btn-secondary btn-sm" @click="copyRevealedPassword">
              <Copy :size="14" :stroke-width="1.75" />
              <span>Copier</span>
            </button>
          </div>
        </div>

        <div class="flex justify-end">
          <button type="button" class="btn btn-primary" @click="closeRevealModal">Fermer</button>
        </div>
      </div>
    </Modal>

    <!-- Delete User Confirm Dialog -->
    <ConfirmDialog
      :open="deletingUser !== null"
      title="Supprimer l'utilisateur"
      :message="
        deletingUser
          ? `Voulez-vous vraiment supprimer le compte « ${deletingUser.name} » (${deletingUser.email}) ? Cette action est irréversible.`
          : ''
      "
      confirm-label="Supprimer"
      danger
      :loading="deleting"
      @confirm="handleDelete"
      @close="deletingUser = null"
    />
  </div>
</template>
