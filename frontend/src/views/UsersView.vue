<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type { UserRole } from '../api/auth.api';
import { extractApiErrorMessage } from '../api/http';
import {
  createUserApi,
  deleteUserApi,
  fetchUsersApi,
  updateUserApi,
  type UserItem,
} from '../api/users.api';
import ConfirmDialog from '../components/ConfirmDialog.vue';
import Modal from '../components/Modal.vue';
import { useAuthStore } from '../stores/auth';
import { useToastStore } from '../stores/toast';
import { formatDateDisplay } from '../utils/date';

const authStore = useAuthStore();
const toastStore = useToastStore();

const users = ref<UserItem[]>([]);
const loading = ref(true);
const loadError = ref<string | null>(null);

// Add / Edit modal state
const modalOpen = ref(false);
const editingUser = ref<UserItem | null>(null);
const formName = ref('');
const formEmail = ref('');
const formRole = ref<UserRole>('user');
const formPassword = ref('');
const formError = ref<string | null>(null);
const saving = ref(false);

// Delete confirmation state
const deletingUser = ref<UserItem | null>(null);
const deleting = ref(false);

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
      toastStore.success('Utilisateur mis à jour avec succès.');
    } else {
      await createUserApi({
        name,
        email,
        password,
        role: formRole.value,
      });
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
        <h1 class="text-2xl font-bold text-slate-900">Utilisateurs</h1>
        <p class="mt-1 text-sm text-slate-500">
          Gérez les comptes ayant accès à l'application et leurs rôles.
        </p>
      </div>
      <button
        type="button"
        class="inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800"
        @click="openCreateModal"
      >
        + Nouvel utilisateur
      </button>
    </div>

    <div
      v-if="loadError"
      class="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
    >
      {{ loadError }}
    </div>

    <div class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div v-if="loading" class="p-8 text-center text-sm text-slate-500">
        Chargement des utilisateurs...
      </div>

      <div v-else-if="users.length === 0" class="p-8 text-center text-sm text-slate-500">
        Aucun utilisateur trouvé.
      </div>

      <div v-else class="overflow-x-auto">
        <table class="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead class="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th class="px-6 py-3.5">Nom</th>
              <th class="px-6 py-3.5">Adresse e-mail</th>
              <th class="px-6 py-3.5">Rôle</th>
              <th class="px-6 py-3.5">Créé le</th>
              <th class="px-6 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 bg-white">
            <tr v-for="item in users" :key="item.id" class="transition hover:bg-slate-50/70">
              <td class="px-6 py-4 font-medium text-slate-900">
                <div class="flex items-center gap-2">
                  <span>{{ item.name }}</span>
                  <span
                    v-if="item.id === authStore.user?.id"
                    class="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600"
                  >
                    Vous
                  </span>
                </div>
              </td>
              <td class="px-6 py-4 text-slate-600">{{ item.email }}</td>
              <td class="px-6 py-4">
                <span
                  class="inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold"
                  :class="
                    item.role === 'admin'
                      ? 'bg-indigo-100 text-indigo-800'
                      : 'bg-slate-100 text-slate-700'
                  "
                >
                  {{ item.role === 'admin' ? 'Administrateur' : 'Utilisateur' }}
                </span>
              </td>
              <td class="px-6 py-4 font-mono text-xs text-slate-500">
                {{ formatCreatedAt(item.createdAt) }}
              </td>
              <td class="px-6 py-4 text-right">
                <div class="inline-flex items-center gap-2">
                  <button
                    type="button"
                    class="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                    @click="openEditModal(item)"
                  >
                    Modifier
                  </button>
                  <button
                    type="button"
                    class="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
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
      </div>
    </div>

    <!-- Create / Edit User Modal -->
    <Modal
      :open="modalOpen"
      :title="editingUser ? 'Modifier l’utilisateur' : 'Nouvel utilisateur'"
      @close="closeModal"
    >
      <form class="space-y-4" @submit.prevent="handleSave">
        <div
          v-if="formError"
          class="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
          role="alert"
        >
          {{ formError }}
        </div>

        <div>
          <label for="user-name" class="block text-sm font-medium text-slate-700">
            Nom complet
          </label>
          <input
            id="user-name"
            v-model="formName"
            type="text"
            required
            maxlength="100"
            placeholder="Ex. Yahya ElBaw"
            class="mt-1 block w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
          />
        </div>

        <div>
          <label for="user-email" class="block text-sm font-medium text-slate-700">
            Adresse e-mail
          </label>
          <input
            id="user-email"
            v-model="formEmail"
            type="email"
            required
            placeholder="exemple@domaine.com"
            class="mt-1 block w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
          />
        </div>

        <div>
          <label for="user-role" class="block text-sm font-medium text-slate-700"> Rôle </label>
          <select
            id="user-role"
            v-model="formRole"
            :disabled="isEditingSelf"
            class="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 disabled:bg-slate-100 disabled:text-slate-500"
          >
            <option value="user">Utilisateur</option>
            <option value="admin">Administrateur</option>
          </select>
          <p v-if="isEditingSelf" class="mt-1 text-xs text-slate-400">
            Vous ne pouvez pas retirer vos propres droits administrateur.
          </p>
        </div>

        <div>
          <label for="user-password" class="block text-sm font-medium text-slate-700">
            {{
              editingUser ? 'Nouveau mot de passe (optionnel)' : 'Mot de passe (min. 6 caractères)'
            }}
          </label>
          <input
            id="user-password"
            v-model="formPassword"
            type="password"
            :required="!editingUser"
            minlength="6"
            :placeholder="
              editingUser ? 'Laisser vide pour conserver le mot de passe actuel' : '••••••••'
            "
            class="mt-1 block w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
          />
        </div>

        <div class="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            class="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            :disabled="saving"
            @click="closeModal"
          >
            Annuler
          </button>
          <button
            type="submit"
            class="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            :disabled="saving"
          >
            <span v-if="saving">Enregistrement...</span>
            <span v-else>{{ editingUser ? 'Enregistrer' : 'Créer' }}</span>
          </button>
        </div>
      </form>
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
