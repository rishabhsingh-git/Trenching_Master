import { RoleName } from "@/types/roles";

export type AuthUser = {
  id: string;
  username: string;
  role: RoleName;
  stateId?: string | null;
  districtId?: string | null;
};

