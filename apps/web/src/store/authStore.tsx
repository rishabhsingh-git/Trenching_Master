import { PropsWithChildren, createContext, useContext, useMemo, useState } from "react";
import { STORAGE_KEYS } from "@/constants/storage";
import { AuthUser } from "@/types/auth";

type AuthContextValue = {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  login: (token: string, user: AuthUser) => void;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const readToken = () => localStorage.getItem(STORAGE_KEYS.authToken);
const readUser = () => {
  const raw = localStorage.getItem(STORAGE_KEYS.authUser);
  return raw ? (JSON.parse(raw) as AuthUser) : null;
};

export function AuthProvider({ children }: PropsWithChildren) {
  const [token, setToken] = useState<string | null>(() => readToken());
  const [user, setUser] = useState<AuthUser | null>(() => readUser());

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(token),
      login: (nextToken, nextUser) => {
        localStorage.setItem(STORAGE_KEYS.authToken, nextToken);
        localStorage.setItem(STORAGE_KEYS.authUser, JSON.stringify(nextUser));
        setToken(nextToken);
        setUser(nextUser);
      },
      logout: () => {
        localStorage.removeItem(STORAGE_KEYS.authToken);
        localStorage.removeItem(STORAGE_KEYS.authUser);
        setToken(null);
        setUser(null);
      },
    }),
    [token, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuthStore() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuthStore must be used within AuthProvider");
  }
  return context;
}

export function getAccessToken() {
  return readToken();
}

export function isAuthenticated() {
  return Boolean(readToken());
}

