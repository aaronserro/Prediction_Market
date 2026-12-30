package com.betting.backend.positions.dto;

import java.util.List;

import com.betting.backend.positions.PositionResponse;

/**
 * Paginated positions response with the existing page fields and a portfolio summary.
 */
public record PositionPageResponse(
        List<PositionResponse> items,
        int page,
        int size,
        long totalElements,
        int totalPages,
        boolean hasNext,
        PositionSummaryResponse summary) {
}