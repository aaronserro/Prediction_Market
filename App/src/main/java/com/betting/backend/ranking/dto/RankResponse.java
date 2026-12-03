package com.betting.backend.ranking.dto;

import java.time.Instant;

public record RankResponse(
	Long userId,
	String username,
	long overallPoints,
	long resolvedMarketsCount,
	Instant updatedAt) {
}
