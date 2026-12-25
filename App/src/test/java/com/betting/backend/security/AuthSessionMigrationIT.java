package com.betting.backend.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.Map;
import java.util.UUID;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/** V10 creates revocable sessions and grants access to the runtime role. */
@Testcontainers
class AuthSessionMigrationIT {

    private static final UUID SESSION_ID =
            UUID.fromString("71e3d8d1-c7ec-42d2-8a01-9a03b2f3c201");
    private static final UUID SECOND_SESSION_ID =
            UUID.fromString("71e3d8d1-c7ec-42d2-8a01-9a03b2f3c202");

    @Container
    private static final PostgreSQLContainer<?> POSTGRES =
            new PostgreSQLContainer<>("postgres:16-alpine");

    @BeforeAll
    static void migrate() throws SQLException {
        try (Connection admin = connect(POSTGRES.getUsername(), POSTGRES.getPassword());
                Statement sql = admin.createStatement()) {
            sql.execute("CREATE ROLE auth_owner LOGIN PASSWORD 'owner-password'");
            sql.execute("CREATE ROLE auth_runtime LOGIN PASSWORD 'runtime-password'");
            sql.execute("ALTER SCHEMA public OWNER TO auth_owner");
        }
        flyway("9").migrate();
        try (Connection owner = connect("auth_owner", "owner-password");
                Statement sql = owner.createStatement()) {
            sql.executeUpdate("""
                    INSERT INTO users (id, username, email, password_hash)
                    VALUES (100, 'session-user', 'session@example.com', 'hash')
                    """);
        }
        flyway("10").migrate();
    }

    @Test
    void runtimeRoleCanCreateAndRevokeSessions() throws SQLException {
        try (Connection runtime = runtime(); Statement sql = runtime.createStatement()) {
            assertThat(sql.executeUpdate(insert(SESSION_ID, 100, "1 hour"))).isOne();
            assertThat(count(sql, "SELECT count(*) FROM auth_sessions WHERE id = '"
                    + SESSION_ID + "' AND user_id = 100 AND expires_at > created_at")).isOne();
            assertThat(sql.executeUpdate("DELETE FROM auth_sessions WHERE id = '"
                    + SESSION_ID + "' AND user_id = 100")).isOne();

            sql.executeUpdate(insert(SESSION_ID, 100, "1 hour"));
            sql.executeUpdate(insert(SECOND_SESSION_ID, 100, "1 hour"));
            assertThat(sql.executeUpdate("DELETE FROM auth_sessions WHERE user_id = 100")).isEqualTo(2);
        }
    }

    @Test
    void sessionOwnershipExpiryAndCleanupIndexesAreEnforced() throws SQLException {
        try (Connection runtime = runtime(); Statement sql = runtime.createStatement()) {
            assertThatThrownBy(() -> sql.executeUpdate(insert(SESSION_ID, 999, "1 hour")))
                    .hasMessageContaining("auth_sessions_user_fk");
            assertThatThrownBy(() -> sql.executeUpdate(insert(SESSION_ID, 100, "-1 hour")))
                    .hasMessageContaining("auth_sessions_expiry_ck");
            assertThat(count(sql, """
                    SELECT count(*) FROM pg_indexes
                    WHERE schemaname = 'public'
                      AND indexname IN ('auth_sessions_user_idx', 'auth_sessions_expires_at_idx')
                    """)).isEqualTo(2);
        }
    }

    private static String insert(UUID id, long userId, String lifetime) {
        return "INSERT INTO auth_sessions (id, user_id, expires_at) VALUES ('"
                + id + "', " + userId + ", now() + interval '" + lifetime + "')";
    }

    private static long count(Statement statement, String sql) throws SQLException {
        try (ResultSet result = statement.executeQuery(sql)) {
            result.next();
            return result.getLong(1);
        }
    }

    private static Flyway flyway(String target) {
        return Flyway.configure()
                .dataSource(POSTGRES.getJdbcUrl(), "auth_owner", "owner-password")
                .placeholders(Map.of("runtimeRole", "auth_runtime"))
                .target(target)
                .load();
    }

    private static Connection runtime() throws SQLException {
        return connect("auth_runtime", "runtime-password");
    }

    private static Connection connect(String user, String password) throws SQLException {
        return DriverManager.getConnection(POSTGRES.getJdbcUrl(), user, password);
    }
}