package com.betting.backend.ranking.service;

import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import com.betting.backend.ranking.dto.LeaderboardEntryResponse;
import com.betting.backend.ranking.dto.MarketAwardResponse;
import com.betting.backend.ranking.dto.RankResponse;

public interface RankService {

    /**
     * Allocates signed ranking points for every participant in a fully
     * settled market.
     *
     * Repeated calls for the same market must not duplicate awards.
     */
    void allocatePoints(UUID marketId, UUID winningOutcomeId);

    RankResponse getRank(long userId);

    Page<LeaderboardEntryResponse> getLeaderboard(Pageable pageable);

    Page<MarketAwardResponse> getUserAwards(long userId, Pageable pageable);

    Page<MarketAwardResponse> getMarketAwards(UUID marketId, Pageable pageable);
}