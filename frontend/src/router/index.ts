import { createRouter, createWebHistory } from 'vue-router';
import SetupStatusView from '../views/SetupStatusView.vue';

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      name: 'home',
      component: SetupStatusView,
    },
  ],
});
