package com.betting.backend.ranking.dto;

import java.time.Instant;
import java.util.UUID;

public record MarketAwardResponse(
	UUID marketId,
	String marketTitle,
	Long userId,
	String username,
	long points,
	double rawLogScore,
	String formulaVersion,
	Instant createdAt) {
}
