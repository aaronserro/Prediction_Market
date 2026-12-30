package com.betting.backend.positions.dto;

/**
 * Aggregate portfolio values, all expressed in cents.
 *
 * <p>{@code unrealizedPnlCents} covers open positions only. Net worth is the
 * wallet balance plus the current value of open positions; total P&amp;L is
 * unrealized P&amp;L plus realized P&amp;L.</p>
 */
public record PositionSummaryResponse(
        long walletBalanceCents,
        long openCostBasisCents,
        long openPositionValueCents,
        long unrealizedPnlCents,
        long realizedPnlCents,
        long totalPnlCents,
        long netWorthCents) {
}