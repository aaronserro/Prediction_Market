package com.betting.backend.ranking.dto;

public record LeaderboardEntryResponse(
	long position,
	Long userId,
	String username,
	long overallPoints,
	long resolvedMarketsCount) {
}
