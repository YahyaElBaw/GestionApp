<script setup lang="ts">
import { RouterView } from 'vue-router';
</script>

<template>
  <div
    class="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-slate-100 via-slate-50 to-indigo-50/70 px-4 py-12"
  >
    <div class="mb-7 text-center">
      <div
        class="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-slate-900 to-indigo-950 text-lg font-bold text-white shadow-lg shadow-slate-900/20"
      >
        G
      </div>
      <h1 class="text-2xl font-extrabold tracking-tight text-slate-900">Gestion</h1>
      <p class="mt-1 text-sm text-slate-500">Gestion des entrées et sorties de trésorerie</p>
    </div>

    <div
      class="w-full max-w-md rounded-2xl border border-slate-200/80 bg-white/95 p-8 shadow-xl shadow-slate-200/60 backdrop-blur-sm"
    >
      <RouterView />
    </div>
  </div>
</template>
