package com.betting.backend.ranking.Controller;

import java.util.UUID;

import org.springframework.data.domain.PageRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.betting.backend.auth.ratelimit.PublicReadRateLimiter;
import com.betting.backend.config.PageResponse;
import com.betting.backend.ranking.dto.LeaderboardEntryResponse;
import com.betting.backend.ranking.dto.MarketAwardResponse;
import com.betting.backend.ranking.dto.RankResponse;
import com.betting.backend.ranking.service.RankService;
import com.betting.backend.user.User;

import jakarta.servlet.http.HttpServletRequest;

@RestController
@RequestMapping({"/api/ranks", "/api/v1/ranks"})
public class RankController {

	private final RankService rankService;
	private final PublicReadRateLimiter rateLimiter;

	public RankController(
			RankService rankService,
			PublicReadRateLimiter rateLimiter) {
		this.rankService = rankService;
		this.rateLimiter = rateLimiter;
	}

	@GetMapping("/me")
	public ResponseEntity<RankResponse> getMyRank(
			@AuthenticationPrincipal User user,
			HttpServletRequest request) {
		rateLimiter.checkMarketList(request.getRemoteAddr());
		return noStore(rankService.getRank(user.getId()));
	}

	@GetMapping("/{userId}")
	public ResponseEntity<RankResponse> getRank(
			@PathVariable long userId,
			HttpServletRequest request) {
		rateLimiter.checkMarketList(request.getRemoteAddr());
		return noStore(rankService.getRank(userId));
	}

	@GetMapping("/leaderboard")
	public ResponseEntity<PageResponse<LeaderboardEntryResponse>> getLeaderboard(
			@RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "50") int size,
			HttpServletRequest request) {
		rateLimiter.checkMarketList(request.getRemoteAddr());
		var result = rankService.getLeaderboard(pageRequest(page, size, 100));
		return noStore(PageResponse.from(result));
	}

	@GetMapping("/{userId}/awards")
	public ResponseEntity<PageResponse<MarketAwardResponse>> getUserAwards(
			@PathVariable long userId,
			@RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "20") int size,
			HttpServletRequest request) {
		rateLimiter.checkMarketList(request.getRemoteAddr());
		var result = rankService.getUserAwards(
				userId,
				pageRequest(page, size, 100));
		return noStore(PageResponse.from(result));
	}

	@GetMapping("/markets/{marketId}/awards")
	public ResponseEntity<PageResponse<MarketAwardResponse>> getMarketAwards(
			@PathVariable UUID marketId,
			@RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "50") int size,
			HttpServletRequest request) {
		rateLimiter.checkMarketList(request.getRemoteAddr());
		var result = rankService.getMarketAwards(
				marketId,
				pageRequest(page, size, 100));
		return noStore(PageResponse.from(result));
	}

	private static PageRequest pageRequest(int page, int size, int maximumSize) {
		return PageRequest.of(
				Math.max(page, 0),
				Math.min(Math.max(size, 1), maximumSize));
	}

	private static <T> ResponseEntity<T> noStore(T body) {
		return ResponseEntity.ok()
				.cacheControl(CacheControl.noStore())
				.body(body);
	}
}
