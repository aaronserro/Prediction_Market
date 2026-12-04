import type {
  ApiPage,
  LeaderboardEntryResponse,
  MarketAwardResponse,
  RankResponse,
} from "../../types/api";
import { apiClient, queryString } from "./client";

export const rankService = {
  me: () =>
    apiClient.get<RankResponse>("/api/v1/ranks/me", { auth: "required" }),

  byUserId: (userId: number) =>
    apiClient.get<RankResponse>(
      `/api/v1/ranks/${encodeURIComponent(String(userId))}`,
      { auth: "required" },
    ),

  leaderboard: (page = 0, size = 50) =>
    apiClient.get<ApiPage<LeaderboardEntryResponse>>(
      `/api/v1/ranks/leaderboard${queryString({ page, size })}`,
      { auth: "required" },
    ),

  userAwards: (userId: number, page = 0, size = 20) =>
    apiClient.get<ApiPage<MarketAwardResponse>>(
      `/api/v1/ranks/${encodeURIComponent(String(userId))}/awards${queryString({ page, size })}`,
      { auth: "required" },
    ),

  marketAwards: (marketId: string, page = 0, size = 50) =>
    apiClient.get<ApiPage<MarketAwardResponse>>(
      `/api/v1/ranks/markets/${encodeURIComponent(marketId)}/awards${queryString({ page, size })}`,
      { auth: "required" },
    ),
};