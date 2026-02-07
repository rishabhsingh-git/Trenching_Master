import { AxiosError } from "axios";

export class ApiError extends Error {
  status?: number;
  details?: string;

  constructor(message: string, status?: number, details?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

export function normalizeApiError(error: unknown) {
  if (error instanceof AxiosError) {
    return new ApiError(
      error.response?.data?.message ?? error.message ?? "Request failed",
      error.response?.status,
      error.response?.data?.details,
    );
  }

  if (error instanceof Error) {
    return new ApiError(error.message);
  }

  return new ApiError("Unknown error");
}

export function logClientError(error: unknown, info?: unknown) {
  if (import.meta.env.DEV) {
    // eslint-disable-next-line no-console
    console.error("[client error]", error, info);
  }
}

