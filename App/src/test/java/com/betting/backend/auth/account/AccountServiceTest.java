package com.betting.backend.auth.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.Set;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.springframework.security.crypto.password.PasswordEncoder;

import com.betting.backend.audit.AuditService;
import com.betting.backend.auth.JwtUtil;
import com.betting.backend.auth.session.AuthSession;
import com.betting.backend.auth.session.AuthSessionService;
import com.betting.backend.user.User;
import com.betting.backend.user.UserRepository;
import com.betting.backend.wallet.Exceptions.BusinessValidationException;

class AccountServiceTest {

    private UserRepository users;
    private AccountTokenRepository tokens;
    private PasswordEncoder encoder;
    private AuditService audit;
    private AuthSessionService sessions;
    private JwtUtil jwt;
    private AccountService service;
    private User user;

    @BeforeEach
    void setUp() {
        users = mock(UserRepository.class);
        tokens = mock(AccountTokenRepository.class);
        encoder = mock(PasswordEncoder.class);
        audit = mock(AuditService.class);
        sessions = mock(AuthSessionService.class);
        jwt = mock(JwtUtil.class);
        service = new AccountService(
            users, tokens, encoder, audit, new AccountProperties(), sessions, jwt);

        user = new User();
        user.setUsername("alice");
        user.setEmail("alice@example.com");
        user.setPasswordHash("old-hash");
        user.setRoles(Set.of("ROLE_USER"));
        user.setId(7L);
        when(users.findByEmailIgnoreCase("alice@example.com")).thenReturn(Optional.of(user));
        when(users.findByIdForUpdate(7L)).thenReturn(Optional.of(user));
        when(encoder.encode("new-password")).thenReturn("new-hash");
    }

    @Test
    void resetLinkStoresOnlyTheHashAndReplacesTheOldLink() {
        IssuedLink link = service.issuePasswordReset(" alice@example.com ").orElseThrow();

        ArgumentCaptor<AccountToken> saved = ArgumentCaptor.forClass(AccountToken.class);
        InOrder order = inOrder(users, tokens);
        order.verify(users).findByIdForUpdate(7L);
        order.verify(tokens).revoke(7L, AccountTokenPurpose.PASSWORD_RESET);
        order.verify(tokens).save(saved.capture());
        assertThat(link.rawToken()).hasSize(43);
        assertThat(saved.getValue().getTokenHash())
                .isEqualTo(AccountService.hash(link.rawToken()))
                .isNotEqualTo(link.rawToken());
        assertThat(saved.getValue().getExpiresAt()).isBetween(
                Instant.now().plus(Duration.ofMinutes(29)),
                Instant.now().plus(Duration.ofMinutes(31)));
        assertThat(link.toString()).doesNotContain(link.rawToken());
    }

    @Test
    void unknownEmailIssuesNothing() {
        assertThat(service.issuePasswordReset("nobody@example.com")).isEmpty();
        verifyNoInteractions(tokens);
    }

    @Test
    void disabledAccountIssuesNothing() {
        user.setAccountEnabled(false);

        assertThat(service.issuePasswordReset("alice@example.com")).isEmpty();
        assertThat(service.issueEmailVerification(7L)).isEmpty();
        verifyNoInteractions(tokens);
    }

    @Test
    void verifiedAccountGetsNoVerificationLink() {
        user.markEmailVerified(Instant.now());

        assertThat(service.issueEmailVerification(7L)).isEmpty();
        verify(tokens, never()).save(any());
    }

    @Test
    void resetChangesPasswordRevokesSessionsAndVerifiesEmail() {
        stubToken("raw", AccountTokenPurpose.PASSWORD_RESET, 1);
        long version = user.getTokenVersion();

        service.resetPassword("raw", "new-password");

        assertThat(user.getPasswordHash()).isEqualTo("new-hash");
        assertThat(user.getTokenVersion()).isGreaterThan(version);
        assertThat(user.isEmailVerified()).isTrue();
        verify(audit).successInTransaction(7L, "PASSWORD_RESET", "USER", "7");
        verify(sessions).revokeAllSessions(7L);
        verify(sessions, never()).createSession(any());
    }

