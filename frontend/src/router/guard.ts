import type { RouteLocationNormalized, RouteLocationRaw } from 'vue-router';

export function resolveAuthNavigation(
  to: Pick<RouteLocationNormalized, 'name' | 'fullPath' | 'meta'>,
  isAuthenticated: boolean,
): RouteLocationRaw | true {
  const isPublic = Boolean(to.meta?.public);

  if (!isPublic && !isAuthenticated) {
    return {
      name: 'login',
      query: to.fullPath && to.fullPath !== '/' ? { redirect: to.fullPath } : undefined,
    };
  }

  if (to.name === 'login' && isAuthenticated) {
    return { name: 'dashboard' };
  }

  return true;
}
