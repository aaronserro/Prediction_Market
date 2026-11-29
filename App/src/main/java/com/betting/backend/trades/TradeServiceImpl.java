package com.betting.backend.trades;

import java.util.*;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.betting.backend.trades.dto.CreateTradeRequest;
import com.betting.backend.trades.dto.TradeResponse;
import com.betting.backend.user.User;

@Service
public class TradeServiceImpl implements TradeService {

    private final TradeRepo tradeRepo;
    private final TradeMutationExecutor mutationExecutor;

    public TradeServiceImpl(
            TradeRepo tradeRepo,
            TradeMutationExecutor mutationExecutor) {
        this.tradeRepo = tradeRepo;
        this.mutationExecutor = mutationExecutor;
    }


    // ---- Mapping helper ----
    private TradeResponse toResponse(Trade trade) {
        TradeResponse response = new TradeResponse();
        response.setId(trade.getId());
        response.setCreatedAt(trade.getCreatedAt());

        response.setMarketId(trade.getMarket().getId());
        response.setMarketTitle(trade.getMarket().getTitle());

        response.setOutcomeId(trade.getOutcome().getId());
        response.setOutcomeName(trade.getOutcome().getLabel());

        response.setQuantity(trade.getQuantity());
        response.setPricePerShare(trade.getPricePerShare());
        response.setTotalAmount(trade.getTotalAmount());
        response.setUser(trade.getUser().getUsername());

        response.setSide(trade.getside());
        // If TradeResponse has a side field:
        // response.setSide(trade.getSide());

        // If you later add walletBalanceAfterTrade:
        // response.setWalletBalanceAfterTrade(...);

        return response;
    }

    // ---- Query methods now return DTOs ----

    @Override
    public List<TradeResponse> getTradesForUser(Long userId) {
        return tradeRepo.findByUserId(userId)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Override
    public List<TradeResponse> getTradesForUserInMarket(Long userId, UUID marketId) {
        return tradeRepo.findByUserIdAndMarketId(userId, marketId)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Override
    public List<TradeResponse> getTradesForMarket(UUID marketId) {
        return tradeRepo.findByMarketId(marketId)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public org.springframework.data.domain.Page<TradeResponse> getTradesForMarket(
            UUID marketId, org.springframework.data.domain.Pageable pageable) {
        return tradeRepo.findByMarketId(marketId, pageable).map(this::toResponse);
    }

    @Override
    public List<TradeResponse> getTradesForOutcomeInMarket(UUID marketId, UUID outcomeId) {
        return tradeRepo.findByMarketIdAndOutcomeId(marketId, outcomeId)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    public TradeResponse createSellTrade(
            CreateTradeRequest request, User currentUser, String idempotencyKey){
        validateCommand(request, currentUser, idempotencyKey);
        Trade replay = findReplay(request, currentUser, TradeSide.SELL, idempotencyKey);
        if (replay != null) {
            return toResponse(replay);
        }
        try {
            return toResponse(mutationExecutor.executeSell(
                    request, currentUser, idempotencyKey));
        } catch (DataIntegrityViolationException conflict) {
            return toResponse(recoverRace(
                    request, currentUser, TradeSide.SELL, idempotencyKey, conflict));
        }
    }

    public TradeResponse createBuyTrade(
            CreateTradeRequest request, User currentUser, String idempotencyKey) {
        validateCommand(request, currentUser, idempotencyKey);
        Trade replay = findReplay(request, currentUser, TradeSide.BUY, idempotencyKey);
        if (replay != null) {
            return toResponse(replay);
        }
        try {
            return toResponse(mutationExecutor.executeBuy(
                    request, currentUser, idempotencyKey));
        } catch (DataIntegrityViolationException conflict) {
            return toResponse(recoverRace(
                    request, currentUser, TradeSide.BUY, idempotencyKey, conflict));
        }
    }

    private Trade recoverRace(
            CreateTradeRequest request,
            User currentUser,
            TradeSide side,
            String idempotencyKey,
            DataIntegrityViolationException conflict) {
        Trade winner = tradeRepo.findByIdempotencyKey(idempotencyKey).orElse(null);
        if (winner == null) {
            throw conflict;
        }
        return TradeMutationExecutor.requireMatchingIntent(
                winner, request, currentUser, side, idempotencyKey);
    }

    private void validateCommand(
            CreateTradeRequest request, User currentUser, String idempotencyKey) {
        if (request == null) {
            throw new IllegalArgumentException("Trade request cannot be null");
        }
        if (currentUser == null || currentUser.getId() == null) {
            throw new IllegalArgumentException("Authenticated user is required");
        }
        if (request.getMarketId() == null || request.getOutcomeId() == null) {
            throw new IllegalArgumentException("Market and outcome are required");
        }
        TradeLimits.requireValidQuantity(request.getQuantity());
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            throw new IllegalArgumentException("Idempotency-Key is required");
        }
        if (idempotencyKey.length() > 128) {
            throw new IllegalArgumentException("Idempotency-Key must not exceed 128 characters");
        }
    }

    private Trade findReplay(
            CreateTradeRequest request,
            User currentUser,
            TradeSide side,
            String idempotencyKey) {
        Trade existing = tradeRepo.findByIdempotencyKey(idempotencyKey).orElse(null);
        if (existing == null) {
            return null;
        }
        return TradeMutationExecutor.requireMatchingIntent(
            existing, request, currentUser, side, idempotencyKey);
    }
}
