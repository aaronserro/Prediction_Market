package com.betting.backend.ranking.service;

import java.util.HashMap;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.betting.backend.markets.Market;
import com.betting.backend.markets.MarketRepository;
import com.betting.backend.markets.MarketStatus;
import com.betting.backend.positions.Position;
import com.betting.backend.positions.PositionRepository;
import com.betting.backend.positions.PositionStatus;
import com.betting.backend.ranking.Repo.RankMarketAwardRepository;
import com.betting.backend.ranking.Repo.UserRankRepository;
import com.betting.backend.ranking.dto.LeaderboardEntryResponse;
import com.betting.backend.ranking.dto.MarketAwardResponse;
import com.betting.backend.ranking.dto.RankResponse;
import com.betting.backend.ranking.model.RankMarketAward;
import com.betting.backend.ranking.model.UserRank;
import com.betting.backend.user.User;
import com.betting.backend.user.UserRepository;

@Service
public class RankServiceImpl implements RankService {

	private final MarketRepository marketRepository;
	private final PositionRepository positionRepository;
	private final UserRepository userRepository;
	private final UserRankRepository userRankRepository;
	private final RankMarketAwardRepository awardRepository;

	public RankServiceImpl(
			MarketRepository marketRepository,
			PositionRepository positionRepository,
			UserRepository userRepository,
			UserRankRepository userRankRepository,
			RankMarketAwardRepository awardRepository) {
		this.marketRepository = marketRepository;
		this.positionRepository = positionRepository;
		this.userRepository = userRepository;
		this.userRankRepository = userRankRepository;
		this.awardRepository = awardRepository;
	}

	@Override
	@Transactional(propagation = Propagation.MANDATORY)
	public void allocatePoints(UUID marketId, UUID winningOutcomeId) {
		Objects.requireNonNull(marketId, "marketId cannot be null");
		Objects.requireNonNull(winningOutcomeId, "winningOutcomeId cannot be null");

		Market market = marketRepository.findById(marketId)
				.orElseThrow(() -> new IllegalArgumentException(
						"Market not found: " + marketId));

		if (!winningOutcomeId.equals(market.getWinningOutcomeId())) {
			throw new IllegalStateException(
					"Winning outcome does not match the market's recorded winner");
		}
		if (market.getStatus() != MarketStatus.CLOSED) {
			throw new IllegalStateException(
					"Market must be CLOSED while rank points are allocated");
		}
		if (awardRepository.existsByMarketId(marketId)) {
			return;
		}

		List<Position> positions =
				positionRepository.findAllForRankAllocation(marketId);
		Map<Long, Long> pnlByUser = aggregateSettledPnl(positions);

		for (Long userId : pnlByUser.keySet().stream().sorted().toList()) {
			userRepository.findByIdForUpdate(userId)
					.orElseThrow(() -> new IllegalStateException(
							"User not found: " + userId));

			UserRank userRank = userRankRepository
					.findByUserIdForUpdate(userId)
					.orElseGet(() -> new UserRank(userId));

			LogScoreCalculator.Score score = LogScoreCalculator.calculate(
					pnlByUser.get(userId),
					market.getLiquidityB());

			userRank.applyMarketScore(score.calculatedPoints());
			userRankRepository.save(userRank);

			RankMarketAward award = new RankMarketAward(
					marketId,
					userId,
					score.calculatedPoints(),
					score.rawLogScore(),
					score.formulaVersion());
			awardRepository.save(award);
		}
	}

	    @Override
	    @Transactional(readOnly = true)
	    public RankResponse getRank(long userId) {
		User user = userRepository.findById(userId)
			.orElseThrow(() -> new IllegalArgumentException(
				"User not found: " + userId));

		return userRankRepository.findById(userId)
			.map(rank -> new RankResponse(
				userId,
				user.getUsername(),
				rank.getOverallPoints(),
				rank.getResolvedMarketsCount(),
				rank.getUpdatedAt()))
			.orElseGet(() -> new RankResponse(
				userId,
				user.getUsername(),
				0L,
				0L,
				null));
	    }

