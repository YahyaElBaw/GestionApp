import { http } from './http';

export type UserRole = 'admin' | 'user';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export async function loginApi(email: string, password: string): Promise<AuthUser> {
  const { data } = await http.post<{ user: AuthUser }>('/auth/login', {
    email,
    password,
  });
  return data.user;
}

export async function logoutApi(): Promise<void> {
  await http.post('/auth/logout');
}

export async function fetchMeApi(): Promise<AuthUser> {
  const { data } = await http.get<{ user: AuthUser }>('/auth/me');
  return data.user;
}
