import { API_BASE_URL } from "../../constants/config";
import type { ApiErrorBody } from "../../types/api";
import { clearToken, getToken } from "../storage/authStorage";

export type AuthPolicy = "none" | "optional" | "required";

export type RequestOptions = Omit<RequestInit, "headers"> & {
  auth?: AuthPolicy;
  headers?: HeadersInit;
};

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly body?: unknown;

  constructor(status: number, message: string, code: string, body?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.body = body;
  }

  static from(status: number, body: unknown): ApiError {
    if (isApiErrorBody(body)) {
      return new ApiError(body.status || status, body.message, body.code, body);
    }

    const message = typeof body === "string" && body.trim()
      ? body
      : `Request failed with status ${status}`;
    return new ApiError(status, message, `HTTP_${status}`, body);
  }
}

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (!value || typeof value !== "object") return false;
  const body = value as Partial<ApiErrorBody>;
  return typeof body.status === "number"
    && typeof body.message === "string"
    && typeof body.code === "string";
}

async function parseBody(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined;

  const text = await response.text();
  if (!text) return undefined;

  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  if (contentType.includes("application/json") || contentType.includes("+json")) {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return text;
    }
  }

  return text;
}

export async function request<T>(
  endpoint: string,
  options: RequestOptions = {},
): Promise<T> {
  const { auth = "required", headers: optionHeaders, ...fetchOptions } = options;
  const token = auth === "none" ? null : await getToken();

  if (auth === "required" && !token) {
    throw new ApiError(
      401,
      "Authentication is required",
      "AUTHENTICATION_REQUIRED",
    );
  }

  const headers = new Headers(optionHeaders);
  if (fetchOptions.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...fetchOptions,
    headers,
  });

  const data = await parseBody(response);

  if (!response.ok) {
    if (response.status === 401 && auth !== "none") {
      await clearToken();
    }
    throw ApiError.from(response.status, data);
  }

  return data as T;
}

export function queryString(values: Record<string, unknown>): string {
  const pairs = Object.entries(values)
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([key, value]) =>
      `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`,
    );

  return pairs.length > 0 ? `?${pairs.join("&")}` : "";
}

export const apiClient = {
  get: <T>(endpoint: string, options?: RequestOptions) =>
    request<T>(endpoint, { ...options, method: "GET" }),
  post: <T>(endpoint: string, body?: unknown, options?: RequestOptions) =>
    request<T>(endpoint, {
      ...options,
      method: "POST",
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  put: <T>(endpoint: string, body?: unknown, options?: RequestOptions) =>
    request<T>(endpoint, {
      ...options,
      method: "PUT",
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  delete: <T>(endpoint: string, options?: RequestOptions) =>
    request<T>(endpoint, { ...options, method: "DELETE" }),
};