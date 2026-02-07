import axios from "axios";
import { env } from "@/lib/env";
import { getAccessToken } from "@/store/authStore";
import { normalizeApiError } from "@/utils/errors";

export const apiClient = axios.create({
  baseURL: env.VITE_API_BASE_URL,
  timeout: 15000,
});

apiClient.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) {
    // Centralized auth header for all API calls.
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  // Normalize API errors so UI layers can rely on a consistent shape.
  (error) => Promise.reject(normalizeApiError(error)),
);

