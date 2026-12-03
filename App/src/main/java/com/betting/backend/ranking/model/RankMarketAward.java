package com.betting.backend.ranking.model;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;


@Entity
@Table(
        name = "rank_market_awards"
)
public class RankMarketAward {

    @Id
    @Column(nullable = false, updatable = false)
    private UUID id;

    @Column(name = "market_id", nullable = false, updatable = false)
    private UUID marketId;

    @Column(name = "user_id", nullable = false, updatable = false)
    private Long userId;

    /**
     * Signed score produced directly by the ranking formula.
     *
     * This value is not affected by an account or tier floor.
     */
    @Column(name = "calculated_points", nullable = false, updatable = false)
    private long calculatedPoints;

    /**
     * Signed amount added to the user's aggregate.
     *
     * This equals calculatedPoints because no floor is enforced.
     */
    @Column(name = "applied_points", nullable = false, updatable = false)
    private long appliedPoints;

    @Column(name = "balance_after", nullable = false, updatable = false)
    private long balanceAfter;

    /**
     * Exact unrounded logarithmic score:
     *
     * realizedPnlCents / (100 * liquidityB)
     */
    @Column(name = "raw_log_score", nullable = false, updatable = false)
    private double rawLogScore;

    @Column(
            name = "formula_version",
            nullable = false,
            updatable = false,
            length = 32
    )
    private String formulaVersion;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected RankMarketAward() {
        // Required by JPA.
    }

    public RankMarketAward(
            UUID marketId,
            Long userId,
            long calculatedPoints,
            long appliedPoints,
            long balanceAfter,
            double rawLogScore,
            String formulaVersion
    ) {
        this.id = UUID.randomUUID();
        this.marketId = Objects.requireNonNull(
                marketId,
                "marketId cannot be null"
        );
        this.userId = Objects.requireNonNull(
                userId,
                "userId cannot be null"
        );
        this.calculatedPoints = calculatedPoints;
        this.appliedPoints = appliedPoints;
        this.balanceAfter = balanceAfter;
        this.rawLogScore = requireFinite(
                rawLogScore,
                "rawLogScore"
        );
        this.formulaVersion = requireNonBlank(
                formulaVersion,
                "formulaVersion"
        );
    }

    @PrePersist
    void onCreate() {
        if (id == null) {
            id = UUID.randomUUID();
        }
        if (createdAt == null) {
            createdAt = Instant.now();
        }

        validateState();
    }

    private void validateState() {
        Objects.requireNonNull(marketId, "marketId cannot be null");
        Objects.requireNonNull(userId, "userId cannot be null");
        requireFinite(rawLogScore, "rawLogScore");
        requireNonBlank(formulaVersion, "formulaVersion");
    }

    private static double requireFinite(double value, String field) {
        if (!Double.isFinite(value)) {
            throw new IllegalArgumentException(
                    field + " must be finite"
            );
        }
        return value;
    }

    private static String requireNonBlank(
            String value,
            String field
    ) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException(
                    field + " cannot be null or blank"
            );
        }
        return value;
    }

    public UUID getId() {
        return id;
    }

    public UUID getMarketId() {
        return marketId;
    }

    public Long getUserId() {
        return userId;
    }

    public long getCalculatedPoints() {
        return calculatedPoints;
    }

    public long getAppliedPoints() {
        return appliedPoints;
    }

    public long getBalanceAfter() {
        return balanceAfter;
    }

    public double getRawLogScore() {
        return rawLogScore;
    }

    public String getFormulaVersion() {
        return formulaVersion;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}