import axios from "axios";
import { env } from "@/lib/env";
import { getAccessToken } from "@/store/authStore";
import { STORAGE_KEYS } from "@/constants/storage";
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
  console.log("[Axios] Request interceptor:", {
    method: config.method?.toUpperCase(),
    url: config.url,
    baseURL: config.baseURL,
    fullUrl: `${config.baseURL || ''}${config.url}`,
    params: config.params,
    hasToken: !!token
  });
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  // Normalize API errors so UI layers can rely on a consistent shape.
  (error) => {
    // Handle 401 Unauthorized - token might be expired or invalid
    if (error?.response?.status === 401) {
      // Clear auth data
      localStorage.removeItem(STORAGE_KEYS.authToken);
      localStorage.removeItem(STORAGE_KEYS.authUser);
      // Only redirect if we're not already on the login page
      if (window.location.pathname !== "/login") {
        window.location.href = "/login";
      }
    }
    // Handle 403 Forbidden - user doesn't have permission
    if (error?.response?.status === 403) {
      const errorMessage = error?.response?.data?.message || "You don't have permission to perform this action.";
      console.error("[API Client] 403 Forbidden:", {
        url: error?.config?.url,
        method: error?.config?.method,
        message: errorMessage,
        response: error?.response?.data
      });
      // Enhance the error with a more descriptive message
      error.response.data = {
        ...error.response.data,
        message: errorMessage
      };
    }
    return Promise.reject(normalizeApiError(error));
  },
);

