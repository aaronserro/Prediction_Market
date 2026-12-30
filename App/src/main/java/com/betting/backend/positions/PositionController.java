// File: src/main/java/com/betting/backend/positions/PositionController.java
package com.betting.backend.positions;

import java.security.Principal;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.transaction.annotation.Transactional;

import com.betting.backend.positions.dto.PositionPageResponse;
import com.betting.backend.positions.dto.PositionSummaryResponse;
import com.betting.backend.user.User;
import com.betting.backend.user.UserRepository;
import com.betting.backend.markets.PricingService;
import com.betting.backend.markets.Market;
import com.betting.backend.markets.MarketRepository;
import com.betting.backend.markets.MarketStatus;
import com.betting.backend.wallet.Repository.WalletRepository;

/**
 * Read-only endpoint for the user's portfolio.
 *
 * GET /api/v1/positions/me
 */
@RestController
@RequestMapping("/api/v1/positions")
public class PositionController {

    private static final Logger log = LoggerFactory.getLogger(PositionController.class);

    private final PositionRepository positionRepository;
    private final UserRepository userRepository;
    private final PricingService pricingService;
    private final MarketRepository marketRepository;
    private final WalletRepository walletRepository;

    public PositionController(PositionRepository positionRepository,
                              UserRepository userRepository,
                              PricingService pricingService,
                              MarketRepository marketRepository,
                              WalletRepository walletRepository) {
        this.positionRepository = positionRepository;
        this.userRepository = userRepository;
        this.pricingService = pricingService;
        this.marketRepository = marketRepository;
        this.walletRepository = walletRepository;
    }

    @GetMapping("/me")
    @Transactional(readOnly = true)
    public ResponseEntity<PositionPageResponse> getMyPositions(
            Principal principal,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        String username = principal.getName();
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new RuntimeException("User not found for: " + username));

        var positions = positionRepository.findAllByUser_IdWithMarket(user.getId(),
            PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 100),
                Sort.by(Sort.Direction.DESC, "createdAt")));
        List<Position> allPositions = positionRepository.findAllByUser_IdWithMarketUnpaged(user.getId());

        List<PositionResponse> out = new ArrayList<>();
        for (Position p : positions) {
            UUID outcomeId = p.getOutcome().getId();

            // Use marketId and marketName from Position entity, with fallback to outcome's market
            UUID marketId = getMarketId(p);
            String marketTitle = p.getMarketName();

            // Fallback for existing positions that don't have marketId/marketName populated
            if (marketTitle == null && p.getOutcome().getMarket() != null) {
                marketTitle = p.getOutcome().getMarket().getTitle();
            }

            // Skip positions with no market info
            if (marketId == null) {
                log.warn("Skipping position without market ID positionId={}", p.getId());
                continue;
            }

            String outcomeName = safeOutcomeName(p);

            int qty = p.getQuantity();
            long costBasis = p.getCostBasisCents();
            long avgBuy = (qty > 0) ? (costBasis / qty) : 0;

            // Closed/settled rows (qty 0) keep only realized P&L; skip live pricing.
            long currentPrice = qty > 0 ? getCurrentPriceCents(marketId, outcomeId) : 0L;

            long marketValue = (long) qty * currentPrice;
            long unrealized = marketValue - costBasis;
            long realized = (p.getRealizedPnl() == null) ? 0L : p.getRealizedPnl();

            out.add(new PositionResponse(
                    marketTitle,
                    marketId,
                    outcomeId,
                    outcomeName,
                    qty,
                    costBasis,
                    avgBuy,
                    currentPrice,
                    marketValue,
                    unrealized,
                    realized
            ));
        }

        PositionPageResponse response = new PositionPageResponse(out, positions.getNumber(),
            positions.getSize(), positions.getTotalElements(), positions.getTotalPages(),
            positions.hasNext(), summarizePositions(user.getId(), allPositions));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(response);
    }

    private PositionSummaryResponse summarizePositions(Long userId, List<Position> positions) {
        long walletBalanceCents = walletRepository.findByUser_Id(userId)
                .map(wallet -> wallet.getBalanceCents())
                .orElse(0L);
        long openCostBasisCents = 0L;
        long openPositionValueCents = 0L;
        long realizedPnlCents = 0L;

        for (Position position : positions) {
            realizedPnlCents = Math.addExact(realizedPnlCents,
                    position.getRealizedPnl() == null ? 0L : position.getRealizedPnl());

            int quantity = position.getQuantity();
            if (quantity <= 0) {
                continue;
            }

            UUID marketId = getMarketId(position);
            UUID outcomeId = position.getOutcome().getId();
            long currentPriceCents = getCurrentPriceCents(marketId, outcomeId);
            long marketValueCents = Math.multiplyExact((long) quantity, currentPriceCents);

            openCostBasisCents = Math.addExact(openCostBasisCents, position.getCostBasisCents());
            openPositionValueCents = Math.addExact(openPositionValueCents, marketValueCents);
        }

        long unrealizedPnlCents = Math.subtractExact(openPositionValueCents, openCostBasisCents);
        long totalPnlCents = Math.addExact(unrealizedPnlCents, realizedPnlCents);
        long netWorthCents = Math.addExact(walletBalanceCents, openPositionValueCents);

        return new PositionSummaryResponse(walletBalanceCents, openCostBasisCents,
                openPositionValueCents, unrealizedPnlCents, realizedPnlCents,
                totalPnlCents, netWorthCents);
    }

    private UUID getMarketId(Position position) {
        UUID marketId = position.getMarketId();
        if (marketId == null && position.getOutcome().getMarket() != null) {
            marketId = position.getOutcome().getMarket().getId();
        }
        return marketId;
    }

    /**
     * Get the current price for an outcome based on market status.
     * Returns price in cents (0-100).
     * - RESOLVED: 100 if winning outcome, 0 otherwise
     * - ACTIVE: LMSR spot price
     * - CLOSED: frozen at last active price (returns spot price)
     */
    private long getCurrentPriceCents(UUID marketId, UUID outcomeId) {
        try {
            if (marketId == null || outcomeId == null) {
                return 50L; // default fallback if market info is missing
            }

            // Get market to check status
            Market market = marketRepository.findById(marketId).orElse(null);
            if (market == null) {
                return 50L;
            }

            // If market is RESOLVED, return 100 for winner, 0 for losers
            if (market.getStatus() == MarketStatus.RESOLVED) {
                UUID winningOutcomeId = market.getWinningOutcomeId();
                if (winningOutcomeId != null && winningOutcomeId.equals(outcomeId)) {
                    return 100L; // Winner gets $1.00 per share
                } else {
                    return 0L; // Losers get $0.00 per share
                }
            }

            // If market is ACTIVE or CLOSED, use LMSR pricing
            // (CLOSED markets show last known price before closing)
            return pricingService.getSpotprice(marketId, outcomeId);

        } catch (Exception e) {
            // Fallback to 50 cents if pricing fails
            log.warn("Unable to price position marketId={} outcomeId={}; using fallback",
                    marketId, outcomeId);
            return 50L;
        }
    }

    private String safeOutcomeName(Position p) {
        try {
            // Most common
            return p.getOutcome().getLabel();
        } catch (Exception ignored) {
            // If Outcome doesn't have getName(), at least return the id
            return p.getOutcome().getId().toString();
        }
    }
}
