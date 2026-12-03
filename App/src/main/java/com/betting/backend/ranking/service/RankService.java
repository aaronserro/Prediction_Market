package com.betting.backend.ranking.service;

import java.util.UUID;

public interface RankService {

    /**
     * Allocates signed ranking points for every participant in a fully
     * settled market.
     *
     * Repeated calls for the same market must not duplicate awards.
     */
    void allocatePoints(UUID marketId, UUID winningOutcomeId);
}