package com.betting.backend.ranking.service;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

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
import com.betting.backend.ranking.model.RankMarketAward;
import com.betting.backend.ranking.model.UserRank;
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
}
