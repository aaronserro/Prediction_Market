package com.betting.backend.ranking.Repo;

import java.util.List;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import com.betting.backend.ranking.model.RankMarketAward;

public interface RankMarketAwardRepository
        extends JpaRepository<RankMarketAward, UUID> {

    boolean existsByMarketId(UUID marketId);

    boolean existsByMarketIdAndUserId(
            UUID marketId,
            Long userId
    );

    List<RankMarketAward> findByMarketIdOrderByUserIdAsc(
            UUID marketId
    );

    Page<RankMarketAward> findByMarketIdOrderByUserIdAsc(
            UUID marketId,
            Pageable pageable
    );

    Page<RankMarketAward> findByUserIdOrderByCreatedAtDesc(
            Long userId,
            Pageable pageable
    );
}