import type { RouteLocationNormalized, RouteLocationRaw } from 'vue-router';
import type { UserRole } from '../api/auth.api';

export function resolveAuthNavigation(
  to: Pick<RouteLocationNormalized, 'name' | 'fullPath' | 'meta'>,
  isAuthenticated: boolean,
  userRole?: UserRole,
): RouteLocationRaw | true {
  const isPublic = Boolean(to.meta?.public);
  const requiresAdmin = Boolean(to.meta?.requiresAdmin);

  if (!isPublic && !isAuthenticated) {
    return {
      name: 'login',
      query: to.fullPath && to.fullPath !== '/' ? { redirect: to.fullPath } : undefined,
    };
  }

  if (to.name === 'login' && isAuthenticated) {
    return { name: 'dashboard' };
  }

  if (requiresAdmin && userRole !== 'admin') {
    return { name: 'dashboard' };
  }

  return true;
}
