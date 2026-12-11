<script setup lang="ts">
import { RouterView } from 'vue-router';
</script>

<template>
  <div class="flex min-h-screen flex-col items-center justify-center bg-slate-100 px-4 py-12">
    <div class="mb-6 text-center">
      <div
        class="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-900 text-lg font-bold text-white shadow-sm"
      >
        G
      </div>
      <h1 class="text-2xl font-bold tracking-tight text-slate-900">Gestion</h1>
      <p class="mt-1 text-sm text-slate-500">Gestion des entrées et sorties de trésorerie</p>
    </div>

    <div class="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
      <RouterView />
    </div>
  </div>
</template>
