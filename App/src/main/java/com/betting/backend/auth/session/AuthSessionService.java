package com.betting.backend.auth.session;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.betting.backend.config.SecurityProperties;
import com.betting.backend.user.User;

@Service
public class AuthSessionService {

    private static final String ADMIN_ROLE = "ROLE_ADMIN";

    private final AuthSessionRepository sessions;
    private final SecurityProperties properties;
    private final Clock clock;
    @Autowired
    public AuthSessionService(AuthSessionRepository sessions, SecurityProperties properties) {
        this(sessions, properties, Clock.systemUTC());
    }

    AuthSessionService(AuthSessionRepository sessions, SecurityProperties properties, Clock clock) {
        this.sessions = sessions;
        this.properties = properties;
        this.clock = clock;
    }

    @Transactional
    public AuthSession createSession(User user) {
        Objects.requireNonNull(user, "User is required");
        Objects.requireNonNull(user.getId(), "Persisted user ID is required");

        Instant createdAt = clock.instant();
        Duration lifetime = hasAdminRole(user)
                ? properties.getAdminSessionLifetime()
                : properties.getUserSessionLifetime();
        if (lifetime == null || lifetime.isZero() || lifetime.isNegative()) {
            throw new IllegalStateException("Authentication session lifetime must be positive");
        }

        AuthSession session = new AuthSession(
                UUID.randomUUID(), user.getId(), createdAt, createdAt.plus(lifetime));
        return sessions.save(session);
    }

    @Transactional(readOnly = true)
    public boolean isSessionValid(UUID sessionId, Long userId) {
        if (sessionId == null || userId == null) {
            return false;
        }
        return sessions.findByIdAndUserIdAndExpiresAtAfter(sessionId, userId, clock.instant()).isPresent();
    }

    @Transactional
    public boolean revokeSession(UUID sessionId, Long userId) {
        if (sessionId == null || userId == null) {
            return false;
        }
        return sessions.deleteByIdAndUserId(sessionId, userId) > 0;
    }

    @Transactional
    public long revokeAllSessions(Long userId) {
        if (userId == null) {
            return 0;
        }
        return sessions.deleteAllByUserId(userId);
    }

    private boolean hasAdminRole(User user) {
        return user.getRoles() != null && user.getRoles().contains(ADMIN_ROLE);
    }
}