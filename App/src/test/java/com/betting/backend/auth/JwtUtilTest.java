package com.betting.backend.auth;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.betting.backend.config.SecurityProperties;
import com.betting.backend.user.User;

class JwtUtilTest {

    private static final String SECRET = "0123456789abcdef0123456789abcdef";

    @Test
    void sessionTokenCarriesDistinctSidAndJtiAndUsesExplicitExpiry() {
        SecurityProperties properties = new SecurityProperties();
        JwtUtil jwt = new JwtUtil(SECRET, properties);
        UUID sessionId = UUID.randomUUID();
        Instant expiresAt = Instant.parse("2030-01-02T03:04:05Z");

        JwtUtil.JwtClaims claims = jwt.parseAndValidate(
                jwt.generate(user(), sessionId, expiresAt));

        assertThat(claims.sessionId()).isEqualTo(sessionId);
        assertThat(claims.jwtId()).isNotEqualTo(sessionId.toString());
        assertThat(claims.expiresAt().toInstant()).isEqualTo(expiresAt);
        assertThat(claims.userId()).isEqualTo(41L);
        assertThat(claims.tokenVersion()).isEqualTo(2L);
    }

    @Test
    void legacyTokenKeepsConfiguredLifetimeAndHasNoSessionClaim() {
        SecurityProperties properties = new SecurityProperties();
        properties.setJwtLifetime(Duration.ofMinutes(15));
        JwtUtil jwt = new JwtUtil(SECRET, properties);
        Instant startedAt = Instant.now();

        JwtUtil.JwtClaims claims = jwt.parseAndValidate(jwt.generate(user()));

        assertThat(claims.sessionId()).isNull();
        assertThat(claims.expiresAt().toInstant())
                .isBetween(startedAt.plus(Duration.ofMinutes(14)), startedAt.plus(Duration.ofMinutes(16)));
    }

    private User user() {
        User user = new User();
        user.setId(41L);
        user.setUsername("alice");
        user.setRoles(Set.of("ROLE_USER"));
        user.setTokenVersion(2L);
        return user;
    }
}