import { describe, expect, it } from 'vitest';
import { resolveAuthNavigation } from './guard';

describe('resolveAuthNavigation (route guard)', () => {
  it('redirects unauthenticated users from root to /login without redundant query', () => {
    const decision = resolveAuthNavigation({ name: 'dashboard', fullPath: '/', meta: {} }, false);
    expect(decision).toEqual({ name: 'login', query: undefined });
  });

  it('redirects unauthenticated users from deep route to /login?redirect=...', () => {
    const decision = resolveAuthNavigation(
      { name: 'extracts', fullPath: '/extracts?page=2', meta: {} },
      false,
    );
    expect(decision).toEqual({
      name: 'login',
      query: { redirect: '/extracts?page=2' },
    });
  });

  it('redirects authenticated users away from /login to dashboard', () => {
    const decision = resolveAuthNavigation(
      { name: 'login', fullPath: '/login', meta: { public: true } },
      true,
    );
    expect(decision).toEqual({ name: 'dashboard' });
  });

  it('allows authenticated users to access protected routes', () => {
    const decision = resolveAuthNavigation(
      { name: 'entries', fullPath: '/entries', meta: {} },
      true,
    );
    expect(decision).toBe(true);
  });
});