	    @Override
	    @Transactional(readOnly = true)
	    public Page<LeaderboardEntryResponse> getLeaderboard(Pageable pageable) {
		Page<UserRank> rankPage = userRankRepository.findLeaderboard(pageable);
		Map<Long, String> usernames = usernamesFor(
			rankPage.getContent().stream()
				.map(UserRank::getUserId)
				.collect(Collectors.toSet()));

		List<LeaderboardEntryResponse> entries = new ArrayList<>();
		for (int index = 0; index < rankPage.getContent().size(); index++) {
		    UserRank rank = rankPage.getContent().get(index);
		    entries.add(new LeaderboardEntryResponse(
			    Math.addExact(pageable.getOffset(), index + 1L),
			    rank.getUserId(),
			    usernames.getOrDefault(rank.getUserId(), "Unknown user"),
			    rank.getOverallPoints(),
			    rank.getResolvedMarketsCount()));
		}

		return new PageImpl<>(entries, pageable, rankPage.getTotalElements());
	    }

	    @Override
	    @Transactional(readOnly = true)
	    public Page<MarketAwardResponse> getUserAwards(
		    long userId,
		    Pageable pageable) {
		User user = userRepository.findById(userId)
			.orElseThrow(() -> new IllegalArgumentException(
				"User not found: " + userId));
		Page<RankMarketAward> awardPage =
			awardRepository.findByUserIdOrderByCreatedAtDesc(userId, pageable);
		Map<UUID, String> marketTitles = marketTitlesFor(
			awardPage.getContent().stream()
				.map(RankMarketAward::getMarketId)
				.collect(Collectors.toSet()));

		return awardPage.map(award -> toAwardResponse(
			award,
			user.getUsername(),
			marketTitles.getOrDefault(award.getMarketId(), "Unknown market")));
	    }

	    @Override
	    @Transactional(readOnly = true)
	    public Page<MarketAwardResponse> getMarketAwards(
		    UUID marketId,
		    Pageable pageable) {
		Objects.requireNonNull(marketId, "marketId cannot be null");
		Market market = marketRepository.findById(marketId)
			.orElseThrow(() -> new IllegalArgumentException(
				"Market not found: " + marketId));
		Page<RankMarketAward> awardPage =
			awardRepository.findByMarketIdOrderByUserIdAsc(marketId, pageable);
		Map<Long, String> usernames = usernamesFor(
			awardPage.getContent().stream()
				.map(RankMarketAward::getUserId)
				.collect(Collectors.toSet()));

		return awardPage.map(award -> toAwardResponse(
			award,
			usernames.getOrDefault(award.getUserId(), "Unknown user"),
			market.getTitle()));
	    }

	private static Map<Long, Long> aggregateSettledPnl(List<Position> positions) {
		Map<Long, Long> pnlByUser = new HashMap<>();
		for (Position position : positions) {
			if (position.getStatus() == PositionStatus.OPEN) {
				throw new IllegalStateException(
						"Cannot allocate rank points while positions remain OPEN");
			}

			Long realizedPnl = position.getRealizedPnl();
			long pnl = realizedPnl == null ? 0L : realizedPnl;
			Long userId = position.getUser().getId();
			pnlByUser.merge(userId, pnl, Math::addExact);
		}
		return pnlByUser;
	}

	private Map<Long, String> usernamesFor(Collection<Long> userIds) {
		Map<Long, String> usernames = new HashMap<>();
		userRepository.findAllById(userIds)
				.forEach(user -> usernames.put(user.getId(), user.getUsername()));
		return usernames;
	}

	private Map<UUID, String> marketTitlesFor(Set<UUID> marketIds) {
		Map<UUID, String> titles = new HashMap<>();
		marketRepository.findAllById(marketIds)
				.forEach(market -> titles.put(market.getId(), market.getTitle()));
		return titles;
	}

	private static MarketAwardResponse toAwardResponse(
			RankMarketAward award,
			String username,
			String marketTitle) {
		return new MarketAwardResponse(
				award.getMarketId(),
				marketTitle,
				award.getUserId(),
				username,
				award.getPoints(),
				award.getRawLogScore(),
				award.getFormulaVersion(),
				award.getCreatedAt());
	}
}
