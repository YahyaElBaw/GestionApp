<script setup lang="ts">
import { Eye, EyeOff } from 'lucide-vue-next';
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
const showPassword = ref(false);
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
    <h2 class="text-xl font-bold text-text">Connexion</h2>
    <p class="mt-1 text-sm text-muted">Connectez-vous pour accéder à votre espace de trésorerie.</p>

    <form class="mt-6 space-y-4" @submit.prevent="handleSubmit">
      <div
        v-if="errorMessage"
        class="rounded-lg border border-expense/30 bg-expense-soft px-4 py-3 text-sm text-expense"
        role="alert"
      >
        {{ errorMessage }}
      </div>

      <div>
        <label for="email" class="block text-sm font-medium text-text"> Adresse e-mail </label>
        <input
          id="email"
          v-model="email"
          type="email"
          autocomplete="email"
          required
          placeholder="admin@gestion.local"
          class="mt-1 block w-full rounded-lg border border-border-strong px-3.5 py-2.5 text-sm text-text shadow-card focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
        />
      </div>

      <div>
        <label for="password" class="block text-sm font-medium text-text"> Mot de passe </label>
        <div class="relative mt-1">
          <input
            id="password"
            v-model="password"
            :type="showPassword ? 'text' : 'password'"
            autocomplete="current-password"
            required
            placeholder="••••••••"
            class="input pr-10"
          />
          <button
            type="button"
            class="absolute inset-y-0 right-0 flex items-center pr-3 text-muted hover:text-text"
            :aria-label="showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'"
            @click="showPassword = !showPassword"
          >
            <EyeOff v-if="showPassword" :size="18" :stroke-width="1.75" />
            <Eye v-else :size="18" :stroke-width="1.75" />
          </button>
        </div>
      </div>

      <button
        type="submit"
        :disabled="authStore.loading"
        class="flex w-full items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-card transition hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span v-if="authStore.loading">Connexion en cours...</span>
        <span v-else>Se connecter</span>
      </button>
    </form>
  </div>
</template>
