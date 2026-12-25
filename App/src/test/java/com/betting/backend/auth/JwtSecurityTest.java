package com.betting.backend.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import jakarta.servlet.http.Cookie;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.context.ContextConfiguration;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RestController;

import com.betting.backend.config.CorsConfig;
import com.betting.backend.config.SecurityConfig;
import com.betting.backend.config.SecurityProperties;
import com.betting.backend.auth.session.AuthSessionService;
import com.betting.backend.user.User;
import com.betting.backend.user.UserRepository;

import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.IncorrectClaimException;

@WebMvcTest(JwtTestController.class)
@Import({SecurityConfig.class, CorsConfig.class, SecurityProperties.class, JwtUtil.class})
@ContextConfiguration(classes = JwtTestController.class)
@TestPropertySource(properties =
        "app.jwt.secret=0123456789abcdef0123456789abcdef")
class JwtSecurityTest {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private JwtUtil jwt;

    @Autowired
    private SecurityProperties properties;

    @MockitoBean
    private UserRepository users;

    @MockitoBean
    private AuthSessionService sessions;

    @MockitoBean
    private UserDetailsService userDetailsService;

    @BeforeEach
    void resetSecurityProperties() {
        properties.setJwtLifetime(Duration.ofMinutes(15));
        properties.setJwtIssuer("pryzm-api");
        properties.setJwtAudience("pryzm-web");
    }

    @Test
    void tokenContainsAndValidatesRequiredClaims() {
        User user = user(41L, 3L, true);

        UUID sid = UUID.randomUUID();
        String token = jwt.generate(user, sid, Instant.now().plus(Duration.ofMinutes(15)));
        JwtUtil.JwtClaims claims = jwt.parseAndValidate(token);

        assertThat(claims.userId()).isEqualTo(41L);
        assertThat(claims.username()).isEqualTo("alice");
        assertThat(claims.tokenVersion()).isEqualTo(3L);
        assertThat(claims.issuer()).isEqualTo("pryzm-api");
        assertThat(claims.audience()).isEqualTo("pryzm-web");
        assertThat(claims.jwtId()).isNotBlank();
        assertThat(claims.sessionId()).isEqualTo(sid);
        assertThat(claims.expiresAt().toInstant())
                .isAfter(Instant.now().plus(Duration.ofMinutes(14)));
    }

    @Test
    void expiredTokenIsRejected() {
        properties.setJwtLifetime(Duration.ofSeconds(-1));
        String token = jwt.generate(user(41L, 0L, true));
        properties.setJwtLifetime(Duration.ofMinutes(15));

        assertThatThrownBy(() -> jwt.parseAndValidate(token))
                .isInstanceOf(ExpiredJwtException.class);
    }

    @Test
    void wrongIssuerOrAudienceIsRejected() {
        String token = jwt.generate(user(41L, 0L, true));
        properties.setJwtAudience("different-audience");

        assertThatThrownBy(() -> jwt.parseAndValidate(token))
                .isInstanceOf(IncorrectClaimException.class);
    }

    @Test
    void currentEnabledUserAndTokenVersionAuthenticate() throws Exception {
        User user = user(41L, 2L, true);
        String token = validToken(user);
        when(users.findByIdAndAccountEnabledTrue(41L)).thenReturn(Optional.of(user));

        mvc.perform(get("/protected").cookie(new Cookie("betauth", token)))
                .andExpect(status().isOk());
    }

    @Test
    void currentEnabledUserAuthenticatesWithBearerToken() throws Exception {
        User user = user(41L, 2L, true);
        String token = validToken(user);
        when(users.findByIdAndAccountEnabledTrue(41L)).thenReturn(Optional.of(user));

        mvc.perform(get("/protected")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk());
    }

    @Test
    void bearerSchemeIsCaseInsensitive() throws Exception {
        User user = user(41L, 2L, true);
        String token = validToken(user);
        when(users.findByIdAndAccountEnabledTrue(41L)).thenReturn(Optional.of(user));

        mvc.perform(get("/protected")
                        .header(HttpHeaders.AUTHORIZATION, "bEaReR " + token))
                .andExpect(status().isOk());
    }

