package com.betting.backend.config;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Component
@ConfigurationProperties(prefix = "app.security")
public class SecurityProperties {

    private List<String> allowedOrigins = new ArrayList<>(List.of("http://localhost:5173"));
    private String cookieName = "betauth";
    private boolean cookieSecure;
    private String cookieSameSite = "Lax";
    private Duration jwtLifetime = Duration.ofMinutes(15);
    private Duration userSessionLifetime = Duration.ofDays(30);
    private Duration adminSessionLifetime = Duration.ofHours(8);
    private String jwtIssuer = "pryzm-api";
    private String jwtAudience = "pryzm-web";

    public List<String> getAllowedOrigins() {
        return allowedOrigins;
    }

    public void setAllowedOrigins(List<String> allowedOrigins) {
        this.allowedOrigins = allowedOrigins;
    }

    public String getCookieName() {
        return cookieName;
    }

    public void setCookieName(String cookieName) {
        this.cookieName = cookieName;
    }

    public boolean isCookieSecure() {
        return cookieSecure;
    }

    public void setCookieSecure(boolean cookieSecure) {
        this.cookieSecure = cookieSecure;
    }

    public String getCookieSameSite() {
        return cookieSameSite;
    }

    public void setCookieSameSite(String cookieSameSite) {
        this.cookieSameSite = cookieSameSite;
    }

    public Duration getJwtLifetime() {
        return jwtLifetime;
    }

    public void setJwtLifetime(Duration jwtLifetime) {
        this.jwtLifetime = jwtLifetime;
    }

    public Duration getUserSessionLifetime() {
        return userSessionLifetime;
    }

    public void setUserSessionLifetime(Duration userSessionLifetime) {
        this.userSessionLifetime = userSessionLifetime;
    }

    public Duration getAdminSessionLifetime() {
        return adminSessionLifetime;
    }

    public void setAdminSessionLifetime(Duration adminSessionLifetime) {
        this.adminSessionLifetime = adminSessionLifetime;
    }

    public String getJwtIssuer() {
        return jwtIssuer;
    }

    public void setJwtIssuer(String jwtIssuer) {
        this.jwtIssuer = jwtIssuer;
    }

    public String getJwtAudience() {
        return jwtAudience;
    }

    public void setJwtAudience(String jwtAudience) {
        this.jwtAudience = jwtAudience;
    }
}
