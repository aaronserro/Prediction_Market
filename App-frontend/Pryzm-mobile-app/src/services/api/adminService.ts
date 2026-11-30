import type {
  ApiPage,
  DepositRequest,
  FundRequestResponse,
  FundRequestStatus,
  MarketCreateRequest,
  MarketResponse,
  TransactionResponse,
  UpdateMarketRequest,
  UserCreateRequest,
  UserResponse,
} from "../../types/api";
import { apiClient, queryString } from "./client";
import { idempotencyHeaders } from "./idempotency";

export type AdminUserFilters = {
  marketId?: string;
  page?: number;
  size?: number;
};

export type AdminFundRequestFilters = {
  status?: FundRequestStatus;
  page?: number;
  size?: number;
};

// Authorization is enforced by the backend's current ROLE_ADMIN authorities.
// Callers can distinguish 401, 403, 409, 429, and 503 through ApiError.status.
export const adminService = {
  createMarket: (body: MarketCreateRequest) =>
    apiClient.post<MarketResponse>("/api/v1/admin/markets", body, {
      auth: "required",
    }),

  updateMarket: (marketId: string, body: UpdateMarketRequest) =>
    apiClient.put<MarketResponse>(
      `/api/v1/admin/markets/${encodeURIComponent(marketId)}`,
      body,
      { auth: "required" },
    ),

  resolveMarket: (marketId: string, winningOutcomeId: string) =>
    apiClient.post<void>(
      `/api/v1/admin/markets/${encodeURIComponent(marketId)}/resolve${queryString({ winningOutcomeId })}`,
      undefined,
      { auth: "required" },
    ),

  createUser: (body: UserCreateRequest) =>
    apiClient.post<UserResponse>("/api/v1/users", body, {
      auth: "required",
    }),

  users: (filters: AdminUserFilters = {}) =>
    apiClient.get<ApiPage<UserResponse>>(
      `/api/v1/users${queryString(filters)}`,
      { auth: "required" },
    ),

  user: (userId: number) =>
    apiClient.get<UserResponse>(`/api/v1/users/${userId}`, {
      auth: "required",
    }),

  deactivateUser: (userId: number) =>
    apiClient.delete<void>(`/api/v1/users/${userId}`, {
      auth: "required",
    }),

  deposit: (
    userId: number,
    body: DepositRequest,
    idempotencyKey: string,
  ) =>
    apiClient.post<TransactionResponse>(
      `/api/v1/users/${userId}/wallet/deposit`,
      body,
      {
        auth: "required",
        headers: idempotencyHeaders(idempotencyKey),
      },
    ),

  fundRequests: (filters: AdminFundRequestFilters = {}) =>
    apiClient.get<ApiPage<FundRequestResponse>>(
      `/api/v1/admin/fund-requests${queryString(filters)}`,
      { auth: "required" },
    ),

  userFundRequests: (userId: number, page = 0, size = 20) =>
    apiClient.get<ApiPage<FundRequestResponse>>(
      `/api/v1/admin/users/${userId}/fund-requests/${queryString({ page, size })}`,
      { auth: "required" },
    ),

  approveFundRequest: (requestId: number) =>
    apiClient.put<FundRequestResponse>(
      `/api/v1/admin/fund-requests/${requestId}/approve`,
      undefined,
      { auth: "required" },
    ),

  rejectFundRequest: (requestId: number) =>
    apiClient.put<FundRequestResponse>(
      `/api/v1/admin/fund-requests/${requestId}/reject`,
      undefined,
      { auth: "required" },
    ),
};
