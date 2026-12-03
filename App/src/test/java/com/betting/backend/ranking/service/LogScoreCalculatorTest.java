package com.betting.backend.ranking.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

class LogScoreCalculatorTest {

    @ParameterizedTest
    @CsvSource({
            "5000, 100, 50, 0.5",
            "-5000, 100, -50, -0.5",
            "5000, 200, 25, 0.25",
            "-5000, 200, -25, -0.25",
            "0, 100, 0, 0.0"
    })
    void calculatesSignedPointsAndRawLogScore(
            long realizedPnlCents,
            int liquidityB,
            long expectedPoints,
            double expectedRawLogScore) {
        LogScoreCalculator.Score score =
                LogScoreCalculator.calculate(realizedPnlCents, liquidityB);

        assertEquals(expectedPoints, score.calculatedPoints());
        assertEquals(expectedRawLogScore, score.rawLogScore(), 1.0e-12);
        assertEquals(LogScoreCalculator.FORMULA_VERSION, score.formulaVersion());
    }

    @ParameterizedTest
    @CsvSource({
            "50, 1",
            "-50, -1",
            "49, 0",
            "-49, 0",
            "150, 2",
            "-150, -2"
    })
    void roundsHalfAwayFromZeroSymmetrically(
            long realizedPnlCents,
            long expectedPoints) {
        LogScoreCalculator.Score score =
                LogScoreCalculator.calculate(realizedPnlCents, 100);

        assertEquals(expectedPoints, score.calculatedPoints());
    }

    @Test
    void preservesExactPointIdentityWhenPnlIsDivisibleByLiquidity() {
        long realizedPnlCents = 12_345L;
        int liquidityB = 5;

        LogScoreCalculator.Score score =
                LogScoreCalculator.calculate(realizedPnlCents, liquidityB);

        assertEquals(realizedPnlCents / liquidityB, score.calculatedPoints());
        assertEquals(
                realizedPnlCents / (100.0 * liquidityB),
                score.rawLogScore(),
                1.0e-12
        );
    }

        @Test
        void matchesHandCalculatedBinaryLmsrTrade() {
                // b=100, initial p=0.5, and buying 100 winning shares gives:
                // pAfter=e/(e+1), cost=100*ln((e+1)/2)=62.0114507 units,
                // rounded cost=6201 cents, payout=10000 cents, P&L=3799 cents.
                double expectedLogPoints = 100.0 * Math.log(
                                0.7310585786300049 / 0.5
                );

                LogScoreCalculator.Score score =
                                LogScoreCalculator.calculate(3_799L, 100);

                assertEquals(38L, score.calculatedPoints());
                assertEquals(expectedLogPoints, score.rawLogScore() * 100.0, 0.002);
        }

    @ParameterizedTest
    @ValueSource(ints = {0, -1, Integer.MIN_VALUE})
    void rejectsInvalidLiquidity(int liquidityB) {
        IllegalArgumentException exception = assertThrows(
                IllegalArgumentException.class,
                () -> LogScoreCalculator.calculate(1_000L, liquidityB)
        );

        assertEquals("liquidityB must be >= 1", exception.getMessage());
    }
}
