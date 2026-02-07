import { get, patch, post, remove } from "@/services/api";
import { CreateUserPayload, UserRecord } from "@/types/users";

export async function listUsers() {
  return get<UserRecord[]>("/users");
}

export async function createUser(payload: CreateUserPayload) {
  return post<UserRecord, CreateUserPayload>("/users", payload);
}

export async function updateUser(id: string, payload: Partial<CreateUserPayload> & { isActive?: boolean }) {
  return patch<UserRecord, Partial<CreateUserPayload> & { isActive?: boolean }>(`/users/${id}`, payload);
}

export async function deleteUser(id: string) {
  return remove<{ id: string }>(`/users/${id}`);
}

