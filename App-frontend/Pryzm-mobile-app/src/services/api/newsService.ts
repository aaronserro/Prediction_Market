import type { MarketCategory, NewsResponse } from "../../types/api";
import { apiClient } from "./client";

export const newsService = {
  byCategory: (category: MarketCategory) =>
    apiClient.get<NewsResponse>(
      `/api/v1/news/${encodeURIComponent(category)}`,
      { auth: "optional" },
    ),
};
