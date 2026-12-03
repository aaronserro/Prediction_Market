package com.betting.backend.ranking.Controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;

import com.betting.backend.auth.ratelimit.PublicReadRateLimiter;
import com.betting.backend.config.PageResponse;
import com.betting.backend.ranking.dto.LeaderboardEntryResponse;
import com.betting.backend.ranking.dto.MarketAwardResponse;
import com.betting.backend.ranking.dto.RankResponse;
import com.betting.backend.ranking.service.RankService;
import com.betting.backend.user.User;

import jakarta.servlet.http.HttpServletRequest;

class RankControllerTest {

    private final RankService ranks = mock(RankService.class);
    private final PublicReadRateLimiter rateLimiter = mock(PublicReadRateLimiter.class);
    private final HttpServletRequest request = mock(HttpServletRequest.class);
    private final RankController controller = new RankController(ranks, rateLimiter);

    @BeforeEach
    void setUp() {
        when(request.getRemoteAddr()).thenReturn("127.0.0.1");
    }

    @Test
    void existingFrontendRankEndpointReturnsNoStoreResponse() {
        RankResponse rank = new RankResponse(7L, "trader", -25L, 3L, Instant.now());
        when(ranks.getRank(7L)).thenReturn(rank);

        var response = controller.getRank(7L, request);

        assertThat(response.getBody()).isEqualTo(rank);
        assertThat(response.getHeaders().getCacheControl()).contains("no-store");
        verify(rateLimiter).checkMarketList("127.0.0.1");
    }

    @Test
    void myRankUsesAuthenticatedUserId() {
        User user = new User();
        user.setId(8L);
        RankResponse rank = new RankResponse(8L, "me", 40L, 2L, Instant.now());
        when(ranks.getRank(8L)).thenReturn(rank);

        var response = controller.getMyRank(user, request);

        assertThat(response.getBody()).isEqualTo(rank);
        verify(ranks).getRank(8L);
    }

    @Test
    void leaderboardCapsPageSizeAndWrapsPageMetadata() {
        LeaderboardEntryResponse entry =
                new LeaderboardEntryResponse(1L, 9L, "leader", 100L, 4L);
        when(ranks.getLeaderboard(any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(entry)));

        var response = controller.getLeaderboard(-1, 500, request);

        ArgumentCaptor<Pageable> pageable = ArgumentCaptor.forClass(Pageable.class);
        verify(ranks).getLeaderboard(pageable.capture());
        assertThat(pageable.getValue().getPageNumber()).isZero();
        assertThat(pageable.getValue().getPageSize()).isEqualTo(100);
        PageResponse<LeaderboardEntryResponse> body = response.getBody();
        assertThat(body).isNotNull();
        assertThat(body.items()).containsExactly(entry);
    }

    @Test
    void userAwardHistoryReturnsSignedPoints() {
        UUID marketId = UUID.randomUUID();
        MarketAwardResponse award = new MarketAwardResponse(
                marketId,
                "Test market",
                10L,
                "trader",
                -12L,
                -0.12,
                "LOG_PNL_V1",
                Instant.now());
        when(ranks.getUserAwards(any(Long.class), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(award)));

        var response = controller.getUserAwards(10L, 0, 20, request);

        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().items())
                .singleElement()
                .extracting(MarketAwardResponse::points)
                .isEqualTo(-12L);
    }
}
