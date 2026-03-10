export type AuthUser = {
  id: string;
  username: string;
  role: string; // Changed from RoleName enum to string for dynamic roles
  stateId?: string | null;
  districtId?: string | null;
  // Optional profile fields included in the auth payload for convenience
  firstName?: string | null;
  lastName?: string | null;
  phone?: string | null;
};

