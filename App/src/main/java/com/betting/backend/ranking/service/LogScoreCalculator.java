package com.betting.backend.ranking.service;

import java.math.BigDecimal;
import java.math.RoundingMode;

public final class LogScoreCalculator {

    public static final String FORMULA_VERSION = "LOG_PNL_V1";

    private static final BigDecimal CENTS_PER_UNIT =
            BigDecimal.valueOf(100L);

    private LogScoreCalculator() {
    }

    public static Score calculate(
            long realizedPnlCents,
            int liquidityB
    ) {
        if (liquidityB < 1) {
            throw new IllegalArgumentException(
                    "liquidityB must be >= 1"
            );
        }

        BigDecimal pnlCents =
                BigDecimal.valueOf(realizedPnlCents);

        BigDecimal liquidity =
                BigDecimal.valueOf(liquidityB);

        double rawLogScore = pnlCents
                .divide(
                        CENTS_PER_UNIT.multiply(liquidity),
                        16,
                        RoundingMode.HALF_EVEN
                )
                .doubleValue();

        // 100 XP * pnlUnits / b
        // = 100 * (pnlCents / 100) / b
        // = pnlCents / b
        long points = pnlCents
                .divide(
                        liquidity,
                        0,
                        RoundingMode.HALF_UP
                )
                .longValueExact();

        return new Score(
                rawLogScore,
                points,
                FORMULA_VERSION
        );
    }

    public record Score(
            double rawLogScore,
            long calculatedPoints,
            String formulaVersion
    ) {
    }
}