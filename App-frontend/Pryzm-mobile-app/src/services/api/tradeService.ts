import type { ApiPage, TradeRequest, TradeResponse } from "../../types/api";
import { apiClient, queryString } from "./client";
import { idempotencyHeaders } from "./idempotency";

export const tradeService = {
  buy: (request: TradeRequest, idempotencyKey: string) =>
    apiClient.post<TradeResponse>("/api/v1/trades/buy", request, {
      auth: "required",
      headers: idempotencyHeaders(idempotencyKey),
    }),

  sell: (request: TradeRequest, idempotencyKey: string) =>
    apiClient.post<TradeResponse>("/api/v1/trades/sell", request, {
      auth: "required",
      headers: idempotencyHeaders(idempotencyKey),
    }),

  byMarket: (marketId: string, page = 0, size = 20) =>
    apiClient.get<ApiPage<TradeResponse>>(
      `/api/v1/trades/${encodeURIComponent(marketId)}${queryString({ page, size })}`,
      { auth: "required" },
    ),
};
