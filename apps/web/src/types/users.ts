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
  roleId: string;
  role?: UserRole;
  stateId?: string | null;
  districtId?: string | null;
  state?: State | null;
  district?: District | null;
  createdAt?: string;
};

export type CreateUserPayload = {
  username: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  password: string;
  roleId: string; // Changed from role enum to roleId UUID
  stateId?: string;
  districtId?: string;
};