    @Test
    void bearerAuthenticationUsesCurrentDatabaseAuthorities() throws Exception {
        User tokenUser = user(41L, 2L, true);
        String token = validToken(tokenUser);
        User currentUser = user(41L, 2L, true);
        currentUser.setRoles(Set.of("ROLE_ADMIN"));
        currentUser.setTokenVersion(2L);
        when(users.findByIdAndAccountEnabledTrue(41L)).thenReturn(Optional.of(currentUser));

        mvc.perform(get("/api/v1/admin/test")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk());
    }

            @Test
            void bearerAuthenticationUsesCurrentDatabaseRoleRemoval() throws Exception {
            User tokenUser = user(41L, 2L, true);
            tokenUser.setRoles(Set.of("ROLE_ADMIN"));
            String token = validToken(tokenUser);
            User currentUser = user(41L, tokenUser.getTokenVersion(), true);
            when(users.findByIdAndAccountEnabledTrue(41L)).thenReturn(Optional.of(currentUser));

            mvc.perform(get("/api/v1/admin/test")
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isForbidden());
            }

            @Test
            void bearerAuthenticationWorksAcrossStateChangingHttpMethods() throws Exception {
            User tokenUser = user(41L, 2L, true);
            String token = validToken(tokenUser);
            User currentUser = user(41L, 2L, true);
            currentUser.setRoles(Set.of("ROLE_ADMIN"));
            currentUser.setTokenVersion(2L);
            when(users.findByIdAndAccountEnabledTrue(41L)).thenReturn(Optional.of(currentUser));
            String authorization = "Bearer " + token;

            mvc.perform(post("/protected")
                    .header(HttpHeaders.AUTHORIZATION, authorization))
                .andExpect(status().isOk());
            mvc.perform(put("/api/v1/admin/test")
                    .header(HttpHeaders.AUTHORIZATION, authorization))
                .andExpect(status().isOk());
            mvc.perform(delete("/api/v1/users/41")
                    .header(HttpHeaders.AUTHORIZATION, authorization))
                .andExpect(status().isOk());
            }

    @Test
    void malformedOrBlankBearerCredentialIsRejected() throws Exception {
        assertBearerUnauthorized("Basic credentials");
        assertBearerUnauthorized("Bearer ");
        assertBearerUnauthorized("Bearer token extra");
        assertBearerUnauthorized("Bearer not-a-valid-jwt");
    }

    @Test
    void expiredBearerTokenIsRejected() throws Exception {
        properties.setJwtLifetime(Duration.ofSeconds(-1));
        String token = jwt.generate(user(41L, 0L, true));
        properties.setJwtLifetime(Duration.ofMinutes(15));

        assertBearerUnauthorized("Bearer " + token);
    }