    @Test
    void expiredOrAlreadySpentLinkChangesNothing() {
        stubToken("raw", AccountTokenPurpose.PASSWORD_RESET, 0);

        assertInvalidLink(() -> service.resetPassword("raw", "new-password"));

        assertThat(user.getPasswordHash()).isEqualTo("old-hash");
        verifyNoInteractions(audit);
    }

    @Test
    void verificationLinkCannotResetAPassword() {
        stubToken("raw", AccountTokenPurpose.EMAIL_VERIFICATION, 1);

        assertInvalidLink(() -> service.resetPassword("raw", "new-password"));
        verify(tokens, never()).consume(anyString(), any(), any());
    }

    @Test
    void verifyingEmailKeepsSessionsAlive() {
        stubToken("raw", AccountTokenPurpose.EMAIL_VERIFICATION, 1);
        long version = user.getTokenVersion();

        service.verifyEmail("raw");

        assertThat(user.isEmailVerified()).isTrue();
        assertThat(user.getTokenVersion()).isEqualTo(version);
    }

    @Test
    void changingEmailDropsVerification() {
        user.markEmailVerified(Instant.now());

        user.setEmail("alice@example.com");
        assertThat(user.isEmailVerified()).isTrue();
        user.setEmail("new@example.com");
        assertThat(user.isEmailVerified()).isFalse();
    }

    @Test
    void changePasswordRequiresTheCurrentOne() {
        assertThatThrownBy(() -> service.changePassword(7L, "wrong", "new-password"))
                .isInstanceOf(BusinessValidationException.class)
                .hasFieldOrPropertyWithValue("code", "CURRENT_PASSWORD_INCORRECT");
        assertThat(user.getPasswordHash()).isEqualTo("old-hash");
    }

    @Test
    void changePasswordRejectsTheSamePassword() {
        when(encoder.matches("same-password", "old-hash")).thenReturn(true);

        assertThatThrownBy(() -> service.changePassword(7L, "same-password", "same-password"))
                .hasFieldOrPropertyWithValue("code", "PASSWORD_UNCHANGED");
    }

    @Test
    void changePasswordRevokesSessionsAndPendingResetLinks() {
        when(encoder.matches("old-password", "old-hash")).thenReturn(true);
        long version = user.getTokenVersion();

        when(sessions.createSession(user)).thenReturn(new AuthSession(
            java.util.UUID.randomUUID(), 7L, Instant.now(), Instant.now().plusSeconds(3600)));
        when(jwt.generate(eq(user), any(java.util.UUID.class), any(Instant.class)))
            .thenReturn("replacement-token");
        AccountService.PasswordChangeResult changed = service.changePassword(
            7L, "old-password", "new-password");

        assertThat(changed.user().getPasswordHash()).isEqualTo("new-hash");
        assertThat(changed.user().getTokenVersion()).isGreaterThan(version);
        assertThat(changed.session().getUserId()).isEqualTo(7L);
        assertThat(changed.accessToken()).isEqualTo("replacement-token");
        verify(tokens).revoke(7L, AccountTokenPurpose.PASSWORD_RESET);
        verify(sessions).revokeAllSessions(7L);
        verify(sessions).createSession(user);
        verify(audit).successInTransaction(7L, "PASSWORD_CHANGE", "USER", "7");
    }

    private void stubToken(String raw, AccountTokenPurpose purpose, int consumed) {
        String hash = AccountService.hash(raw);
        when(tokens.findOwnerId(hash, purpose)).thenReturn(Optional.of(7L));
        when(tokens.consume(eq(hash), eq(purpose), any())).thenReturn(consumed);
    }

    private static void assertInvalidLink(org.assertj.core.api.ThrowableAssert.ThrowingCallable call) {
        assertThatThrownBy(call)
                .isInstanceOf(BusinessValidationException.class)
                .hasFieldOrPropertyWithValue("code", "ACCOUNT_LINK_INVALID");
    }
}
