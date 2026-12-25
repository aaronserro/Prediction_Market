package com.betting.backend.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.Map;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/** V9 on a database that already holds users, exercised as the runtime role. */
@Testcontainers
class AccountTokenMigrationIT {

    @Container
    private static final PostgreSQLContainer<?> POSTGRES =
            new PostgreSQLContainer<>("postgres:16-alpine");

    @BeforeAll
    static void migrate() throws SQLException {
        try (Connection admin = connect(POSTGRES.getUsername(), POSTGRES.getPassword());
                Statement sql = admin.createStatement()) {
            sql.execute("CREATE ROLE account_owner LOGIN PASSWORD 'owner-password'");
            sql.execute("CREATE ROLE account_runtime LOGIN PASSWORD 'runtime-password'");
            sql.execute("ALTER SCHEMA public OWNER TO account_owner");
        }
        flyway("8").migrate();
        try (Connection owner = connect("account_owner", "owner-password");
                Statement sql = owner.createStatement()) {
            sql.executeUpdate("""
                    INSERT INTO users (id, username, email, password_hash)
                    VALUES (100, 'legacy', 'legacy@example.com', 'hash')
                    """);
        }
        flyway("9").migrate();
    }

    @Test
    void existingUsersStayEnabledAndStartUnverified() throws SQLException {
        try (Connection runtime = runtime(); Statement sql = runtime.createStatement();
                ResultSet row = sql.executeQuery(
                        "SELECT account_enabled, email_verified_at FROM users WHERE id = 100")) {
            assertThat(row.next()).isTrue();
            assertThat(row.getBoolean(1)).isTrue();
            assertThat(row.getTimestamp(2)).isNull();
        }
    }

    @Test
    void runtimeRoleCanManageTokensAndOnlyOneOfEachKindExists() throws SQLException {
        try (Connection runtime = runtime(); Statement sql = runtime.createStatement()) {
            assertThat(sql.executeUpdate(insert("PASSWORD_RESET", "a", "1 hour"))).isOne();
            assertThat(sql.executeUpdate(insert("EMAIL_VERIFICATION", "b", "1 hour"))).isOne();
            assertThatThrownBy(() -> sql.executeUpdate(insert("PASSWORD_RESET", "c", "1 hour")))
                    .hasMessageContaining("account_tokens_user_purpose_uq");
            assertThatThrownBy(() -> sql.executeUpdate(insert("OTHER", "d", "1 hour")))
                    .hasMessageContaining("account_tokens_purpose_ck");
            assertThat(sql.executeUpdate("DELETE FROM account_tokens")).isEqualTo(2);
        }
    }

    private static String insert(String purpose, String hash, String lifetime) {
        return "INSERT INTO account_tokens (user_id, purpose, token_hash, expires_at) VALUES "
                + "(100, '" + purpose + "', '" + hash + "', now() + interval '" + lifetime + "')";
    }

    private static Flyway flyway(String target) {
        return Flyway.configure()
                .dataSource(POSTGRES.getJdbcUrl(), "account_owner", "owner-password")
                .placeholders(Map.of("runtimeRole", "account_runtime"))
                .target(target)
                .load();
    }

    private static Connection runtime() throws SQLException {
        return connect("account_runtime", "runtime-password");
    }

    private static Connection connect(String user, String password) throws SQLException {
        return DriverManager.getConnection(POSTGRES.getJdbcUrl(), user, password);
    }
}
