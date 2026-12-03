package com.betting.backend.ranking.Repo;

import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.betting.backend.ranking.model.UserRank;

import jakarta.persistence.LockModeType;

public interface UserRankRepository
        extends JpaRepository<UserRank, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select rank
            from UserRank rank
            where rank.userId = :userId
            """)
    Optional<UserRank> findByUserIdForUpdate(
            @Param("userId") Long userId
    );

    @Query("""
            select rank
            from UserRank rank
            order by rank.overallPoints desc, rank.userId asc
            """)
    Page<UserRank> findLeaderboard(Pageable pageable);
}