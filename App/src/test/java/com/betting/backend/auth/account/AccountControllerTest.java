package com.betting.backend.auth.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;
import java.util.UUID;

import com.betting.backend.auth.AuthController;
import com.betting.backend.auth.session.AuthSession;
import com.betting.backend.auth.account.dto.ChangePasswordRequest;
import com.betting.backend.auth.account.dto.ForgotPasswordRequest;
import com.betting.backend.auth.account.dto.ResetPasswordRequest;
import com.betting.backend.auth.ratelimit.AuthRateLimiter;
import com.betting.backend.auth.ratelimit.RateLimitExceededException;
import com.betting.backend.auth.ratelimit.RateLimitUnavailableException;
import com.betting.backend.config.SecurityProperties;
import com.betting.backend.user.User;

import jakarta.servlet.http.HttpServletRequest;

class AccountControllerTest {

    private static final String IP = "203.0.113.10";

    private AccountService accounts;
    private AccountEmailDispatcher emails;
    private AccountEmailSender sender;
    private AuthRateLimiter limiter;
    private HttpServletRequest request;
    private AccountController controller;
    private User user;

    @BeforeEach
    void setUp() {
        accounts = mock(AccountService.class);
        emails = mock(AccountEmailDispatcher.class);
        sender = mock(AccountEmailSender.class);
        limiter = mock(AuthRateLimiter.class);
        request = mock(HttpServletRequest.class);
        when(request.getRemoteAddr()).thenReturn(IP);
        when(sender.isAvailable()).thenReturn(true);
        controller = new AccountController(
            accounts, emails, sender, limiter, new SecurityProperties());
        user = new User();
        user.setId(7L);
        user.setUsername("alice");
    }

    @Test
    void forgotPasswordAcceptsAndDispatches() {
        assertThat(controller.forgotPassword(new ForgotPasswordRequest("a@b.ca"), request)
                .getStatusCode().value()).isEqualTo(202);
        verify(emails).requestPasswordReset("a@b.ca");
    }

    @Test
    void limitedForgotPasswordSendsNothing() {
        doThrow(new RateLimitExceededException("password-reset-ip", 60))
                .when(limiter).checkPasswordResetRequest(IP, "a@b.ca");

        assertThatThrownBy(() -> controller.forgotPassword(
                new ForgotPasswordRequest("a@b.ca"), request))
                .isInstanceOf(RateLimitExceededException.class);
        verifyNoInteractions(emails);
    }

    @Test
    void disabledMailIsReportedInsteadOfPretendingToSend() {
        when(sender.isAvailable()).thenReturn(false);

        assertThatThrownBy(() -> controller.forgotPassword(
                new ForgotPasswordRequest("a@b.ca"), request))
                .isInstanceOf(ResponseStatusException.class);
        verifyNoInteractions(emails);
    }

    @Test
    void resetClearsTheLoginLockoutEvenIfThatFails() {
        ResetPasswordRequest body = new ResetPasswordRequest("token", "new-password");
        when(accounts.resetPassword("token", "new-password")).thenReturn(user);
        doThrow(new RateLimitUnavailableException(new RuntimeException("offline")))
                .when(limiter).clearLoginFailures("alice");

        assertThat(controller.resetPassword(body, request).getStatusCode().value()).isEqualTo(204);
        verify(limiter).clearLoginFailures("alice");
    }

    @Test
    void changePasswordKeepsTheCallerSignedIn() {
        ChangePasswordRequest body = new ChangePasswordRequest("old-password", "new-password");
        AuthSession session = new AuthSession(UUID.randomUUID(), 7L,
            Instant.now(), Instant.now().plusSeconds(3600));
        when(accounts.changePassword(7L, "old-password", "new-password"))
            .thenReturn(new AccountService.PasswordChangeResult(user, session, "fresh"));

        var web = controller.changePassword(body, user, request);
        assertThat(web.getHeaders().getFirst(HttpHeaders.SET_COOKIE)).contains("betauth=fresh");
        assertThat(web.getBody().accessToken()).isNull();

        when(request.getHeader(AuthController.AUTH_MODE_HEADER)).thenReturn("bearer");
        var mobile = controller.changePassword(body, user, request);
        assertThat(mobile.getHeaders().getFirst(HttpHeaders.SET_COOKIE)).isNull();
        assertThat(mobile.getBody().accessToken()).isEqualTo("fresh");
    }
}
