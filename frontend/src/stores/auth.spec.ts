import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as authApi from '../api/auth.api';
import { useAuthStore } from './auth';

vi.mock('../api/auth.api', () => ({
  fetchMeApi: vi.fn(),
  loginApi: vi.fn(),
  logoutApi: vi.fn(),
}));

describe('auth store', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('initializes unauthenticated when fetchMeApi throws 401', async () => {
    vi.mocked(authApi.fetchMeApi).mockRejectedValueOnce(new Error('Unauthorized'));
    const store = useAuthStore();

    await store.initAuth();

    expect(store.initialized).toBe(true);
    expect(store.isAuthenticated).toBe(false);
    expect(store.user).toBeNull();
  });

  it('sets user on login and clears user on logout', async () => {
    const mockUser: authApi.AuthUser = {
      id: 'u1',
      name: 'Administrateur',
      email: 'admin@gestion.local',
      role: 'admin',
    };
    vi.mocked(authApi.loginApi).mockResolvedValueOnce(mockUser);
    vi.mocked(authApi.logoutApi).mockResolvedValueOnce();

    const store = useAuthStore();
    await store.login('admin@gestion.local', 'password');

    expect(store.isAuthenticated).toBe(true);
    expect(store.user).toEqual(mockUser);

    await store.logout();
    expect(store.isAuthenticated).toBe(false);
    expect(store.user).toBeNull();
  });
});
