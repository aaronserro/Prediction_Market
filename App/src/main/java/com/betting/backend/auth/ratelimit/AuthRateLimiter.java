package com.betting.backend.auth.ratelimit;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Component;

@Component
public class AuthRateLimiter {

    private static final Logger log = LoggerFactory.getLogger(AuthRateLimiter.class);

    private final RateLimitService rateLimits;
    private final RateLimitProperties properties;
    private final RateLimitKeyFactory keys;

    public AuthRateLimiter(RateLimitService rateLimits,
                           RateLimitProperties properties,
                           RateLimitKeyFactory keys) {
        this.rateLimits = rateLimits;
        this.properties = properties;
        this.keys = keys;
    }

    public void checkLogin(String clientIp, String username) {
        if (!properties.isEnabled()) {
            return;
        }

        try {
            requireAllowed("login-ip", rateLimits.consume(
                    keys.loginIp(clientIp), properties.getLoginIp().toPolicy()));
            requireAllowed("login-account", rateLimits.inspect(
                    keys.loginAccount(username), properties.getLoginAccount().toPolicy()));
        } catch (DataAccessException ex) {
            log.error("Login rate limiting is unavailable; rejecting the request", ex);
            throw new RateLimitUnavailableException("Login is temporarily unavailable", ex);
        }
    }

    public void recordLoginFailure(String username) {
        if (!properties.isEnabled()) {
            return;
        }

        try {
            rateLimits.consume(keys.loginAccount(username), properties.getLoginAccount().toPolicy());
        } catch (DataAccessException ex) {
            log.error("Could not record a failed login in Redis", ex);
            throw new RateLimitUnavailableException("Login is temporarily unavailable", ex);
        }
    }

    public void clearLoginFailures(String username) {
        if (!properties.isEnabled()) {
            return;
        }

        try {
            rateLimits.clear(keys.loginAccount(username));
        } catch (DataAccessException ex) {
            log.error("Could not clear failed logins in Redis", ex);
            throw new RateLimitUnavailableException("Login is temporarily unavailable", ex);
        }
    }

    public void checkSignup(String clientIp) {
        if (!properties.isEnabled()) {
            return;
        }

        try {
            requireAllowed("signup-hour", rateLimits.consume(
                    keys.signupHour(clientIp), properties.getSignupHour().toPolicy()));
            requireAllowed("signup-day", rateLimits.consume(
                    keys.signupDay(clientIp), properties.getSignupDay().toPolicy()));
        } catch (DataAccessException ex) {
            // Signup grants wallet credit, so do not proceed without abuse protection.
            log.error("Signup rate limiting is unavailable; rejecting the request", ex);
            throw new RateLimitUnavailableException(ex);
        }
    }

    /** Keyed on the submitted address, so limits behave the same for unknown emails. */
    public void checkPasswordResetRequest(String clientIp, String email) {
        consume("password-reset-ip", keys.passwordResetIp(clientIp),
                properties.getPasswordResetIp());
        consume("password-reset-account", keys.passwordResetAccount(email),
                properties.getPasswordResetAccount());
    }

    public void checkAccountLink(String clientIp) {
        consume("account-link", keys.accountLinkIp(clientIp), properties.getAccountLink());
    }

    public void checkVerificationResend(Long userId) {
        consume("verification-resend", keys.verificationResendUser(userId),
                properties.getVerificationResend());
    }

    public void checkPasswordChange(Long userId) {
        consume("password-change", keys.passwordChangeUser(userId),
                properties.getPasswordChange());
    }

    private void consume(String policy, String key, RateLimitProperties.Policy limit) {
        if (!properties.isEnabled()) {
            return;
        }
        try {
            requireAllowed(policy, rateLimits.consume(key, limit.toPolicy()));
        } catch (DataAccessException ex) {
            log.error("Rate limiting for {} is unavailable; rejecting the request", policy, ex);
            throw new RateLimitUnavailableException(
                    "This operation is temporarily unavailable", ex);
        }
    }

    private static void requireAllowed(String policy, RateLimitDecision decision) {
        if (!decision.allowed()) {
            throw new RateLimitExceededException(policy, decision.retryAfterSeconds());
        }
    }
}
