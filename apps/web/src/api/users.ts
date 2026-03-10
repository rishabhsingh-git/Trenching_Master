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

// Approval functions
export interface UserApproval {
  id: string;
  userId: string;
  approverId: string | null;
  requestedById: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  comments: string | null;
  approvedAt: string | null;
  rejectedAt: string | null;
  createdAt: string;
  updatedAt: string;
  user: UserRecord;
  approver: UserRecord | null;
  requestedBy: UserRecord;
}

export async function getPendingApprovals() {
  return get<UserApproval[]>("/users/approvals/pending");
}

export async function approveUser(approvalId: string, comments?: string) {
  return post<UserApproval, { comments?: string }>(`/users/approvals/${approvalId}/approve`, { comments });
}

export async function rejectUser(approvalId: string, comments: string) {
  return post<UserApproval, { comments: string }>(`/users/approvals/${approvalId}/reject`, { comments });
}

export async function approveUserDirectly(userId: string, comments?: string) {
  return post<UserRecord, { comments?: string }>(`/users/${userId}/approve`, { comments });
}

export async function getUserApprovalHistory(userId: string) {
  return get<UserApproval[]>(`/users/${userId}/approvals`);
}

export async function syncMissingApprovalRequests() {
  return post<{ created: number; failed: number }, {}>("/users/approvals/sync", {});
}

