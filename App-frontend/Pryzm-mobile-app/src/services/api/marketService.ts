import type {
  ApiPage,
  MarketCategory,
  MarketResponse,
  MarketStatus,
} from "../../types/api";
import { apiClient, queryString } from "./client";

export type MarketFilters = {
  page?: number;
  size?: number;
  status?: MarketStatus;
  category?: MarketCategory;
};

export const marketService = {
  list: (filters: MarketFilters = {}) =>
    apiClient.get<ApiPage<MarketResponse>>(
      `/api/v1/markets${queryString(filters)}`,
      { auth: "optional" },
    ),

  get: (marketId: string) =>
    apiClient.get<MarketResponse>(
      `/api/v1/markets/${encodeURIComponent(marketId)}`,
      { auth: "optional" },
    ),

  byStatus: (status: MarketStatus, page = 0, size = 20) =>
    apiClient.get<ApiPage<MarketResponse>>(
      `/api/v1/markets/status/${encodeURIComponent(status)}${queryString({ page, size })}`,
      { auth: "optional" },
    ),

  byCategory: (category: MarketCategory, page = 0, size = 20) =>
    apiClient.get<ApiPage<MarketResponse>>(
      `/api/v1/markets/category/${encodeURIComponent(category)}${queryString({ page, size })}`,
      { auth: "optional" },
    ),

  price: (marketId: string, outcomeId: string) =>
    apiClient.get<number>(
      `/api/v1/markets/${encodeURIComponent(marketId)}/outcomes/${encodeURIComponent(outcomeId)}/price`,
      { auth: "optional" },
    ),

  quote: (marketId: string, outcomeId: string, quantity: number) =>
    apiClient.get<number>(
      `/api/v1/markets/${encodeURIComponent(marketId)}/outcomes/${encodeURIComponent(outcomeId)}/quote${queryString({ quantity })}`,
      { auth: "optional" },
    ),
};
