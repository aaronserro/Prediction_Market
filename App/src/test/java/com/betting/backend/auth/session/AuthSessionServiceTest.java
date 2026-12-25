package com.betting.backend.auth.session;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.betting.backend.config.SecurityProperties;
import com.betting.backend.user.User;

@ExtendWith(MockitoExtension.class)
class AuthSessionServiceTest {

    private static final Instant NOW = Instant.parse("2026-12-25T12:00:00Z");

    @Mock
    private AuthSessionRepository sessions;

    private SecurityProperties properties;
    private AuthSessionService service;

    @BeforeEach
    void setUp() {
        properties = new SecurityProperties();
        service = new AuthSessionService(sessions, properties, Clock.fixed(NOW, ZoneOffset.UTC));
    }

    @Test
    void regularUserSessionUsesThirtyDayAbsoluteLifetime() {
        stubSave();
        AuthSession session = service.createSession(user(Set.of("ROLE_USER")));

        assertThat(session.getId()).isNotNull();
        assertThat(session.getUserId()).isEqualTo(41L);
        assertThat(session.getCreatedAt()).isEqualTo(NOW);
        assertThat(session.getExpiresAt()).isEqualTo(NOW.plus(Duration.ofDays(30)));
    }

    @Test
    void administratorSessionUsesEightHourAbsoluteLifetime() {
        stubSave();
        AuthSession session = service.createSession(user(Set.of("ROLE_USER", "ROLE_ADMIN")));

        assertThat(session.getExpiresAt()).isEqualTo(NOW.plus(Duration.ofHours(8)));
    }

    @Test
    void validityIsBoundToSessionOwnerAndCurrentTime() {
        UUID sid = UUID.randomUUID();
        when(sessions.findByIdAndUserIdAndExpiresAtAfter(sid, 41L, NOW))
                .thenReturn(Optional.of(new AuthSession(sid, 41L, NOW, NOW.plusSeconds(1))));

        assertThat(service.isSessionValid(sid, 41L)).isTrue();
        assertThat(service.isSessionValid(sid, 42L)).isFalse();
        assertThat(service.isSessionValid(null, 41L)).isFalse();
    }

    @Test
    void revocationSupportsOneOwnedSessionOrAllUserSessions() {
        UUID sid = UUID.randomUUID();
        when(sessions.deleteByIdAndUserId(sid, 41L)).thenReturn(1L);
        when(sessions.deleteAllByUserId(41L)).thenReturn(3L);

        assertThat(service.revokeSession(sid, 41L)).isTrue();
        assertThat(service.revokeAllSessions(41L)).isEqualTo(3L);
        verify(sessions).deleteByIdAndUserId(sid, 41L);
        verify(sessions).deleteAllByUserId(41L);
    }

    private User user(Set<String> roles) {
        User user = new User();
        user.setId(41L);
        user.setUsername("alice");
        user.setRoles(roles);
        return user;
    }

    private void stubSave() {
        when(sessions.save(any(AuthSession.class))).thenAnswer(invocation -> invocation.getArgument(0));
    }
}