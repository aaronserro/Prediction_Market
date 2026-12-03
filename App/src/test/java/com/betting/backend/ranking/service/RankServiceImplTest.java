package com.betting.backend.ranking.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import com.betting.backend.markets.Market;
import com.betting.backend.markets.MarketRepository;
import com.betting.backend.markets.MarketStatus;
import com.betting.backend.markets.Outcome;
import com.betting.backend.positions.Position;
import com.betting.backend.positions.PositionRepository;
import com.betting.backend.positions.PositionStatus;
import com.betting.backend.ranking.Repo.RankMarketAwardRepository;
import com.betting.backend.ranking.Repo.UserRankRepository;
import com.betting.backend.ranking.model.RankMarketAward;
import com.betting.backend.ranking.model.UserRank;
import com.betting.backend.user.User;
import com.betting.backend.user.UserRepository;

class RankServiceImplTest {

    private final MarketRepository markets = mock(MarketRepository.class);
    private final PositionRepository positions = mock(PositionRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final UserRankRepository ranks = mock(UserRankRepository.class);
    private final RankMarketAwardRepository awards = mock(RankMarketAwardRepository.class);

    private final RankServiceImpl service = new RankServiceImpl(
            markets,
            positions,
            users,
            ranks,
            awards);

    private UUID marketId;
    private UUID winnerId;
    private Market market;

    @BeforeEach
    void setUp() {
        marketId = UUID.randomUUID();
        winnerId = UUID.randomUUID();
        market = market(marketId, winnerId, 100);

        when(markets.findById(marketId)).thenReturn(Optional.of(market));
        when(awards.existsByMarketId(marketId)).thenReturn(false);
        when(ranks.save(any(UserRank.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(awards.save(any(RankMarketAward.class))).thenAnswer(invocation -> invocation.getArgument(0));
    }

    @Test
    void positivePnlAddsPoints() {
        User user = user(10L);
        when(positions.findAllForRankAllocation(marketId))
                .thenReturn(List.of(position(user, winnerId, 5_000L, 25, PositionStatus.SETTLED)));
        prepareUser(user);

        service.allocatePoints(marketId, winnerId);

        UserRank savedRank = captureSavedRank();
        RankMarketAward savedAward = captureSavedAward();
        assertThat(savedRank.getOverallPoints()).isEqualTo(50L);
        assertThat(savedRank.getResolvedMarketsCount()).isEqualTo(1L);
        assertThat(savedAward.getPoints()).isEqualTo(50L);
    }

    @Test
    void negativePnlSubtractsPoints() {
        User user = user(11L);
        when(positions.findAllForRankAllocation(marketId))
                .thenReturn(List.of(position(user, winnerId, -5_000L, 25, PositionStatus.SETTLED)));
        prepareUser(user);

        service.allocatePoints(marketId, winnerId);

        assertThat(captureSavedRank().getOverallPoints()).isEqualTo(-50L);
        assertThat(captureSavedAward().getPoints()).isEqualTo(-50L);
    }

    @Test
    void sumsMultipleOutcomesIntoOneScorePerUser() {
        User user = user(12L);
        UUID losingOutcomeId = UUID.randomUUID();
        when(positions.findAllForRankAllocation(marketId)).thenReturn(List.of(
                position(user, winnerId, 5_000L, 20, PositionStatus.SETTLED),
                position(user, losingOutcomeId, -2_000L, 10, PositionStatus.SETTLED)));
        prepareUser(user);

        service.allocatePoints(marketId, winnerId);

        assertThat(captureSavedRank().getOverallPoints()).isEqualTo(30L);
        assertThat(captureSavedAward().getPoints()).isEqualTo(30L);
        verify(awards, times(1)).save(any(RankMarketAward.class));
    }

    @Test
    void writesExactlyOneAwardPerUserAndMarket() {
        User first = user(13L);
        User second = user(14L);
        when(positions.findAllForRankAllocation(marketId)).thenReturn(List.of(
                position(first, winnerId, 1_000L, 10, PositionStatus.SETTLED),
                position(second, winnerId, 2_000L, 20, PositionStatus.SETTLED)));
        prepareUser(first);
        prepareUser(second);

        service.allocatePoints(marketId, winnerId);

        ArgumentCaptor<RankMarketAward> captor = ArgumentCaptor.forClass(RankMarketAward.class);
        verify(awards, times(2)).save(captor.capture());
        assertThat(captor.getAllValues())
                .extracting(RankMarketAward::getUserId)
                .containsExactly(13L, 14L);
        assertThat(captor.getAllValues())
                .extracting(RankMarketAward::getMarketId)
                .containsOnly(marketId);
    }

    @Test
    void repeatedAllocationDoesNotDuplicateAwards() {
        User user = user(15L);
        when(positions.findAllForRankAllocation(marketId))
                .thenReturn(List.of(position(user, winnerId, 1_000L, 10, PositionStatus.SETTLED)));
        when(awards.existsByMarketId(marketId)).thenReturn(false, true);
        prepareUser(user);

        service.allocatePoints(marketId, winnerId);
        service.allocatePoints(marketId, winnerId);

        verify(awards, times(1)).save(any(RankMarketAward.class));
        verify(ranks, times(1)).save(any(UserRank.class));
    }

    @Test
    void openPositionRejectsAllocation() {
        User user = user(16L);
        when(positions.findAllForRankAllocation(marketId))
                .thenReturn(List.of(position(user, winnerId, 0L, 5, PositionStatus.OPEN)));

        assertThatThrownBy(() -> service.allocatePoints(marketId, winnerId))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("OPEN");

        verify(ranks, never()).save(any());
        verify(awards, never()).save(any());
    }

    @Test
    void fullySoldUserStillReceivesAwardFromRetainedPnl() {
        User user = user(17L);
        when(positions.findAllForRankAllocation(marketId))
                .thenReturn(List.of(position(user, winnerId, 2_500L, 0, PositionStatus.SETTLED)));
        prepareUser(user);

        service.allocatePoints(marketId, winnerId);

        assertThat(captureSavedRank().getOverallPoints()).isEqualTo(25L);
        assertThat(captureSavedAward().getPoints()).isEqualTo(25L);
    }

    @Test
    void userWithoutRankRowReceivesZeroRank() {
        User user = user(18L);
        user.setUsername("new-trader");
        when(users.findById(18L)).thenReturn(Optional.of(user));
        when(ranks.findById(18L)).thenReturn(Optional.empty());

        var response = service.getRank(18L);

        assertThat(response.userId()).isEqualTo(18L);
        assertThat(response.username()).isEqualTo("new-trader");
        assertThat(response.overallPoints()).isZero();
        assertThat(response.resolvedMarketsCount()).isZero();
        assertThat(response.updatedAt()).isNull();
    }

    private void prepareUser(User user) {
        when(users.findByIdForUpdate(user.getId())).thenReturn(Optional.of(user));
        when(ranks.findByUserIdForUpdate(user.getId())).thenReturn(Optional.empty());
    }

    private UserRank captureSavedRank() {
        ArgumentCaptor<UserRank> captor = ArgumentCaptor.forClass(UserRank.class);
        verify(ranks).save(captor.capture());
        return captor.getValue();
    }

    private RankMarketAward captureSavedAward() {
        ArgumentCaptor<RankMarketAward> captor = ArgumentCaptor.forClass(RankMarketAward.class);
        verify(awards).save(captor.capture());
        return captor.getValue();
    }

    private static Market market(UUID id, UUID winnerId, int liquidityB) {
        Market market = new Market();
        market.setId(id);
        market.setStatus(MarketStatus.CLOSED);
        market.setWinningOutcomeId(winnerId);
        market.setLiquidityB(liquidityB);
        return market;
    }

    private static User user(long id) {
        User user = new User();
        user.setId(id);
        return user;
    }

    private static Position position(
            User user,
            UUID outcomeId,
            long realizedPnl,
            int quantity,
            PositionStatus status) {
        Outcome outcome = new Outcome();
        outcome.setId(outcomeId);

        Position position = new Position();
        position.setUser(user);
        position.setOutcome(outcome);
        position.setRealizedPnl(realizedPnl);
        position.setQuantity(quantity);
        position.setStatus(status);
        return position;
    }
}
