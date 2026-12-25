package com.betting.backend.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.Set;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.autoconfigure.domain.EntityScan;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@Testcontainers
class CleanBootstrapMigrationIT {

    private static final String MIGRATION_ROLE = "bootstrap_migration_owner";
    private static final String MIGRATION_PASSWORD = "bootstrap-migration-password";
    private static final String RUNTIME_ROLE = "bootstrap_runtime";
    private static final String RUNTIME_PASSWORD = "bootstrap-runtime-password";
    private static final Set<String> EXPECTED_TABLES = Set.of(
            "account_tokens",
            "admin_mfa_credentials",
            "auth_sessions",
            "audit_events",
            "fund_requests",
            "markets",
            "outcomes",
            "positions",
            "rank_market_awards",
            "trades",
            "user_ranks",
            "user_roles",
            "users",
            "wallet_transactions",
            "wallets");

    @Container
    private static final PostgreSQLContainer<?> POSTGRES =
            new PostgreSQLContainer<>("postgres:16-alpine");

    private static ConfigurableApplicationContext applicationContext;

    @BeforeAll
    static void bootstrapEmptyDatabase() throws SQLException {
        try (Connection connection = adminConnection(); Statement statement = connection.createStatement()) {
            statement.execute("CREATE ROLE " + MIGRATION_ROLE
                    + " LOGIN PASSWORD '" + MIGRATION_PASSWORD
                    + "' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS");
            statement.execute("CREATE ROLE " + RUNTIME_ROLE
                    + " LOGIN PASSWORD '" + RUNTIME_PASSWORD
                    + "' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS");
            statement.execute("GRANT CONNECT ON DATABASE " + POSTGRES.getDatabaseName()
                    + " TO " + MIGRATION_ROLE + ", " + RUNTIME_ROLE);
            statement.execute("ALTER SCHEMA public OWNER TO " + MIGRATION_ROLE);
        }

        Flyway.configure()
                .dataSource(POSTGRES.getJdbcUrl(), MIGRATION_ROLE, MIGRATION_PASSWORD)
                .placeholders(java.util.Map.of("runtimeRole", RUNTIME_ROLE))
                .load()
                .migrate();

        applicationContext = new SpringApplicationBuilder(JpaValidationApplication.class)
                .run(
                "--spring.main.web-application-type=none",
                        "--spring.datasource.url=" + POSTGRES.getJdbcUrl(),
                        "--spring.datasource.username=" + RUNTIME_ROLE,
                        "--spring.datasource.password=" + RUNTIME_PASSWORD,
                        "--spring.flyway.url=" + POSTGRES.getJdbcUrl(),
                        "--spring.flyway.user=" + MIGRATION_ROLE,
                        "--spring.flyway.password=" + MIGRATION_PASSWORD,
                        "--spring.flyway.placeholders.runtimeRole=" + RUNTIME_ROLE,
                        "--spring.flyway.baseline-on-migrate=false",
                        "--spring.data.redis.url=redis://localhost:6379",
                        "--spring.jpa.hibernate.ddl-auto=validate",
                        "--spring.jpa.open-in-view=false");
    }

    @AfterAll
    static void closeApplicationContext() {
        if (applicationContext != null) {
            applicationContext.close();
        }
    }

    @Test
    void emptyDatabaseUsesVersionSevenBaselineAndPassesHibernateValidation() throws SQLException {
        assertThat(applicationContext.isActive()).isTrue();

        try (Connection connection = migrationConnection(); Statement statement = connection.createStatement();
                ResultSet result = statement.executeQuery("""
                        SELECT version, type, script, success
                        FROM flyway_schema_history
                WHERE script = 'B7__complete_schema.sql'
                        """)) {
            assertThat(result.next()).isTrue();
            assertThat(result.getString("version")).isEqualTo("7");
            assertThat(result.getString("type")).isEqualTo("SQL_BASELINE");
            assertThat(result.getString("script")).isEqualTo("B7__complete_schema.sql");
            assertThat(result.getBoolean("success")).isTrue();
        }

                try (Connection connection = migrationConnection(); Statement statement = connection.createStatement()) {
                        assertThat(count(statement, """
                                        SELECT count(*)
                                        FROM flyway_schema_history
                                        WHERE version = '8'
                                            AND script = 'V8__database_invariants.sql'
                                            AND success = true
                                        """)).isOne();
                }
    }

