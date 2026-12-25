package com.betting.backend.auth.account;

import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.betting.backend.auth.AuthSessions;
import com.betting.backend.auth.account.dto.ChangePasswordRequest;
import com.betting.backend.auth.account.dto.ForgotPasswordRequest;
import com.betting.backend.auth.account.dto.ResetPasswordRequest;
import com.betting.backend.auth.account.dto.VerifyEmailRequest;
import com.betting.backend.auth.session.AuthSession;
import com.betting.backend.auth.dto.AuthResponse;
import com.betting.backend.auth.ratelimit.AuthRateLimiter;
import com.betting.backend.auth.ratelimit.RateLimitUnavailableException;
import com.betting.backend.config.SecurityProperties;
import com.betting.backend.user.User;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/auth")
public class AccountController {

    private static final Logger log = LoggerFactory.getLogger(AccountController.class);

    private final AccountService accounts;
    private final AccountEmailDispatcher emails;
    private final AccountEmailSender emailSender;
    private final AuthRateLimiter rateLimiter;
    private final SecurityProperties securityProperties;

    public AccountController(AccountService accounts,
                             AccountEmailDispatcher emails,
                             AccountEmailSender emailSender,
                             AuthRateLimiter rateLimiter,
                             SecurityProperties securityProperties) {
        this.accounts = accounts;
        this.emails = emails;
        this.emailSender = emailSender;
        this.rateLimiter = rateLimiter;
        this.securityProperties = securityProperties;
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<Map<String, String>> forgotPassword(
            @Valid @RequestBody ForgotPasswordRequest body, HttpServletRequest request) {
        rateLimiter.checkPasswordResetRequest(request.getRemoteAddr(), body.email());
        requireEmailAvailable();
        emails.requestPasswordReset(body.email());
        // Identical for known and unknown addresses.
        return ResponseEntity.accepted().body(Map.of("message",
                "If an account uses that email, a reset link is on its way."));
    }

    @PostMapping("/reset-password")
    public ResponseEntity<Void> resetPassword(
            @Valid @RequestBody ResetPasswordRequest body, HttpServletRequest request) {
        rateLimiter.checkAccountLink(request.getRemoteAddr());
        User user = accounts.resetPassword(body.token(), body.password());
        try {
            // Failed attempts that led to the reset must not block the next login.
            rateLimiter.clearLoginFailures(user.getUsername());
        } catch (RateLimitUnavailableException exception) {
            log.warn("Password reset for userId={} but login failures were not cleared",
                    user.getId());
        }
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/verify-email")
    public ResponseEntity<Void> verifyEmail(
            @Valid @RequestBody VerifyEmailRequest body, HttpServletRequest request) {
        rateLimiter.checkAccountLink(request.getRemoteAddr());
        accounts.verifyEmail(body.token());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/resend-verification")
    public ResponseEntity<Void> resendVerification(@AuthenticationPrincipal User user) {
        rateLimiter.checkVerificationResend(user.getId());
        requireEmailAvailable();
        emails.requestEmailVerification(user.getId());
        return ResponseEntity.accepted().build();
    }

    /** Signs out every other session and returns a fresh one for the caller. */
    @PostMapping("/change-password")
    public ResponseEntity<AuthResponse> changePassword(
            @Valid @RequestBody ChangePasswordRequest body,
            @AuthenticationPrincipal User principal,
            HttpServletRequest request) {
        boolean bearer = AuthSessions.bearerRequested(request);
        rateLimiter.checkPasswordChange(principal.getId());
        AccountService.PasswordChangeResult result = accounts.changePassword(
                principal.getId(), body.currentPassword(), body.newPassword());
        User user = result.user();
        AuthSession session = result.session();
        return AuthSessions.respond(user,
            result.accessToken(), bearer,
            securityProperties,
            java.time.Duration.between(session.getCreatedAt(), session.getExpiresAt()));
    }

    private void requireEmailAvailable() {
        if (!emailSender.isAvailable()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Email is not available right now. Contact support.");
        }
    }
}
