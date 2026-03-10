import { get, post } from "@/services/api";
import { AuthUser } from "@/types/auth";

export type LoginPayload = {
  username: string;
  password: string;
  client?: string;
};

export type LoginResponse = {
  accessToken: string;
  user: AuthUser;
};

export async function login(payload: LoginPayload) {
  return post<LoginResponse, LoginPayload>("/auth/login", payload);
}

/**
 * Fetch current user profile from /auth/me endpoint
 * This gets the full user data from the JWT token
 */
export async function getCurrentUser() {
  return get<AuthUser>("/auth/me");
}

