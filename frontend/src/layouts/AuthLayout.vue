<script setup lang="ts">
import { RouterView } from 'vue-router';
</script>

<template>
  <div class="flex min-h-screen flex-col items-center justify-center bg-bg px-4 py-12">
    <div class="mb-7 text-center">
      <div
        class="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-card bg-primary text-lg font-bold text-white shadow-card-hover"
      >
        G
      </div>
      <h1 class="text-2xl font-bold tracking-tight text-text">Gestion</h1>
      <p class="mt-1 text-sm text-muted">Gestion des entrées et sorties de trésorerie</p>
    </div>

    <div class="w-full max-w-md rounded-card border border-border bg-surface p-8 shadow-popover">
      <RouterView />
    </div>
  </div>
</template>
