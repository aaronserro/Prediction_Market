import type {
  ApiPage,
  FundRequestCreateRequest,
  FundRequestResponse,
  TransactionPage,
  TransactionResponse,
  TransferResponse,
  WalletResponse,
  WithdrawRequest,
} from "../../types/api";
import { apiClient, queryString } from "./client";
import { idempotencyHeaders } from "./idempotency";

type TransferBody = {
  amountCents: number;
  refId?: string;
};

// Supply user IDs obtained from authService.getCurrentUser(); never use fixture
// IDs or infer another user's wallet ID.
export const walletService = {
  get: (userId: number) =>
    apiClient.get<WalletResponse>(`/api/v1/users/${userId}/wallet`, {
      auth: "required",
    }),

  transactions: (userId: number, page = 0, size = 20) =>
    apiClient.get<TransactionPage>(
      `/api/v1/users/${userId}/wallet/transactions${queryString({ page, size })}`,
      { auth: "required" },
    ),

  withdraw: (
    userId: number,
    body: WithdrawRequest,
    idempotencyKey: string,
  ) =>
    apiClient.post<TransactionResponse>(
      `/api/v1/users/${userId}/wallet/withdraw`,
      body,
      {
        auth: "required",
        headers: idempotencyHeaders(idempotencyKey),
      },
    ),

  transfer: (
    fromUserId: number,
    toUserId: number,
    body: TransferBody,
    idempotencyKey: string,
  ) =>
    apiClient.post<TransferResponse>(
      `/api/v1/users/${fromUserId}/wallet/transfer/${toUserId}`,
      body,
      {
        auth: "required",
        headers: idempotencyHeaders(idempotencyKey),
      },
    ),

  createFundRequest: (
    userId: number,
    body: FundRequestCreateRequest,
    idempotencyKey: string,
  ) =>
    apiClient.post<FundRequestResponse>(
      `/api/v1/users/${userId}/wallet/fund-requests`,
      body,
      {
        auth: "required",
        headers: idempotencyHeaders(idempotencyKey),
      },
    ),

  fundRequests: (userId: number, page = 0, size = 20) =>
    apiClient.get<ApiPage<FundRequestResponse>>(
      `/api/v1/users/${userId}/wallet/fund-requests${queryString({ page, size })}`,
      { auth: "required" },
    ),
};
