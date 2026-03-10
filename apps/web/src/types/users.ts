import { RoleName } from "@/types/roles";
import { State } from "@/types/states";
import { District } from "@/types/districts";

export type UserRole = {
  id: string;
  name: string; // Changed from RoleName enum to string for dynamic roles
  description?: string;
};

export type UserRecord = {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string | null;
  isActive: boolean;
  isApproved: boolean;
  roleId: string;
  role?: UserRole;
  stateId?: string | null;
  districtId?: string | null;
  projectId?: string | null;
  state?: State | null;
  district?: District | null;
  project?: { id: string; projectName: string; projectCode: string } | null;
  createdAt?: string;
};

export type CreateUserPayload = {
  username: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone: string;
  phoneVerificationToken: string;
  password: string;
  roleId: string; // Changed from role enum to roleId UUID
  projectId?: string;
  stateId?: string;
  districtId?: string;
  // District Manager assignments
  districtAssignments?: string[];
  blockAssignments?: string[];
  panchayatAssignments?: string[];
};