    @Test
    void sidlessLegacyTokenIsRejectedForForcedRelogin() throws Exception {
        User user = user(41L, 2L, true);
        String token = jwt.generate(user);
        when(users.findByIdAndAccountEnabledTrue(41L)).thenReturn(Optional.of(user));

        mvc.perform(get("/protected").header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/protected").cookie(new Cookie("betauth", token)))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.code").value("AUTHENTICATION_REQUIRED"));
    }

    @Test
    void absentOrExpiredPersistedSessionRejectsOtherwiseValidToken() throws Exception {
        User user = user(41L, 2L, true);
        UUID sid = UUID.randomUUID();
        String token = jwt.generate(user, sid, Instant.now().plus(Duration.ofMinutes(15)));
        when(sessions.isSessionValid(sid, 41L)).thenReturn(false);

        mvc.perform(get("/protected").cookie(new Cookie("betauth", token)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void bearerTokenVersionChangeInvalidatesExistingToken() throws Exception {
        User original = user(41L, 2L, true);
        String token = validToken(original);
        User changed = user(41L, 3L, true);
        when(users.findByIdAndAccountEnabledTrue(41L)).thenReturn(Optional.of(changed));

        assertBearerUnauthorized("Bearer " + token);
    }

    @Test
    void disabledUserCannotAuthenticateWithBearerToken() throws Exception {
        String token = validToken(user(41L, 0L, true));
        when(users.findByIdAndAccountEnabledTrue(41L)).thenReturn(Optional.empty());

        assertBearerUnauthorized("Bearer " + token);
    }

    @Test
    void invalidBearerDoesNotFallBackToValidCookie() throws Exception {
        User user = user(41L, 2L, true);
        String cookieToken = validToken(user);
        when(users.findByIdAndAccountEnabledTrue(41L)).thenReturn(Optional.of(user));

        mvc.perform(get("/protected")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer not-a-valid-jwt")
                        .cookie(new Cookie("betauth", cookieToken)))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE,
                        "Bearer error=\"invalid_token\""));
    }

    @Test
    void tokenVersionChangeInvalidatesExistingToken() throws Exception {
        User original = user(41L, 2L, true);
        String token = validToken(original);
        User changed = user(41L, 3L, true);
        when(users.findByIdAndAccountEnabledTrue(41L)).thenReturn(Optional.of(changed));

        mvc.perform(get("/protected").cookie(new Cookie("betauth", token)))
            .andExpect(status().isUnauthorized())
            .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
            .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
            .andExpect(jsonPath("$.status").value(401))
            .andExpect(jsonPath("$.code").value("AUTHENTICATION_REQUIRED"));
    }

    @Test
    void expiredTokenReturnsStructuredUnauthorizedResponse() throws Exception {
        properties.setJwtLifetime(Duration.ofSeconds(-1));
        String token = jwt.generate(user(41L, 0L, true));
        properties.setJwtLifetime(Duration.ofMinutes(15));

        assertStructuredUnauthorized(token);
    }

    @Test
    void malformedTokenReturnsStructuredUnauthorizedResponse() throws Exception {
        assertStructuredUnauthorized("not-a-valid-jwt");
    }

    @Test
    void securityStateChangesIncrementTokenVersion() {
        User user = user(41L, 2L, true);

        user.setRoles(Set.of("ROLE_ADMIN"));
        user.setPasswordHash("new-encoded-password");
        user.setAccountEnabled(false);

        assertThat(user.getTokenVersion()).isEqualTo(5L);
        assertThat(user.isEnabled()).isFalse();
    }

    @Test
    void disabledOrDeletedUserCannotAuthenticate() throws Exception {
        String token = validToken(user(41L, 0L, true));
        when(users.findByIdAndAccountEnabledTrue(41L)).thenReturn(Optional.empty());

        mvc.perform(get("/protected").cookie(new Cookie("betauth", token)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void deactivatedUserCannotAuthenticateWithExistingToken() throws Exception {
        User user = user(41L, 2L, true);
        String token = validToken(user);

        user.setAccountEnabled(false);
        user.markDeactivated(Instant.parse("2026-01-01T00:00:00Z"), 7L);
        when(users.findByIdAndAccountEnabledTrue(41L)).thenReturn(Optional.empty());

        mvc.perform(get("/protected").cookie(new Cookie("betauth", token)))
                .andExpect(status().isUnauthorized());
    }

    private void assertStructuredUnauthorized(String token) throws Exception {
        mvc.perform(get("/protected").cookie(new Cookie("betauth", token)))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(jsonPath("$.timestamp").exists())
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.error").value("Unauthorized"))
                .andExpect(jsonPath("$.message").value("Authentication is required"))
                .andExpect(jsonPath("$.code").value("AUTHENTICATION_REQUIRED"));
    }

    private void assertBearerUnauthorized(String authorization) throws Exception {
        mvc.perform(get("/protected").header(HttpHeaders.AUTHORIZATION, authorization))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE,
                        "Bearer error=\"invalid_token\""));
    }

    private String validToken(User user) {
        UUID sid = UUID.randomUUID();
        when(sessions.isSessionValid(sid, user.getId())).thenReturn(true);
        return jwt.generate(user, sid, Instant.now().plus(Duration.ofMinutes(15)));
    }

    private User user(Long id, long tokenVersion, boolean enabled) {
        User user = new User();
        user.setId(id);
        user.setUsername("alice");
        user.setEmail("alice@example.com");
        user.setPasswordHash("encoded-password");
        user.setRoles(Set.of("ROLE_USER"));
        user.setTokenVersion(tokenVersion);
        user.setAccountEnabled(enabled);
        return user;
    }
}

@RestController
class JwtTestController {

    @GetMapping("/protected")
    String protectedRoute() {
        return "ok";
    }

    @PostMapping("/protected")
    String protectedMutation() {
        return "ok";
    }

    @GetMapping("/api/v1/admin/test")
    String administratorRoute() {
        return "ok";
    }

    @PutMapping("/api/v1/admin/test")
    String administratorMutation() {
        return "ok";
    }

    @DeleteMapping("/api/v1/users/41")
    String deactivateUser() {
        return "ok";
    }
}
