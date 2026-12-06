--
-- PostgreSQL database dump
--

-- Complete clean-install schema equivalent to V1 through V7.
-- Existing databases with V1-V7 history ignore this baseline migration.
-- Empty databases execute this migration and then V8 and later migrations.

-- Dumped from database version 16.10 (Debian 16.10-1.pgdg13+1)
-- Dumped by pg_dump version 16.10 (Debian 16.10-1.pgdg13+1)

DO $$
DECLARE
    runtime_role_text text := '${runtimeRole}';
    runtime_role_record record;
BEGIN
    IF runtime_role_text IS NULL
            OR btrim(runtime_role_text) = ''
            OR runtime_role_text !~ '^[A-Za-z_][A-Za-z0-9_$-]{0,62}$' THEN
        RAISE EXCEPTION 'A valid runtimeRole Flyway placeholder is required';
    END IF;

    SELECT rolname, rolsuper, rolcreaterole, rolcreatedb, rolbypassrls
    INTO runtime_role_record
    FROM pg_roles
    WHERE rolname = runtime_role_text;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Runtime database role % does not exist', runtime_role_text;
    END IF;
    IF runtime_role_text = session_user THEN
        RAISE EXCEPTION 'Runtime and migration database roles must be distinct';
    END IF;
    IF runtime_role_record.rolsuper
            OR runtime_role_record.rolcreaterole
            OR runtime_role_record.rolcreatedb
            OR runtime_role_record.rolbypassrls THEN
        RAISE EXCEPTION 'Runtime database role % has prohibited elevated attributes',
            runtime_role_text;
    END IF;
    IF NOT has_schema_privilege(session_user, 'public', 'USAGE')
            OR NOT has_schema_privilege(session_user, 'public', 'CREATE') THEN
        RAISE EXCEPTION 'Migration role % requires USAGE and CREATE on schema public',
            session_user;
    END IF;
END
$$;


