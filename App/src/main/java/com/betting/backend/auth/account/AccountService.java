package com.betting.backend.auth.account;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.betting.backend.audit.AuditService;
import com.betting.backend.auth.JwtUtil;
import com.betting.backend.auth.session.AuthSession;
import com.betting.backend.auth.session.AuthSessionService;
import com.betting.backend.user.User;
import com.betting.backend.user.UserRepository;
import com.betting.backend.wallet.Exceptions.BusinessValidationException;

/**
 * Password reset, password change and email verification.
 *
 * <p>Every write locks the user row before touching account_tokens, so
 * concurrent requests for one account serialize instead of deadlocking.
 * Changing the password hash bumps the token version, which signs out every
 * existing session.
 */
@Service
public class AccountService {

    private static final int TOKEN_BYTES = 32;

    private final UserRepository users;
    private final AccountTokenRepository tokens;
    private final PasswordEncoder encoder;
    private final AuditService audit;
    private final AccountProperties properties;
    private final AuthSessionService sessions;
    private final JwtUtil jwt;
    private final SecureRandom random = new SecureRandom();

    public AccountService(UserRepository users,
                          AccountTokenRepository tokens,
                          PasswordEncoder encoder,
                          AuditService audit,
                          AccountProperties properties,
                          AuthSessionService sessions,
                          JwtUtil jwt) {
        this.users = users;
        this.tokens = tokens;
        this.encoder = encoder;
        this.audit = audit;
        this.properties = properties;
        this.sessions = sessions;
        this.jwt = jwt;
    }

    /** Empty when no enabled account uses the address; callers must not reveal which. */
    @Transactional
    public Optional<IssuedLink> issuePasswordReset(String email) {
        return users.findByEmailIgnoreCase(email.trim())
                .flatMap(match -> users.findByIdForUpdate(match.getId()))
                .filter(User::isEnabled)
                .map(user -> issue(user, AccountTokenPurpose.PASSWORD_RESET,
                        properties.getPasswordResetLifetime()));
    }

    @Transactional
    public Optional<IssuedLink> issueEmailVerification(Long userId) {
        return users.findByIdForUpdate(userId)
                .filter(User::isEnabled)
                .filter(user -> !user.isEmailVerified())
                .map(user -> issue(user, AccountTokenPurpose.EMAIL_VERIFICATION,
                        properties.getEmailVerificationLifetime()));
    }

    @Transactional
    public User resetPassword(String rawToken, String newPassword) {
        User user = consume(rawToken, AccountTokenPurpose.PASSWORD_RESET);
        user.setPasswordHash(encoder.encode(newPassword));
        sessions.revokeAllSessions(user.getId());
        // The link was only ever sent to this address, so using it proves ownership.
        user.markEmailVerified(Instant.now());
        audit.successInTransaction(
                user.getId(), "PASSWORD_RESET", "USER", user.getId().toString());
        return user;
    }

    @Transactional
    public void verifyEmail(String rawToken) {
        User user = consume(rawToken, AccountTokenPurpose.EMAIL_VERIFICATION);
        user.markEmailVerified(Instant.now());
        audit.successInTransaction(
                user.getId(), "EMAIL_VERIFY", "USER", user.getId().toString());
    }

    @Transactional
    public PasswordChangeResult changePassword(Long userId, String currentPassword, String newPassword) {
        User user = users.findByIdForUpdate(userId)
                .filter(User::isEnabled)
                .orElseThrow(() -> new IllegalStateException("Account is unavailable"));
        // 400 rather than 401: clients treat 401 as an expired session.
        if (!encoder.matches(currentPassword, user.getPasswordHash())) {
            throw new BusinessValidationException(
                    "CURRENT_PASSWORD_INCORRECT", "Current password is incorrect");
        }
        if (currentPassword.equals(newPassword)) {
            throw new BusinessValidationException(
                    "PASSWORD_UNCHANGED", "New password must be different");
        }
        user.setPasswordHash(encoder.encode(newPassword));
        tokens.revoke(user.getId(), AccountTokenPurpose.PASSWORD_RESET);
        sessions.revokeAllSessions(user.getId());
        AuthSession replacement = sessions.createSession(user);
        String accessToken = jwt.generate(user, replacement.getId(), replacement.getExpiresAt());
        audit.successInTransaction(
                user.getId(), "PASSWORD_CHANGE", "USER", user.getId().toString());
        return new PasswordChangeResult(user, replacement, accessToken);
    }

    private IssuedLink issue(User user, AccountTokenPurpose purpose, Duration lifetime) {
        byte[] bytes = new byte[TOKEN_BYTES];
        random.nextBytes(bytes);
        String rawToken = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        Instant now = Instant.now();

        tokens.revoke(user.getId(), purpose);
        tokens.save(new AccountToken(
                user.getId(), purpose, hash(rawToken), now, now.plus(lifetime)));
        return new IssuedLink(user.getId(), user.getUsername(), user.getEmail(), rawToken);
    }

    private User consume(String rawToken, AccountTokenPurpose purpose) {
        String hash = hash(rawToken);
        User user = tokens.findOwnerId(hash, purpose)
                .flatMap(users::findByIdForUpdate)
                .filter(User::isEnabled)
                .orElseThrow(AccountService::invalidLink);
        if (tokens.consume(hash, purpose, Instant.now()) != 1) {
            throw invalidLink();
        }
        return user;
    }

    private static BusinessValidationException invalidLink() {
        return new BusinessValidationException(
                "ACCOUNT_LINK_INVALID", "This link is invalid or has expired. Request a new one.");
    }

    static String hash(String rawToken) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(rawToken.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is not available", exception);
        }
    }

    public record PasswordChangeResult(User user, AuthSession session, String accessToken) {}
}
