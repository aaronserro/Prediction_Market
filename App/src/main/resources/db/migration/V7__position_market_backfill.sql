-- Ensure legacy schemas have the columns represented by Position.
ALTER TABLE positions
    ADD COLUMN IF NOT EXISTS market_id uuid,
    ADD COLUMN IF NOT EXISTS market_name varchar(255);

-- Populate missing denormalized market information using the authoritative
-- position -> outcome -> market relationship.
UPDATE positions position
SET market_id = COALESCE(position.market_id, market.id),
    market_name = COALESCE(position.market_name, market.title)
FROM outcomes outcome
JOIN markets market
  ON market.id = outcome.market_id
WHERE position.outcome_id = outcome.id
  AND (
      position.market_id IS NULL
      OR position.market_name IS NULL
  );

-- Fail the deployment rather than starting with partially migrated data.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM positions
        WHERE market_id IS NULL
           OR market_name IS NULL
    ) THEN
        RAISE EXCEPTION
            'Position market metadata backfill failed: incomplete positions remain';
    END IF;
END
$$;

-- New application writes must always provide this information.
ALTER TABLE positions
    ALTER COLUMN market_id SET NOT NULL,
    ALTER COLUMN market_name SET NOT NULL;

CREATE INDEX IF NOT EXISTS positions_market_id_idx
    ON positions (market_id);