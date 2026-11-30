import type { ApiPage, PositionResponse } from "../../types/api";
import { apiClient, queryString } from "./client";

export const portfolioService = {
  mine: (page = 0, size = 20) =>
    apiClient.get<ApiPage<PositionResponse>>(
      `/api/v1/positions/me${queryString({ page, size })}`,
      { auth: "required" },
    ),
};
