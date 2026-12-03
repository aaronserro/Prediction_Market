-- Store one signed point value per market award. V5's calculated/applied split
-- was redundant because ranking has no account or tier floor.

ALTER TABLE rank_market_awards
    DROP CONSTRAINT rank_market_awards_applied_points_ck;

ALTER TABLE rank_market_awards
    RENAME COLUMN calculated_points TO points;

ALTER TABLE rank_market_awards
    DROP COLUMN applied_points,
    DROP COLUMN balance_after;