--
-- Name: prevent_audit_event_mutation(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.prevent_audit_event_mutation() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    RAISE EXCEPTION 'audit_events is append-only';
END;
$$;


--
-- Name: prevent_financial_row_deletion(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.prevent_financial_row_deletion() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    RAISE EXCEPTION 'Physical deletion from % is prohibited; financial history is retained',
        TG_TABLE_NAME;
END;
$$;


--
-- Name: prevent_immutable_financial_row_update(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.prevent_immutable_financial_row_update() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    RAISE EXCEPTION 'Updates to immutable financial table % are prohibited', TG_TABLE_NAME;
END;
$$;


--
-- Name: prevent_rank_market_award_mutation(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.prevent_rank_market_award_mutation() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    RAISE EXCEPTION
        'Rank market awards are immutable; operation % is prohibited',
        TG_OP;
END;
$$;


--
-- Name: prevent_retained_history_truncate(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.prevent_retained_history_truncate() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    RAISE EXCEPTION 'TRUNCATE of retained history table % is prohibited', TG_TABLE_NAME;
END;
$$;


--
-- Name: prevent_user_deletion(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.prevent_user_deletion() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    RAISE EXCEPTION 'Physical user deletion is prohibited; deactivate the account instead';
END;
$$;


--
-- Name: admin_mfa_credentials; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.admin_mfa_credentials (
    user_id bigint NOT NULL,
    enabled boolean DEFAULT false NOT NULL,
    encrypted_secret character varying(1024) NOT NULL,
    verified_at timestamp(6) with time zone
);


--
-- Name: audit_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.audit_events (
    id uuid NOT NULL,
    action character varying(64) NOT NULL,
    actor_user_id bigint,
    correlation_id character varying(64) NOT NULL,
    occurred_at timestamp(6) with time zone NOT NULL,
    outcome character varying(16) NOT NULL,
    target_id character varying(128),
    target_type character varying(64) NOT NULL
);


--
-- Name: fund_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.fund_requests (
    id bigint NOT NULL,
    amount_cents bigint NOT NULL,
    created_at timestamp(6) with time zone NOT NULL,
    processed_at timestamp(6) with time zone,
    reason character varying(1000),
    status character varying(255) NOT NULL,
    version integer,
    wallet_id bigint NOT NULL,
    idempotency_key character varying(128),
    CONSTRAINT fund_requests_status_check CHECK (((status)::text = ANY ((ARRAY['PENDING'::character varying, 'APPROVED'::character varying, 'REJECTED'::character varying])::text[])))
);


--
-- Name: fund_requests_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.fund_requests ALTER COLUMN id ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.fund_requests_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: markets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.markets (
    id uuid NOT NULL,
    category character varying(255) NOT NULL,
    creator_id bigint NOT NULL,
    description text,
    end_date timestamp(6) without time zone NOT NULL,
    liquidity_b integer NOT NULL,
    resolution_source character varying(255) NOT NULL,
    start_date timestamp(6) without time zone NOT NULL,
    status character varying(255) NOT NULL,
    title character varying(255) NOT NULL,
    winning_outcome_id uuid,
    CONSTRAINT markets_category_check CHECK (((category)::text = ANY ((ARRAY['SPORTS'::character varying, 'POLITICS'::character varying, 'FINANCE'::character varying, 'ENTERTAINMENT'::character varying, 'TECHNOLOGY'::character varying])::text[]))),
    CONSTRAINT markets_liquidity_b_check CHECK ((liquidity_b >= 1)),
    CONSTRAINT markets_status_check CHECK (((status)::text = ANY ((ARRAY['UPCOMING'::character varying, 'ACTIVE'::character varying, 'CLOSED'::character varying, 'RESOLVED'::character varying])::text[])))
);


--
-- Name: outcomes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.outcomes (
    id uuid NOT NULL,
    label character varying(255) NOT NULL,
    total_outstanding integer NOT NULL,
    market_id uuid NOT NULL,
    CONSTRAINT outcomes_outstanding_ck CHECK ((total_outstanding >= 0))
);


--
-- Name: positions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.positions (
    id bigint NOT NULL,
    cost_basis_cents bigint NOT NULL,
    created_at timestamp(6) without time zone NOT NULL,
    quantity integer NOT NULL,
    realized_pnl bigint,
    updated_at timestamp(6) without time zone,
    outcome_id uuid NOT NULL,
    user_id bigint NOT NULL,
    status character varying(255) DEFAULT 'OPEN'::character varying NOT NULL,
    market_id uuid NOT NULL,
    market_name character varying(255) NOT NULL,
    settled_cost_basis_cents bigint,
    CONSTRAINT positions_cost_basis_ck CHECK ((cost_basis_cents >= 0)),
    CONSTRAINT positions_quantity_ck CHECK ((quantity >= 0)),
    CONSTRAINT positions_status_check CHECK (((status)::text = ANY ((ARRAY['OPEN'::character varying, 'SETTLED'::character varying])::text[])))
);


--
-- Name: positions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.positions ALTER COLUMN id ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.positions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: rank_market_awards; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.rank_market_awards (
    id uuid NOT NULL,
    market_id uuid NOT NULL,
    user_id bigint NOT NULL,
    points bigint NOT NULL,
    raw_log_score double precision NOT NULL,
    formula_version character varying(32) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT rank_market_awards_formula_version_ck CHECK ((btrim((formula_version)::text) <> ''::text)),
    CONSTRAINT rank_market_awards_raw_log_score_finite_ck CHECK ((raw_log_score <> ALL (ARRAY['NaN'::double precision, 'Infinity'::double precision, '-Infinity'::double precision])))
);


--
-- Name: trades; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.trades (
    id bigint NOT NULL,
    created_at timestamp(6) without time zone NOT NULL,
    price_per_share integer NOT NULL,
    quantity integer NOT NULL,
    side character varying(255) NOT NULL,
    amount bigint NOT NULL,
    market_id uuid NOT NULL,
    outcome_id uuid NOT NULL,
    user_id bigint NOT NULL,
    idempotency_key character varying(128),
    CONSTRAINT trades_quantity_ck CHECK (((quantity >= 1) AND (quantity <= 10000))),
    CONSTRAINT trades_side_check CHECK (((side)::text = ANY ((ARRAY['BUY'::character varying, 'SELL'::character varying])::text[])))
);


--
-- Name: trades_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.trades ALTER COLUMN id ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.trades_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: user_ranks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_ranks (
    user_id bigint NOT NULL,
    overall_points bigint DEFAULT 0 NOT NULL,
    resolved_markets_count bigint DEFAULT 0 NOT NULL,
    version bigint DEFAULT 0 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT user_ranks_resolved_markets_count_ck CHECK ((resolved_markets_count >= 0))
);


--
-- Name: user_roles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_roles (
    user_id bigint NOT NULL,
    role character varying(255)
);


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id bigint NOT NULL,
    email character varying(255) NOT NULL,
    password_hash character varying(255) NOT NULL,
    username character varying(255) NOT NULL,
    deactivated_at timestamp(6) with time zone,
    deactivated_by_user_id bigint,
    account_enabled boolean DEFAULT true NOT NULL,
    token_version bigint DEFAULT 0 NOT NULL,
    CONSTRAINT users_deactivation_state_ck CHECK ((((account_enabled = true) AND (deactivated_at IS NULL) AND (deactivated_by_user_id IS NULL)) OR ((account_enabled = false) AND (deactivated_at IS NOT NULL))))
);


--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.users ALTER COLUMN id ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.users_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: wallet_transactions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.wallet_transactions (
    id bigint NOT NULL,
    balance_after_cents bigint NOT NULL,
    created_at timestamp(6) without time zone NOT NULL,
    delta_cents bigint NOT NULL,
    idempotency_key character varying(128) NOT NULL,
    wallet_id bigint NOT NULL,
    ref_id character varying(255)
);


--
-- Name: wallet_transactions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.wallet_transactions ALTER COLUMN id ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.wallet_transactions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: wallets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.wallets (
    id bigint NOT NULL,
    balance_cents bigint NOT NULL,
    created_at timestamp(6) without time zone NOT NULL,
    updated_at timestamp(6) without time zone,
    version integer NOT NULL,
    user_id bigint NOT NULL
);


--
-- Name: wallets_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.wallets ALTER COLUMN id ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.wallets_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: admin_mfa_credentials admin_mfa_credentials_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_mfa_credentials
    ADD CONSTRAINT admin_mfa_credentials_pkey PRIMARY KEY (user_id);


--
-- Name: audit_events audit_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_events
    ADD CONSTRAINT audit_events_pkey PRIMARY KEY (id);


--
-- Name: fund_requests fund_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fund_requests
    ADD CONSTRAINT fund_requests_pkey PRIMARY KEY (id);


--
-- Name: markets markets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.markets
    ADD CONSTRAINT markets_pkey PRIMARY KEY (id);


--
-- Name: outcomes outcomes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.outcomes
    ADD CONSTRAINT outcomes_pkey PRIMARY KEY (id);


--
-- Name: positions positions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.positions
    ADD CONSTRAINT positions_pkey PRIMARY KEY (id);


--
-- Name: rank_market_awards rank_market_awards_market_user_uq; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rank_market_awards
    ADD CONSTRAINT rank_market_awards_market_user_uq UNIQUE (market_id, user_id);


--
-- Name: rank_market_awards rank_market_awards_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rank_market_awards
    ADD CONSTRAINT rank_market_awards_pkey PRIMARY KEY (id);


--
-- Name: trades trades_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trades
    ADD CONSTRAINT trades_pkey PRIMARY KEY (id);


--
-- Name: fund_requests uk_fund_request_idempotency; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fund_requests
    ADD CONSTRAINT uk_fund_request_idempotency UNIQUE (idempotency_key);


--
-- Name: trades uk_trade_idempotency; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trades
    ADD CONSTRAINT uk_trade_idempotency UNIQUE (idempotency_key);


--
-- Name: wallet_transactions uk_wallet_tx_idempotency; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.wallet_transactions
    ADD CONSTRAINT uk_wallet_tx_idempotency UNIQUE (idempotency_key);


--
-- Name: users ukr43af9ap4edm43mmtq01oddj6; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT ukr43af9ap4edm43mmtq01oddj6 UNIQUE (username);


--
-- Name: wallets uksswfdl9fq40xlkove1y5kc7kv; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.wallets
    ADD CONSTRAINT uksswfdl9fq40xlkove1y5kc7kv UNIQUE (user_id);


--
-- Name: user_ranks user_ranks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_ranks
    ADD CONSTRAINT user_ranks_pkey PRIMARY KEY (user_id);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: wallet_transactions wallet_transactions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.wallet_transactions
    ADD CONSTRAINT wallet_transactions_pkey PRIMARY KEY (id);


--
-- Name: wallets wallets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.wallets
    ADD CONSTRAINT wallets_pkey PRIMARY KEY (id);


--
-- Name: audit_events_actor_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX audit_events_actor_idx ON public.audit_events USING btree (actor_user_id, occurred_at DESC);


--
-- Name: audit_events_occurred_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX audit_events_occurred_at_idx ON public.audit_events USING btree (occurred_at DESC);


--
-- Name: idx_wallet_tx_wallet_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_wallet_tx_wallet_created ON public.wallet_transactions USING btree (wallet_id, created_at);


--
-- Name: positions_market_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX positions_market_id_idx ON public.positions USING btree (market_id);


--
-- Name: rank_market_awards_market_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX rank_market_awards_market_idx ON public.rank_market_awards USING btree (market_id);


--
-- Name: rank_market_awards_user_created_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX rank_market_awards_user_created_idx ON public.rank_market_awards USING btree (user_id, created_at DESC);


--
-- Name: trades_idempotency_key_uq; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX trades_idempotency_key_uq ON public.trades USING btree (idempotency_key) WHERE (idempotency_key IS NOT NULL);


--
-- Name: user_ranks_leaderboard_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX user_ranks_leaderboard_idx ON public.user_ranks USING btree (overall_points DESC, user_id);


--
-- Name: users_email_normalized_uq; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX users_email_normalized_uq ON public.users USING btree (lower(btrim((email)::text)));


--
-- Name: users_username_normalized_uq; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX users_username_normalized_uq ON public.users USING btree (lower(btrim((username)::text)));


--
-- Name: audit_events audit_events_append_only; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_events_append_only BEFORE DELETE OR UPDATE ON public.audit_events FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_event_mutation();


--
-- Name: audit_events audit_events_no_truncate; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_events_no_truncate BEFORE TRUNCATE ON public.audit_events FOR EACH STATEMENT EXECUTE FUNCTION public.prevent_retained_history_truncate();


--
-- Name: fund_requests fund_requests_no_delete; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER fund_requests_no_delete BEFORE DELETE ON public.fund_requests FOR EACH ROW EXECUTE FUNCTION public.prevent_financial_row_deletion();


--
-- Name: fund_requests fund_requests_no_truncate; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER fund_requests_no_truncate BEFORE TRUNCATE ON public.fund_requests FOR EACH STATEMENT EXECUTE FUNCTION public.prevent_retained_history_truncate();


--
-- Name: positions positions_no_delete; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER positions_no_delete BEFORE DELETE ON public.positions FOR EACH ROW EXECUTE FUNCTION public.prevent_financial_row_deletion();


--
-- Name: positions positions_no_truncate; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER positions_no_truncate BEFORE TRUNCATE ON public.positions FOR EACH STATEMENT EXECUTE FUNCTION public.prevent_retained_history_truncate();


--
-- Name: rank_market_awards rank_market_awards_no_truncate; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER rank_market_awards_no_truncate BEFORE TRUNCATE ON public.rank_market_awards FOR EACH STATEMENT EXECUTE FUNCTION public.prevent_retained_history_truncate();


--
-- Name: rank_market_awards rank_market_awards_no_update_or_delete; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER rank_market_awards_no_update_or_delete BEFORE DELETE OR UPDATE ON public.rank_market_awards FOR EACH ROW EXECUTE FUNCTION public.prevent_rank_market_award_mutation();


--
-- Name: trades trades_no_delete; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trades_no_delete BEFORE DELETE ON public.trades FOR EACH ROW EXECUTE FUNCTION public.prevent_financial_row_deletion();


--
-- Name: trades trades_no_truncate; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trades_no_truncate BEFORE TRUNCATE ON public.trades FOR EACH STATEMENT EXECUTE FUNCTION public.prevent_retained_history_truncate();


--
-- Name: trades trades_no_update; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trades_no_update BEFORE UPDATE ON public.trades FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_financial_row_update();


--
-- Name: users users_no_delete; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER users_no_delete BEFORE DELETE ON public.users FOR EACH ROW EXECUTE FUNCTION public.prevent_user_deletion();


--
-- Name: users users_no_truncate; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER users_no_truncate BEFORE TRUNCATE ON public.users FOR EACH STATEMENT EXECUTE FUNCTION public.prevent_retained_history_truncate();


--
-- Name: wallet_transactions wallet_transactions_no_delete; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER wallet_transactions_no_delete BEFORE DELETE ON public.wallet_transactions FOR EACH ROW EXECUTE FUNCTION public.prevent_financial_row_deletion();


--
-- Name: wallet_transactions wallet_transactions_no_truncate; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER wallet_transactions_no_truncate BEFORE TRUNCATE ON public.wallet_transactions FOR EACH STATEMENT EXECUTE FUNCTION public.prevent_retained_history_truncate();


--
-- Name: wallet_transactions wallet_transactions_no_update; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER wallet_transactions_no_update BEFORE UPDATE ON public.wallet_transactions FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_financial_row_update();


--
-- Name: wallets wallets_no_delete; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER wallets_no_delete BEFORE DELETE ON public.wallets FOR EACH ROW EXECUTE FUNCTION public.prevent_financial_row_deletion();


--
-- Name: wallets wallets_no_truncate; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER wallets_no_truncate BEFORE TRUNCATE ON public.wallets FOR EACH STATEMENT EXECUTE FUNCTION public.prevent_retained_history_truncate();


--
-- Name: trades fk31t99kxar2qfjlwhax74yjrvv; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trades
    ADD CONSTRAINT fk31t99kxar2qfjlwhax74yjrvv FOREIGN KEY (market_id) REFERENCES public.markets(id);


--
-- Name: positions fk6330vxpwpi2c9ow76w5yarx9x; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.positions
    ADD CONSTRAINT fk6330vxpwpi2c9ow76w5yarx9x FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: wallet_transactions fk8seu7b87ifqi09ghhssusmb0x; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.wallet_transactions
    ADD CONSTRAINT fk8seu7b87ifqi09ghhssusmb0x FOREIGN KEY (wallet_id) REFERENCES public.wallets(id);


--
-- Name: trades fk95m3g898buei9qdskvttawq1b; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trades
    ADD CONSTRAINT fk95m3g898buei9qdskvttawq1b FOREIGN KEY (outcome_id) REFERENCES public.outcomes(id);


--
-- Name: wallets fkc1foyisidw7wqqrkamafuwn4e; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.wallets
    ADD CONSTRAINT fkc1foyisidw7wqqrkamafuwn4e FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: user_roles fkhfh9dx7w3ubf1co1vdev94g3f; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT fkhfh9dx7w3ubf1co1vdev94g3f FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: fund_requests fkl20wpcjjsumay501ifexms3f2; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fund_requests
    ADD CONSTRAINT fkl20wpcjjsumay501ifexms3f2 FOREIGN KEY (wallet_id) REFERENCES public.wallets(id);


--
-- Name: outcomes fkmkmtgsmw8xebfdishn7l0mb2b; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.outcomes
    ADD CONSTRAINT fkmkmtgsmw8xebfdishn7l0mb2b FOREIGN KEY (market_id) REFERENCES public.markets(id);


--
-- Name: trades fkof2p7ht9xpwtu4myqv787bbr8; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trades
    ADD CONSTRAINT fkof2p7ht9xpwtu4myqv787bbr8 FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: positions fkwbejg3kl6svcobb63md6w1pl; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.positions
    ADD CONSTRAINT fkwbejg3kl6svcobb63md6w1pl FOREIGN KEY (outcome_id) REFERENCES public.outcomes(id);


--
-- Name: rank_market_awards rank_market_awards_market_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rank_market_awards
    ADD CONSTRAINT rank_market_awards_market_fk FOREIGN KEY (market_id) REFERENCES public.markets(id) ON DELETE RESTRICT;


--
-- Name: rank_market_awards rank_market_awards_user_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rank_market_awards
    ADD CONSTRAINT rank_market_awards_user_fk FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: user_ranks user_ranks_user_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_ranks
    ADD CONSTRAINT user_ranks_user_fk FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


ALTER TABLE ONLY public.admin_mfa_credentials
    ADD CONSTRAINT admin_mfa_credentials_user_fk
    FOREIGN KEY (user_id)
    REFERENCES public.users(id)
    ON DELETE CASCADE;

DO $$
DECLARE
    runtime_role_text text := '${runtimeRole}';
BEGIN
    EXECUTE 'REVOKE CREATE ON SCHEMA public FROM PUBLIC';
    EXECUTE format('REVOKE CREATE ON SCHEMA public FROM %I', runtime_role_text);
    EXECUTE format(
        'REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM %I',
        runtime_role_text
    );
    EXECUTE format(
        'REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM %I',
        runtime_role_text
    );

    EXECUTE format('GRANT USAGE ON SCHEMA public TO %I', runtime_role_text);
    EXECUTE format(
        'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE '
        || 'public.users, public.user_roles, public.markets, public.outcomes, '
        || 'public.trades, public.positions, public.wallets, '
        || 'public.wallet_transactions, public.fund_requests, '
        || 'public.admin_mfa_credentials, public.audit_events, '
        || 'public.user_ranks TO %I',
        runtime_role_text
    );
    EXECUTE format(
        'GRANT SELECT, INSERT ON TABLE public.rank_market_awards TO %I',
        runtime_role_text
    );
    EXECUTE format(
        'GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO %I',
        runtime_role_text
    );

    EXECUTE format(
        'ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public '
        || 'REVOKE ALL PRIVILEGES ON TABLES FROM %I',
        session_user,
        runtime_role_text
    );
    EXECUTE format(
        'ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public '
        || 'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO %I',
        session_user,
        runtime_role_text
    );
    EXECUTE format(
        'ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public '
        || 'REVOKE ALL PRIVILEGES ON SEQUENCES FROM %I',
        session_user,
        runtime_role_text
    );
    EXECUTE format(
        'ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public '
        || 'GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO %I',
        session_user,
        runtime_role_text
    );
END
$$;
--
-- PostgreSQL database dump complete
--

