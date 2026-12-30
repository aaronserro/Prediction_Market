package com.betting.backend.positions;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.security.Principal;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;

import com.betting.backend.markets.Market;
import com.betting.backend.markets.MarketRepository;
import com.betting.backend.markets.MarketStatus;
import com.betting.backend.markets.Outcome;
import com.betting.backend.markets.PricingService;
import com.betting.backend.user.User;
import com.betting.backend.user.UserRepository;
import com.betting.backend.wallet.Repository.WalletRepository;
import com.betting.backend.wallet.model.Wallet;

class PositionControllerTest {

    private PositionRepository positionRepository;
    private UserRepository userRepository;
    private MarketRepository marketRepository;
    private WalletRepository walletRepository;
    private PricingService pricingService;
    private PositionController controller;

    @BeforeEach
    void setUp() {
        positionRepository = mock(PositionRepository.class);
        userRepository = mock(UserRepository.class);
        marketRepository = mock(MarketRepository.class);
        walletRepository = mock(WalletRepository.class);
        pricingService = mock(PricingService.class);
        controller = new PositionController(positionRepository, userRepository,
                pricingService, marketRepository, walletRepository);

        User user = new User();
        user.setId(42L);
        user.setUsername("trader");
        when(userRepository.findByUsername("trader")).thenReturn(Optional.of(user));
        when(positionRepository.findAllByUser_IdWithMarket(eq(42L), any(Pageable.class)))
                .thenReturn(Page.empty());
        when(positionRepository.findAllByUser_IdWithMarketUnpaged(42L))
                .thenReturn(List.of());
        when(walletRepository.findByUser_Id(42L)).thenReturn(Optional.empty());
    }

    @Test
    void authenticatedPositionReadIsNoStoreAndUsesBoundedPagination() {
        Principal principal = () -> "trader";

        var response = controller.getMyPositions(principal, -4, 500);

        assertThat(response.getHeaders().getCacheControl()).contains("no-store");
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().items()).isEmpty();
        assertThat(response.getBody().summary().netWorthCents()).isZero();

        ArgumentCaptor<Pageable> pageable = ArgumentCaptor.forClass(Pageable.class);
        verify(positionRepository).findAllByUser_IdWithMarket(eq(42L), pageable.capture());
        assertThat(pageable.getValue().getPageNumber()).isZero();
        assertThat(pageable.getValue().getPageSize()).isEqualTo(100);
        assertThat(pageable.getValue().getSort().getOrderFor("createdAt")).isNotNull();
    }

    @Test
    void summaryIncludesPositionsBeyondTheVisiblePage() {
        Principal principal = () -> "trader";
        List<Position> allPositions = new ArrayList<>();

        Market market = new Market();
        market.setId(UUID.randomUUID());
        market.setStatus(MarketStatus.RESOLVED);
        UUID winnerId = UUID.randomUUID();
        market.setWinningOutcomeId(winnerId);

        for (int i = 0; i < 21; i++) {
            UUID outcomeId = winnerId;
            Outcome outcome = new Outcome();
            outcome.setId(outcomeId);
            outcome.setMarket(market);

            Position position = new Position();
            position.setQuantity(10);
            position.setCostBasisCents(500L);
            position.setOutcome(outcome);
            position.setMarketId(market.getId());
            position.setMarketName("Market");
            position.setRealizedPnl(0L);
            allPositions.add(position);
        }

        List<Position> firstPage = allPositions.subList(0, 20);
        Pageable pageable = PageRequest.of(0, 20);
        Page<Position> page = new PageImpl<>(firstPage, pageable, allPositions.size());

        when(positionRepository.findAllByUser_IdWithMarket(eq(42L), any(Pageable.class)))
                .thenReturn(page);
        when(positionRepository.findAllByUser_IdWithMarketUnpaged(42L))
                .thenReturn(allPositions);
        when(marketRepository.findById(market.getId())).thenReturn(Optional.of(market));

        User user = userRepository.findByUsername("trader").orElseThrow();
        Wallet wallet = new Wallet(user);
        wallet.setBalanceCents(3000L);
        when(walletRepository.findByUser_Id(42L)).thenReturn(Optional.of(wallet));

        var response = controller.getMyPositions(principal, 0, 20);

        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().items()).hasSize(20);
        assertThat(response.getBody().totalElements()).isEqualTo(21);

        var summary = response.getBody().summary();
        assertThat(summary.openCostBasisCents()).isEqualTo(21 * 500L);
        assertThat(summary.openPositionValueCents()).isEqualTo(21 * 10L * 100L);
        assertThat(summary.unrealizedPnlCents()).isEqualTo(21 * 500L);
        assertThat(summary.realizedPnlCents()).isZero();
        assertThat(summary.totalPnlCents()).isEqualTo(21 * 500L);
        assertThat(summary.netWorthCents()).isEqualTo(3000L + 21 * 10L * 100L);
    }

    @Test
    void zeroQuantityPositionDoesNotAffectOpenTotalsButKeepsRealizedPnl() {
        Principal principal = () -> "trader";

        Market market = new Market();
        market.setId(UUID.randomUUID());
        market.setStatus(MarketStatus.ACTIVE);

        Outcome outcome = new Outcome();
        outcome.setId(UUID.randomUUID());
        outcome.setMarket(market);

        Position open = new Position();
        open.setQuantity(2);
        open.setCostBasisCents(100L);
        open.setOutcome(outcome);
        open.setMarketId(market.getId());
        open.setRealizedPnl(null);

        Position closed = new Position();
        closed.setQuantity(0);
        closed.setCostBasisCents(0L);
        closed.setOutcome(outcome);
        closed.setMarketId(market.getId());
        closed.setRealizedPnl(75L);

        when(positionRepository.findAllByUser_IdWithMarket(eq(42L), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(open, closed), PageRequest.of(0, 20), 2));
        when(positionRepository.findAllByUser_IdWithMarketUnpaged(42L))
                .thenReturn(List.of(open, closed));
        when(marketRepository.findById(market.getId())).thenReturn(Optional.of(market));
        when(pricingService.getSpotprice(market.getId(), outcome.getId())).thenReturn(60);

        var response = controller.getMyPositions(principal, 0, 20);

        var summary = response.getBody().summary();
        assertThat(summary.openCostBasisCents()).isEqualTo(100L);
        assertThat(summary.openPositionValueCents()).isEqualTo(120L);
        assertThat(summary.unrealizedPnlCents()).isEqualTo(20L);
        assertThat(summary.realizedPnlCents()).isEqualTo(75L);
        assertThat(summary.totalPnlCents()).isEqualTo(95L);
        assertThat(summary.netWorthCents()).isEqualTo(120L);
    }
}
