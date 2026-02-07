import { RoleName } from "../enums/role.enum";

export type RequestUser = {
  id: string;
  username: string;
  role: RoleName;
  stateId?: string | null;
  districtId?: string | null;
};

