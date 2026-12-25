package com.betting.backend.auth.account;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Component
@ConfigurationProperties(prefix = "app.account")
public class AccountProperties {

    /** Origin of the web app that serves /reset-password and /verify-email. */
    private String webBaseUrl = "http://localhost:5173";
    private Duration passwordResetLifetime = Duration.ofMinutes(30);
    private Duration emailVerificationLifetime = Duration.ofHours(24);
    /** Local development only: logs working links when mail is disabled. */
    private boolean logLinks;

    public String getWebBaseUrl() {
        return webBaseUrl;
    }

    public void setWebBaseUrl(String webBaseUrl) {
        this.webBaseUrl = webBaseUrl;
    }

    public Duration getPasswordResetLifetime() {
        return passwordResetLifetime;
    }

    public void setPasswordResetLifetime(Duration passwordResetLifetime) {
        this.passwordResetLifetime = passwordResetLifetime;
    }

    public Duration getEmailVerificationLifetime() {
        return emailVerificationLifetime;
    }

    public void setEmailVerificationLifetime(Duration emailVerificationLifetime) {
        this.emailVerificationLifetime = emailVerificationLifetime;
    }

    public boolean isLogLinks() {
        return logLinks;
    }

    public void setLogLinks(boolean logLinks) {
        this.logLinks = logLinks;
    }
}
