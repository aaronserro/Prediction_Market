package com.betting.backend.trades;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.betting.backend.audit.AuditService;
import com.betting.backend.markets.Market;
import com.betting.backend.markets.MarketRepository;
import com.betting.backend.markets.Outcome;
import com.betting.backend.markets.OutcomeRepository;
import com.betting.backend.markets.PricingService;
import com.betting.backend.positions.PositionService;
import com.betting.backend.trades.dto.CreateTradeRequest;
import com.betting.backend.user.User;
import com.betting.backend.wallet.Exceptions.DuplicateOperationException;
import com.betting.backend.wallet.Service.WalletService;

@Service
public class TradeMutationExecutor {

    private final TradeRepo tradeRepo;
    private final OutcomeRepository outcomeRepo;
    private final MarketRepository marketRepo;
    private final PositionService positionService;
    private final PricingService pricingService;
    private final WalletService walletService;
    private final AuditService auditService;

    public TradeMutationExecutor(
            TradeRepo tradeRepo,
            OutcomeRepository outcomeRepository,
            MarketRepository marketRepository,
            PositionService positionService,
            PricingService pricingService,
            WalletService walletService,
            AuditService auditService) {
        this.tradeRepo = tradeRepo;
        this.outcomeRepo = outcomeRepository;
        this.marketRepo = marketRepository;
        this.positionService = positionService;
        this.pricingService = pricingService;
        this.walletService = walletService;
        this.auditService = auditService;
    }

    @Transactional
    public Trade executeBuy(
            CreateTradeRequest request, User currentUser, String idempotencyKey) {
        Market market = lockActiveMarket(request);
        Trade replay = findReplay(request, currentUser, TradeSide.BUY, idempotencyKey);
        if (replay != null) {
            return replay;
        }

        Outcome outcome = loadOutcome(request, market);
        int quantity = request.getQuantity();
        long totalAmount = pricingService.quoteBuyCost(
                market.getId(), outcome.getId(), quantity);
        int pricePerShare = pricePerShare(totalAmount, quantity);

        String refId = "BUY:market=" + market.getId()
                + ",outcome=" + outcome.getId() + ",qty=" + quantity;
        walletService.debit(
                totalAmount, currentUser.getId(), idempotencyKey + ":wallet", refId);

        outcome.incremementOutstanding(quantity);
        outcomeRepo.saveAndFlush(outcome);

        Trade savedTrade = saveTrade(
                request, currentUser, market, outcome, TradeSide.BUY,
                idempotencyKey, pricePerShare, totalAmount);
        positionService.applyBuy(currentUser, outcome.getId(), quantity, totalAmount);
        auditTrade(savedTrade, currentUser, TradeSide.BUY);
        return savedTrade;
    }

    @Transactional
    public Trade executeSell(
            CreateTradeRequest request, User currentUser, String idempotencyKey) {
        Market market = lockActiveMarket(request);
        Trade replay = findReplay(request, currentUser, TradeSide.SELL, idempotencyKey);
        if (replay != null) {
            return replay;
        }

        Outcome outcome = loadOutcome(request, market);
        int quantity = request.getQuantity();
        long totalAmount = pricingService.quoteSellPayout(
                market.getId(), outcome.getId(), quantity);
        int pricePerShare = pricePerShare(totalAmount, quantity);

        positionService.applySell(currentUser, outcome.getId(), quantity, totalAmount);
        outcome.incremementOutstanding(-quantity);
        outcomeRepo.saveAndFlush(outcome);

        String refId = "SELL:market=" + market.getId()
                + ",outcome=" + outcome.getId() + ",qty=" + quantity;
        walletService.credit(
                totalAmount, currentUser.getId(), idempotencyKey + ":wallet", refId);

        Trade savedTrade = saveTrade(
                request, currentUser, market, outcome, TradeSide.SELL,
                idempotencyKey, pricePerShare, totalAmount);
        auditTrade(savedTrade, currentUser, TradeSide.SELL);
        return savedTrade;
    }

    static Trade requireMatchingIntent(
            Trade existing,
            CreateTradeRequest request,
            User currentUser,
            TradeSide side,
            String idempotencyKey) {
        boolean matches = existing.getUser().getId().equals(currentUser.getId())
                && existing.getside() == side
                && existing.getMarket().getId().equals(request.getMarketId())
                && existing.getOutcome().getId().equals(request.getOutcomeId())
                && existing.getQuantity() == request.getQuantity();
        if (matches) {
            return existing;
        }
        throw new DuplicateOperationException(
                idempotencyKey,
                "TRADE_" + side,
                "Idempotency key already used for a different trade");
    }

    private Market lockActiveMarket(CreateTradeRequest request) {
        Market market = marketRepo.findByIdForUpdate(request.getMarketId())
                .orElseThrow(() -> new IllegalArgumentException(
                        "Market not found with id: " + request.getMarketId()));
        if (!market.isActive()) {
            throw new IllegalStateException("Market is not active for trading");
        }
        return market;
    }

    private Trade findReplay(
            CreateTradeRequest request,
            User currentUser,
            TradeSide side,
            String idempotencyKey) {
        return tradeRepo.findByIdempotencyKey(idempotencyKey)
                .map(existing -> requireMatchingIntent(
                        existing, request, currentUser, side, idempotencyKey))
                .orElse(null);
    }

    private Outcome loadOutcome(CreateTradeRequest request, Market market) {
        Outcome outcome = outcomeRepo.findById(request.getOutcomeId())
                .orElseThrow(() -> new IllegalArgumentException(
                        "Outcome not found with id: " + request.getOutcomeId()));
        if (!outcome.getMarket().getId().equals(market.getId())) {
            throw new IllegalArgumentException(
                    "Outcome does not belong to the specified market");
        }
        return outcome;
    }

    private Trade saveTrade(
            CreateTradeRequest request,
            User currentUser,
            Market market,
            Outcome outcome,
            TradeSide side,
            String idempotencyKey,
            int pricePerShare,
            long totalAmount) {
        Trade trade = new Trade();
        trade.setUser(currentUser);
        trade.setMarket(market);
        trade.setOutcome(outcome);
        trade.setQuantity(request.getQuantity());
        trade.setPricePerShare(pricePerShare);
        trade.setTotalAmount(totalAmount);
        trade.setside(side);
        trade.setIdempotencyKey(idempotencyKey);
        return tradeRepo.saveAndFlush(trade);
    }

    private void auditTrade(Trade trade, User currentUser, TradeSide side) {
        auditService.successInTransaction(
                currentUser.getId(), "TRADE_" + side, "TRADE", trade.getId().toString());
    }

    private static int pricePerShare(long totalAmount, int quantity) {
        return (int) Math.round((double) totalAmount / (double) quantity);
    }
}