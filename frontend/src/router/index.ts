import { createRouter, createWebHistory } from 'vue-router';
import AppLayout from '../layouts/AppLayout.vue';
import AuthLayout from '../layouts/AuthLayout.vue';
import { useAuthStore } from '../stores/auth';
import CategoriesView from '../views/CategoriesView.vue';
import DashboardView from '../views/DashboardView.vue';
import GroupDetailView from '../views/GroupDetailView.vue';
import GroupsView from '../views/GroupsView.vue';
import HeadersView from '../views/HeadersView.vue';
import ImportHistoryView from '../views/ImportHistoryView.vue';
import ImportView from '../views/ImportView.vue';
import LoginView from '../views/LoginView.vue';
import ReportsView from '../views/ReportsView.vue';
import SettingsView from '../views/SettingsView.vue';
import TransactionsView from '../views/TransactionsView.vue';
import UsersView from '../views/UsersView.vue';
import { resolveAuthNavigation } from './guard';

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      component: AuthLayout,
      meta: { public: true },
      children: [
        {
          path: '',
          name: 'login',
          component: LoginView,
          meta: { public: true },
        },
      ],
    },
    {
      path: '/',
      component: AppLayout,
      children: [
        {
          path: '',
          name: 'dashboard',
          component: DashboardView,
        },
        {
          path: 'transactions',
          name: 'transactions',
          component: TransactionsView,
        },
        {
          path: 'entries',
          redirect: '/transactions?type=entry',
        },
        {
          path: 'extracts',
          redirect: '/transactions?type=extract',
        },
        {
          path: 'categories',
          name: 'categories',
          component: CategoriesView,
        },
        {
          path: 'groups',
          name: 'groups',
          component: GroupsView,
        },
        {
          path: 'groups/:id',
          name: 'group-detail',
          component: GroupDetailView,
        },
        {
          path: 'import',
          name: 'import',
          component: ImportView,
        },
        {
          path: 'import/history',
          name: 'import-history',
          component: ImportHistoryView,
          meta: { requiresAdmin: true },
        },
        {
          path: 'reports',
          name: 'reports',
          component: ReportsView,
        },
        {
          path: 'headers',
          name: 'headers',
          component: HeadersView,
        },
        {
          path: 'users',
          name: 'users',
          component: UsersView,
          meta: { requiresAdmin: true },
        },
        {
          path: 'settings',
          name: 'settings',
          component: SettingsView,
        },
      ],
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/',
    },
  ],
});

router.beforeEach(async (to) => {
  const authStore = useAuthStore();
  await authStore.initAuth();
  return resolveAuthNavigation(to, authStore.isAuthenticated, authStore.user?.role);
});
