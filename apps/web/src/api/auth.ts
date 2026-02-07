import { post } from "@/services/api";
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

