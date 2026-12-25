package com.betting.backend.auth.session;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

public interface AuthSessionRepository extends JpaRepository<AuthSession, UUID> {

    Optional<AuthSession> findByIdAndUserIdAndExpiresAtAfter(
            UUID id, Long userId, Instant now);

    long deleteByIdAndUserId(UUID id, Long userId);

    long deleteAllByUserId(Long userId);
}