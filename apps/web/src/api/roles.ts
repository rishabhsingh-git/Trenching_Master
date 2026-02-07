import { get, post, patch, remove } from "@/services/api";

export interface Role {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateRoleDto {
  name: string;
  description?: string;
}

export interface UpdateRoleDto {
  name: string;
  description?: string;
}

export async function listRoles() {
  return get<Role[]>("/roles");
}

export async function getRole(id: string) {
  return get<Role>(`/roles/${id}`);
}

export async function createRole(dto: CreateRoleDto) {
  return post<Role, CreateRoleDto>("/roles", dto);
}

export async function updateRole(id: string, dto: UpdateRoleDto) {
  return patch<Role, UpdateRoleDto>(`/roles/${id}`, dto);
}

export async function deleteRole(id: string) {
  return remove<{ id: string }>(`/roles/${id}`);
}