    @Test
    void baselineCreatesCompleteManagedSchema() throws SQLException {
        try (Connection connection = migrationConnection(); Statement statement = connection.createStatement()) {
            assertThat(strings(statement, """
                    SELECT table_name
                    FROM information_schema.tables
                    WHERE table_schema = 'public'
                      AND table_type = 'BASE TABLE'
                      AND table_name <> 'flyway_schema_history'
                    """)).containsExactlyInAnyOrderElementsOf(EXPECTED_TABLES);
            assertThat(count(statement, """
                    SELECT count(*)
                    FROM pg_trigger
                    WHERE NOT tgisinternal
                    """)).isEqualTo(18);
            assertThat(singleString(statement, """
                    SELECT column_default
                    FROM information_schema.columns
                    WHERE table_schema = 'public'
                      AND table_name = 'admin_mfa_credentials'
                      AND column_name = 'enabled'
                    """)).contains("false");
            assertThat(count(statement, """
                    SELECT count(*)
                    FROM pg_constraint
                    WHERE conname = 'admin_mfa_credentials_user_fk'
                      AND conrelid = 'public.admin_mfa_credentials'::regclass
                    """)).isOne();
                        assertThat(strings(statement, """
                                        SELECT conname
                                        FROM pg_constraint
                                        WHERE connamespace = 'public'::regnamespace
                                            AND conname IN (
                                                    'positions_user_outcome_uq',
                                                    'positions_status_quantity_ck',
                                                    'wallet_transactions_delta_nonzero_ck',
                                                    'wallet_transactions_balance_nonnegative_ck',
                                                    'fund_requests_amount_positive_ck',
                                                    'fund_requests_idempotency_key_nonblank_ck',
                                                    'fund_requests_processing_state_ck',
                                                    'markets_date_order_ck',
                                                    'markets_winning_outcome_fk'
                                            )
                                        """)).containsExactlyInAnyOrder(
                                                        "positions_user_outcome_uq",
                                                        "positions_status_quantity_ck",
                                                        "wallet_transactions_delta_nonzero_ck",
                                                        "wallet_transactions_balance_nonnegative_ck",
                                                        "fund_requests_amount_positive_ck",
                                                        "fund_requests_idempotency_key_nonblank_ck",
                                                        "fund_requests_processing_state_ck",
                                                        "markets_date_order_ck",
                                                        "markets_winning_outcome_fk");
                        assertThat(count(statement, """
                                        SELECT count(*)
                                        FROM pg_indexes
                                        WHERE schemaname = 'public'
                                            AND indexname = 'outcomes_market_normalized_label_uq'
                                        """)).isOne();
                        assertThat(singleString(statement, """
                                        SELECT is_nullable
                                        FROM information_schema.columns
                                        WHERE table_schema = 'public'
                                            AND table_name = 'fund_requests'
                                            AND column_name = 'idempotency_key'
                                        """)).isEqualTo("NO");
        }
    }

    @Test
    void runtimeRoleHasRequiredDmlAndSequenceAccess() throws SQLException {
        try (Connection connection = runtimeConnection(); Statement statement = connection.createStatement()) {
            long id;
            try (ResultSet result = statement.executeQuery("""
                    INSERT INTO users
                        (username, email, password_hash, account_enabled, token_version)
                    VALUES
                        ('clean-bootstrap-user', 'clean-bootstrap@example.com', 'hash', true, 0)
                    RETURNING id
                    """)) {
                assertThat(result.next()).isTrue();
                id = result.getLong(1);
            }

            assertThat(statement.executeUpdate(
                    "UPDATE users SET token_version = 1 WHERE id = " + id)).isOne();
            assertThat(count(statement, "SELECT count(*) FROM users WHERE id = " + id)).isOne();
        }
    }

    @Test
    void runtimeRoleCannotCreateAlterDropOrTruncate() throws SQLException {
        assertRuntimeDenied("CREATE TABLE public.runtime_escape (id bigint)");
        assertRuntimeDenied("ALTER TABLE users ADD COLUMN runtime_escape text");
        assertRuntimeDenied("DROP TABLE users");
        assertRuntimeDenied("TRUNCATE TABLE users");
    }

    @Test
    void runtimeRoleIsLeastPrivilegedAndOwnsNoObjects() throws SQLException {
        try (Connection connection = adminConnection(); Statement statement = connection.createStatement();
                ResultSet result = statement.executeQuery("""
                        SELECT rolsuper, rolcreaterole, rolcreatedb, rolbypassrls
                        FROM pg_roles
                        WHERE rolname = 'bootstrap_runtime'
                        """)) {
            assertThat(result.next()).isTrue();
            assertThat(result.getBoolean("rolsuper")).isFalse();
            assertThat(result.getBoolean("rolcreaterole")).isFalse();
            assertThat(result.getBoolean("rolcreatedb")).isFalse();
            assertThat(result.getBoolean("rolbypassrls")).isFalse();
        }

        try (Connection connection = adminConnection(); Statement statement = connection.createStatement()) {
            assertThat(count(statement, """
                    SELECT count(*)
                    FROM pg_class class
                    JOIN pg_namespace namespace ON namespace.oid = class.relnamespace
                    JOIN pg_roles owner_role ON owner_role.oid = class.relowner
                    WHERE namespace.nspname = 'public'
                      AND owner_role.rolname = 'bootstrap_runtime'
                    """)).isZero();
        }
    }

    private static void assertRuntimeDenied(String sql) throws SQLException {
        try (Connection connection = runtimeConnection(); Statement statement = connection.createStatement()) {
            assertThatThrownBy(() -> statement.execute(sql)).isInstanceOf(SQLException.class);
        }
    }

    private static Connection adminConnection() throws SQLException {
        return DriverManager.getConnection(
                POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
    }

    private static Connection migrationConnection() throws SQLException {
        return DriverManager.getConnection(
                POSTGRES.getJdbcUrl(), MIGRATION_ROLE, MIGRATION_PASSWORD);
    }

    private static Connection runtimeConnection() throws SQLException {
        return DriverManager.getConnection(
                POSTGRES.getJdbcUrl(), RUNTIME_ROLE, RUNTIME_PASSWORD);
    }

    private static long count(Statement statement, String sql) throws SQLException {
        try (ResultSet result = statement.executeQuery(sql)) {
            result.next();
            return result.getLong(1);
        }
    }

    private static String singleString(Statement statement, String sql) throws SQLException {
        try (ResultSet result = statement.executeQuery(sql)) {
            result.next();
            return result.getString(1);
        }
    }

    private static Set<String> strings(Statement statement, String sql) throws SQLException {
        java.util.Set<String> values = new java.util.HashSet<>();
        try (ResultSet result = statement.executeQuery(sql)) {
            while (result.next()) {
                values.add(result.getString(1));
            }
        }
        return values;
    }

    @Configuration(proxyBeanMethods = false)
    @EnableAutoConfiguration
    @EntityScan(basePackages = "com.betting.backend")
    @EnableJpaRepositories(basePackages = "com.betting.backend")
    static class JpaValidationApplication {
    }
}
