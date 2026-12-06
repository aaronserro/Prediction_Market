-- Enforce database invariants relied upon by financial, market, and position logic.
-- Deterministic remediation is limited to legacy rows whose intended repair is
-- unambiguous. All other invalid states fail the migration for manual review.

-- Legacy fund requests predate mandatory API idempotency keys. Assign a stable,
-- non-secret key based on the durable request ID before making the column required.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM fund_requests legacy_request
        JOIN fund_requests existing_request
          ON existing_request.idempotency_key =
             'legacy-fund-request-' || legacy_request.id
        WHERE legacy_request.idempotency_key IS NULL
           OR btrim(legacy_request.idempotency_key) = ''
    ) THEN
        RAISE EXCEPTION
            'A generated legacy fund-request idempotency key already exists';
    END IF;
END
$$;

UPDATE fund_requests
SET idempotency_key = 'legacy-fund-request-' || id
WHERE idempotency_key IS NULL
   OR btrim(idempotency_key) = '';

-- Historical Hibernate schemas permitted equal market timestamps. Preserve the
-- recorded start and establish the smallest representable valid ordering.
UPDATE markets
SET end_date = start_date + interval '1 second'
WHERE start_date = end_date;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM positions
        GROUP BY user_id, outcome_id
        HAVING count(*) > 1
    ) THEN
        RAISE EXCEPTION
            'Duplicate positions exist for the same user and outcome';
    END IF;

    IF EXISTS (SELECT 1 FROM wallet_transactions WHERE delta_cents = 0) THEN
        RAISE EXCEPTION 'Wallet transactions contain zero-value deltas';
    END IF;

    IF EXISTS (
        SELECT 1 FROM wallet_transactions WHERE balance_after_cents < 0
    ) THEN
        RAISE EXCEPTION 'Wallet transactions contain negative resulting balances';
    END IF;

    IF EXISTS (SELECT 1 FROM fund_requests WHERE amount_cents <= 0) THEN
        RAISE EXCEPTION 'Fund requests contain non-positive amounts';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM fund_requests
        WHERE (status = 'PENDING' AND processed_at IS NOT NULL)
           OR (status IN ('APPROVED', 'REJECTED') AND processed_at IS NULL)
           OR status NOT IN ('PENDING', 'APPROVED', 'REJECTED')
    ) THEN
        RAISE EXCEPTION 'Fund requests contain inconsistent processing state';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM fund_requests
        WHERE idempotency_key IS NULL OR btrim(idempotency_key) = ''
    ) THEN
        RAISE EXCEPTION 'Fund requests contain missing idempotency keys';
    END IF;

    IF EXISTS (SELECT 1 FROM markets WHERE start_date >= end_date) THEN
        RAISE EXCEPTION 'Markets contain invalid date ordering';
    END IF;

    IF EXISTS (SELECT 1 FROM markets WHERE liquidity_b < 1) THEN
        RAISE EXCEPTION 'Markets contain invalid liquidity values';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM outcomes
        GROUP BY market_id, lower(btrim(label))
        HAVING count(*) > 1
    ) THEN
        RAISE EXCEPTION 'Markets contain duplicate normalized outcome labels';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM markets market
        LEFT JOIN outcomes winning_outcome
          ON winning_outcome.id = market.winning_outcome_id
        WHERE market.winning_outcome_id IS NOT NULL
          AND (
              winning_outcome.id IS NULL
              OR winning_outcome.market_id <> market.id
          )
    ) THEN
        RAISE EXCEPTION 'Markets reference an invalid winning outcome';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM positions
        WHERE status = 'SETTLED' AND quantity <> 0
    ) THEN
        RAISE EXCEPTION 'Settled positions contain non-zero quantities';
    END IF;
END
$$;

ALTER TABLE positions
    ADD CONSTRAINT positions_user_outcome_uq UNIQUE (user_id, outcome_id),
    ADD CONSTRAINT positions_status_quantity_ck CHECK (
        status <> 'SETTLED' OR quantity = 0
    );

ALTER TABLE wallet_transactions
    ADD CONSTRAINT wallet_transactions_delta_nonzero_ck CHECK (delta_cents <> 0),
    ADD CONSTRAINT wallet_transactions_balance_nonnegative_ck CHECK (
        balance_after_cents >= 0
    );

ALTER TABLE fund_requests
    ALTER COLUMN idempotency_key SET NOT NULL,
    ADD CONSTRAINT fund_requests_amount_positive_ck CHECK (amount_cents > 0),
    ADD CONSTRAINT fund_requests_idempotency_key_nonblank_ck CHECK (
        btrim(idempotency_key) <> ''
    ),
    ADD CONSTRAINT fund_requests_processing_state_ck CHECK (
        (status = 'PENDING' AND processed_at IS NULL)
        OR
        (status IN ('APPROVED', 'REJECTED') AND processed_at IS NOT NULL)
    );

ALTER TABLE markets
    ADD CONSTRAINT markets_date_order_ck CHECK (start_date < end_date);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'public.markets'::regclass
          AND conname = 'markets_liquidity_b_check'
    ) THEN
        ALTER TABLE markets
            ADD CONSTRAINT markets_liquidity_b_check CHECK (liquidity_b >= 1);
    END IF;
END
$$;

CREATE UNIQUE INDEX outcomes_market_normalized_label_uq
    ON outcomes (market_id, lower(btrim(label)));

ALTER TABLE outcomes
    ADD CONSTRAINT outcomes_market_id_id_uq UNIQUE (market_id, id);

ALTER TABLE markets
    ADD CONSTRAINT markets_winning_outcome_fk
    FOREIGN KEY (id, winning_outcome_id)
    REFERENCES outcomes (market_id, id)
    DEFERRABLE INITIALLY IMMEDIATE;
