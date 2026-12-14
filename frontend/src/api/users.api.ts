import type { UserRole } from './auth.api';
import { http } from './http';

export interface UserItem {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateUserPayload {
  name: string;
  email: string;
  password: string;
  role: UserRole;
}

export interface UpdateUserPayload {
  name?: string;
  email?: string;
  password?: string;
  role?: UserRole;
}

export async function fetchUsersApi(): Promise<{ items: UserItem[]; total: number }> {
  const { data } = await http.get<{ items: UserItem[]; total: number }>('/users');
  return data;
}

export async function createUserApi(payload: CreateUserPayload): Promise<UserItem> {
  const { data } = await http.post<{ user: UserItem }>('/users', payload);
  return data.user;
}

export async function updateUserApi(id: string, payload: UpdateUserPayload): Promise<UserItem> {
  const { data } = await http.patch<{ user: UserItem }>(`/users/${id}`, payload);
  return data.user;
}

export async function deleteUserApi(id: string): Promise<void> {
  await http.delete(`/users/${id}`);
}

export async function revealUserPasswordApi(id: string, adminPassword: string): Promise<string> {
  const { data } = await http.post<{ password: string }>(`/users/${id}/reveal-password`, {
    adminPassword,
  });
  return data.password;
}

export async function revealAllUserPasswordsApi(
  adminPassword: string,
): Promise<Record<string, string | null>> {
  const { data } = await http.post<{ passwords: Record<string, string | null> }>(
    '/users/reveal-passwords',
    { adminPassword },
  );
  return data.passwords;
}
