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
  console.log("[API] GET request:", {
    url,
    params: config?.params,
    fullUrl: `${apiClient.defaults.baseURL || ''}${url}`,
    config
  });
  try {
    const response = await apiClient.get<T | ApiEnvelope<T>>(url, config);
    console.log("[API] GET response:", {
      url,
      status: response.status,
      dataLength: Array.isArray(response.data) ? response.data.length : 'not array',
      data: response.data
    });
    return unwrap(response.data);
  } catch (error: any) {
    console.error("[API] GET error:", {
      url,
      error: error?.message,
      response: error?.response?.data,
      status: error?.response?.status
    });
    throw error;
  }
}

export async function post<T, B = unknown>(
  url: string,
  body?: B,
  config?: AxiosRequestConfig,
) {
  console.log("[API Service] POST request:", {
    url,
    body: body ? (typeof body === 'object' ? { ...body, surveyData: body && typeof body === 'object' && 'surveyData' in body ? '[surveyData object]' : undefined } : body) : undefined,
    fullUrl: `${apiClient.defaults.baseURL || ''}${url}`,
    config
  });
  try {
    const response = await apiClient.post<T | ApiEnvelope<T>>(url, body, config);
    console.log("[API Service] POST response:", {
      url,
      status: response.status,
      data: response.data
    });
    return unwrap(response.data);
  } catch (error: any) {
    console.error("[API Service] POST error:", {
      url,
      error: error?.message,
      response: error?.response?.data,
      status: error?.response?.status
    });
    throw error;
  }
}

export async function patch<T, B = unknown>(
  url: string,
  body?: B,
  config?: AxiosRequestConfig,
) {
  console.log("[API Service] ========== PATCH REQUEST ==========");
  console.log("[API Service] URL:", url);
  console.log("[API Service] Body:", JSON.stringify(body, null, 2));
  console.log("[API Service] Config:", config);
  
  try {
    const response = await apiClient.patch<T | ApiEnvelope<T>>(url, body, config);
    console.log("[API Service] ✅ PATCH Response received:", {
      status: response.status,
      statusText: response.statusText,
      data: response.data
    });
    return unwrap(response.data);
  } catch (error: any) {
    console.error("[API Service] ❌ PATCH Error:", {
      url,
      message: error?.message,
      response: error?.response,
      status: error?.response?.status,
      data: error?.response?.data
    });
    throw error;
  }
}

export async function remove<T>(url: string, config?: AxiosRequestConfig) {
  const response = await apiClient.delete<T | ApiEnvelope<T>>(url, config);
  return unwrap(response.data);
}

