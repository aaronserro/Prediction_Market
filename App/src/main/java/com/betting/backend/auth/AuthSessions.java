package com.betting.backend.auth;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;

import com.betting.backend.auth.dto.AuthResponse;
import com.betting.backend.config.SecurityProperties;
import com.betting.backend.user.User;

import jakarta.servlet.http.HttpServletRequest;

/** Delivers a new session as a bearer token (mobile) or an HTTP-only cookie (web). */
public final class AuthSessions {

    private AuthSessions() {}

    public static boolean bearerRequested(HttpServletRequest request) {
        String mode = request.getHeader(AuthController.AUTH_MODE_HEADER);
        if (mode == null || mode.isBlank()) {
            return false;
        }
        if (AuthController.BEARER_AUTH_MODE.equalsIgnoreCase(mode.trim())) {
            return true;
        }
        throw new IllegalArgumentException("Unsupported " + AuthController.AUTH_MODE_HEADER);
    }

    public static ResponseEntity<AuthResponse> respond(
            User user, String token, boolean bearer, SecurityProperties properties,
            java.time.Duration lifetime) {
        if (bearer) {
            return ResponseEntity.ok()
                    .cacheControl(CacheControl.noStore())
                    .body(AuthResponse.bearer(
                            user.getUsername(), token, lifetime));
        }
        ResponseCookie cookie = ResponseCookie.from(properties.getCookieName(), token)
                .httpOnly(true)
                .secure(properties.isCookieSecure())
                .sameSite(properties.getCookieSameSite())
                .path("/")
                .maxAge(lifetime)
                .build();
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .header(HttpHeaders.SET_COOKIE, cookie.toString())
                .body(new AuthResponse(user.getUsername()));
    }
}
