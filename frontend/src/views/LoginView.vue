<script setup lang="ts">
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { extractApiErrorMessage } from '../api/http';
import { useAuthStore } from '../stores/auth';
import { useToastStore } from '../stores/toast';

const router = useRouter();
const route = useRoute();
const authStore = useAuthStore();
const toastStore = useToastStore();

const email = ref('');
const password = ref('');
const errorMessage = ref<string | null>(null);

async function handleSubmit(): Promise<void> {
  errorMessage.value = null;
  const trimmedEmail = email.value.trim();

  if (!trimmedEmail || !password.value) {
    errorMessage.value = 'Veuillez renseigner votre adresse e-mail et votre mot de passe.';
    return;
  }

  try {
    const user = await authStore.login(trimmedEmail, password.value);
    toastStore.success(`Bienvenue, ${user.name} !`);
    const redirectTarget =
      typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/')
        ? route.query.redirect
        : '/';
    await router.push(redirectTarget);
  } catch (err: unknown) {
    errorMessage.value = extractApiErrorMessage(err, 'Identifiants invalides.');
  }
}
</script>

<template>
  <div>
    <h2 class="text-xl font-bold text-slate-900">Connexion</h2>
    <p class="mt-1 text-sm text-slate-500">
      Connectez-vous pour accéder à votre espace de trésorerie.
    </p>

    <form class="mt-6 space-y-4" @submit.prevent="handleSubmit">
      <div
        v-if="errorMessage"
        class="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        role="alert"
      >
        {{ errorMessage }}
      </div>

      <div>
        <label for="email" class="block text-sm font-medium text-slate-700"> Adresse e-mail </label>
        <input
          id="email"
          v-model="email"
          type="email"
          autocomplete="email"
          required
          placeholder="admin@gestion.local"
          class="mt-1 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 shadow-sm focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
        />
      </div>

      <div>
        <label for="password" class="block text-sm font-medium text-slate-700">
          Mot de passe
        </label>
        <input
          id="password"
          v-model="password"
          type="password"
          autocomplete="current-password"
          required
          placeholder="••••••••"
          class="mt-1 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 shadow-sm focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
        />
      </div>

      <button
        type="submit"
        :disabled="authStore.loading"
        class="flex w-full items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span v-if="authStore.loading">Connexion en cours...</span>
        <span v-else>Se connecter</span>
      </button>
    </form>
  </div>
</template>
