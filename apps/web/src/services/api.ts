import { AxiosRequestConfig } from "axios";
import { apiClient } from "@/lib/axios";

type ApiEnvelope<T> = {
  success: boolean;
  timestamp: string;
  data: T;
};

function unwrap<T>(payload: T | ApiEnvelope<T>) {
  if (
    typeof payload === "object" &&
    payload !== null &&
    "data" in payload &&
    "success" in payload
  ) {
    return (payload as ApiEnvelope<T>).data;
  }
  return payload as T;
}

export async function get<T>(url: string, config?: AxiosRequestConfig) {
  const response = await apiClient.get<T | ApiEnvelope<T>>(url, config);
  return unwrap(response.data);
}

export async function post<T, B = unknown>(
  url: string,
  body?: B,
  config?: AxiosRequestConfig,
) {
  const response = await apiClient.post<T | ApiEnvelope<T>>(url, body, config);
  return unwrap(response.data);
}

export async function patch<T, B = unknown>(
  url: string,
  body?: B,
  config?: AxiosRequestConfig,
) {
  const response = await apiClient.patch<T | ApiEnvelope<T>>(url, body, config);
  return unwrap(response.data);
}

export async function remove<T>(url: string, config?: AxiosRequestConfig) {
  const response = await apiClient.delete<T | ApiEnvelope<T>>(url, config);
  return unwrap(response.data);
}

