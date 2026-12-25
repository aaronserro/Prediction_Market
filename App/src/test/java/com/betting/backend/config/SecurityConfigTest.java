package com.betting.backend.config;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.cookie;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import jakarta.servlet.http.Cookie;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.ContextConfiguration;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.betting.backend.auth.AuthController;
import com.betting.backend.auth.JwtUtil;
import com.betting.backend.auth.session.AuthSessionService;
import com.betting.backend.user.User;
import com.betting.backend.user.UserRepository;

@WebMvcTest(SecurityTestController.class)
@Import({SecurityConfig.class, CorsConfig.class, SecurityProperties.class})
@ContextConfiguration(classes = SecurityTestController.class)
class SecurityConfigTest {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockitoBean
    private UserDetailsService userDetailsService;

    @MockitoBean
    private UserRepository users;

    @MockitoBean
    private JwtUtil jwt;

    @MockitoBean
    private AuthSessionService sessions;

    @Test
    void stateChangingRequestWithoutCsrfTokenIsRejected() throws Exception {
        mvc.perform(post("/auth/login"))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(jsonPath("$.timestamp").exists())
                .andExpect(jsonPath("$.status").value(403))
                .andExpect(jsonPath("$.error").value("Forbidden"))
                .andExpect(jsonPath("$.message").value("Invalid or missing CSRF token"))
                .andExpect(jsonPath("$.code").value("CSRF_INVALID"));
    }

    @Test
    void validCsrfTokenPermitsPublicStateChangingRequest() throws Exception {
        mvc.perform(post("/auth/login").with(csrf()))
                .andExpect(status().isOk());
    }

    @Test
    void bearerModeLoginDoesNotRequireCsrfToken() throws Exception {
        mvc.perform(post("/auth/login")
                        .header(AuthController.AUTH_MODE_HEADER, AuthController.BEARER_AUTH_MODE))
                .andExpect(status().isOk());
    }

    @Test
    void bearerModeSignupDoesNotRequireCsrfToken() throws Exception {
        mvc.perform(post("/auth/signup")
                        .header(AuthController.AUTH_MODE_HEADER, AuthController.BEARER_AUTH_MODE))
                .andExpect(status().isOk());
    }

    @Test
    void accountRecoveryRoutesArePublicButStillRequireCsrfOnWeb() throws Exception {
        for (String path : new String[] {
                "/auth/forgot-password", "/auth/reset-password", "/auth/verify-email"}) {
            mvc.perform(post(path).with(csrf())).andExpect(status().isOk());
            mvc.perform(post(path)).andExpect(status().isForbidden());
        }
        mvc.perform(post("/auth/forgot-password")
                        .header(AuthController.AUTH_MODE_HEADER, AuthController.BEARER_AUTH_MODE))
                .andExpect(status().isOk());
    }

    @Test
    void accountManagementRoutesRequireAuthentication() throws Exception {
        mvc.perform(post("/auth/change-password").with(csrf()))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/auth/resend-verification").with(csrf()))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void cookieAuthenticatedMutationStillRequiresCsrfToken() throws Exception {
        stubAuthenticatedUser("cookie-token");

        mvc.perform(post("/protected-mutation")
                        .cookie(new Cookie("betauth", "cookie-token")))
                .andExpect(status().isForbidden());
    }

    @Test
    void bearerAuthenticatedMutationDoesNotRequireCsrfToken() throws Exception {
        stubAuthenticatedUser("valid-token");

        mvc.perform(post("/protected-mutation")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer valid-token"))
                .andExpect(status().isOk());
    }

            @Test
            void userBearerAuthenticatesRepresentativeGetAndPostRoutes() throws Exception {
            stubAuthenticatedUser("user-token");

            mvc.perform(get("/api/v1/positions/me")
                    .header(HttpHeaders.AUTHORIZATION, "Bearer user-token"))
                .andExpect(status().isOk());
            mvc.perform(get("/api/v1/users/7/wallet")
                    .header(HttpHeaders.AUTHORIZATION, "Bearer user-token"))
                .andExpect(status().isOk());
            mvc.perform(get("/api/v1/ranks/7")
                    .header(HttpHeaders.AUTHORIZATION, "Bearer user-token"))
                .andExpect(status().isOk());
            mvc.perform(post("/api/v1/trades/buy")
                    .header(HttpHeaders.AUTHORIZATION, "Bearer user-token"))
                .andExpect(status().isOk());
            }

            @Test
            void administratorBearerAuthenticatesRepresentativePutAndDeleteRoutes() throws Exception {
            stubAuthenticatedUser("admin-token", Set.of("ROLE_ADMIN"));

            mvc.perform(put("/api/v1/admin/markets/market-id")
                    .header(HttpHeaders.AUTHORIZATION, "Bearer admin-token"))
                .andExpect(status().isOk());
            mvc.perform(delete("/api/v1/users/7")
                    .header(HttpHeaders.AUTHORIZATION, "Bearer admin-token"))
                .andExpect(status().isOk());
            }

            @Test
            void protectedEndpointFamiliesRejectMissingAuthentication() throws Exception {
            mvc.perform(post("/api/v1/trades/buy").with(csrf()))
                .andExpect(status().isUnauthorized());
            mvc.perform(get("/api/v1/positions/me"))
                .andExpect(status().isUnauthorized());
            mvc.perform(get("/api/v1/users/7/wallet"))
                .andExpect(status().isUnauthorized());
            mvc.perform(get("/api/v1/users/7/wallet/fund-requests"))
                .andExpect(status().isUnauthorized());
            mvc.perform(get("/api/v1/ranks/7"))
                .andExpect(status().isUnauthorized());
            mvc.perform(get("/api/v1/users"))
                .andExpect(status().isUnauthorized());
            mvc.perform(get("/api/v1/admin/fund-requests"))
                .andExpect(status().isUnauthorized());
            }

            @Test
            void ordinaryBearerCannotAccessAdministratorRoutes() throws Exception {
            stubAuthenticatedUser("user-token");

            mvc.perform(get("/api/v1/admin/test")
                    .header(HttpHeaders.AUTHORIZATION, "Bearer user-token"))
                .andExpect(status().isForbidden());
            mvc.perform(get("/api/v1/users")
                    .header(HttpHeaders.AUTHORIZATION, "Bearer user-token"))
                .andExpect(status().isForbidden());
            }

            @Test
            void administratorBearerCanAccessAdministratorRoutes() throws Exception {
            stubAuthenticatedUser("admin-token", Set.of("ROLE_ADMIN"));

            mvc.perform(get("/api/v1/admin/test")
                    .header(HttpHeaders.AUTHORIZATION, "Bearer admin-token"))
                .andExpect(status().isOk());
            mvc.perform(get("/api/v1/users")
                    .header(HttpHeaders.AUTHORIZATION, "Bearer admin-token"))
                .andExpect(status().isOk());
            }

    @Test
    void invalidBearerDoesNotFallBackToValidCookieAfterCsrfIsSkipped() throws Exception {
        stubAuthenticatedUser("cookie-token");

        mvc.perform(post("/protected-mutation")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer invalid-token")
                        .cookie(new Cookie("betauth", "cookie-token")))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE,
                        "Bearer error=\"invalid_token\""));
    }

    @Test
    void csrfHandshakeCreatesReadableTokenCookie() throws Exception {
        mvc.perform(get("/auth/csrf"))
                .andExpect(status().isOk())
                .andExpect(cookie().exists("XSRF-TOKEN"));
    }

    @Test
    @DirtiesContext(methodMode = DirtiesContext.MethodMode.BEFORE_METHOD)
    void csrfCookieSurvivesRepeatedCookieAuthenticatedMutations() throws Exception {
        SecurityContextHolder.clearContext();
        stubAuthenticatedUser("cookie-token");

        MvcResult handshake = mvc.perform(get("/auth/csrf"))
                .andExpect(status().isOk())
                .andReturn();
        Cookie csrfCookie = responseCookie(handshake.getResponse(), "XSRF-TOKEN");
        assertNotNull(csrfCookie,
                "CSRF handshake must return the XSRF-TOKEN cookie; Set-Cookie="
                        + handshake.getResponse().getHeaders(HttpHeaders.SET_COOKIE));
        String csrfToken = objectMapper.readTree(handshake.getResponse().getContentAsString())
                .get("token").asText();

        MvcResult firstMutation = mvc.perform(post("/protected-mutation")
                        .cookie(new Cookie("betauth", "cookie-token"), csrfCookie)
                        .header("X-XSRF-TOKEN", csrfToken))
                .andExpect(status().isOk())
                .andReturn();

        Cookie csrfCookieForSecondMutation = cookieAfterResponse(
                csrfCookie, firstMutation.getResponse());
        boolean csrfCookieWasDeleted = csrfCookieForSecondMutation == null;

        var secondMutationRequest = post("/protected-mutation")
                .cookie(new Cookie("betauth", "cookie-token"))
                .header("X-XSRF-TOKEN", csrfToken);
        if (csrfCookieForSecondMutation != null) {
            secondMutationRequest.cookie(csrfCookieForSecondMutation);
        }
        MvcResult secondMutation = mvc.perform(secondMutationRequest)
                .andReturn();

        assertEquals(200, secondMutation.getResponse().getStatus(),
                "Second mutation should retain CSRF state; first response deleted XSRF-TOKEN: "
                        + csrfCookieWasDeleted);
        assertFalse(csrfCookieWasDeleted,
                "First authenticated mutation must not delete the XSRF-TOKEN cookie");
        assertNotNull(cookieAfterResponse(csrfCookieForSecondMutation,
                secondMutation.getResponse()),
            "Second authenticated mutation must not delete the XSRF-TOKEN cookie");
    }

    private static Cookie cookieAfterResponse(Cookie priorCookie,
                                              MockHttpServletResponse response) {
        Cookie responseCookie = responseCookie(response, "XSRF-TOKEN");
        if (responseCookie == null) {
            return priorCookie;
        }
        return responseCookie.getMaxAge() == 0 ? null : responseCookie;
    }

    private static Cookie responseCookie(MockHttpServletResponse response, String name) {
        for (String setCookie : response.getHeaders(HttpHeaders.SET_COOKIE)) {
            String[] attributes = setCookie.split(";");
            String pair = attributes[0].trim();
            int separator = pair.indexOf('=');
            if (separator <= 0 || !name.equals(pair.substring(0, separator))) {
                continue;
            }
            Cookie cookie = new Cookie(name, pair.substring(separator + 1));
            for (int i = 1; i < attributes.length; i++) {
                if ("Max-Age=0".equalsIgnoreCase(attributes[i].trim())) {
                    cookie.setMaxAge(0);
                }
            }
            return cookie;
        }
        return null;
    }

    @Test
    void onlyExplicitAuthenticationRoutesArePublic() throws Exception {
        mvc.perform(get("/auth/me"))
                .andExpect(status().isOk());

        mvc.perform(get("/auth/private"))
            .andExpect(status().isUnauthorized())
            .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
            .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
            .andExpect(jsonPath("$.timestamp").exists())
            .andExpect(jsonPath("$.status").value(401))
            .andExpect(jsonPath("$.error").value("Unauthorized"))
            .andExpect(jsonPath("$.message").value("Authentication is required"))
            .andExpect(jsonPath("$.code").value("AUTHENTICATION_REQUIRED"));
    }

    @Test
    void administratorRoutesRequireAdministratorAuthority() throws Exception {
        mvc.perform(get("/api/v1/admin/test")
                        .with(user("member").roles("USER")))
            .andExpect(status().isForbidden())
            .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
            .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
            .andExpect(jsonPath("$.timestamp").exists())
            .andExpect(jsonPath("$.status").value(403))
            .andExpect(jsonPath("$.error").value("Forbidden"))
            .andExpect(jsonPath("$.message").value("Access denied"))
            .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));

        mvc.perform(get("/api/v1/admin/test")
                        .with(user("admin").roles("ADMIN")))
                .andExpect(status().isOk());
    }

    @Test
    void approvedOriginReceivesCredentialedCorsHeaders() throws Exception {
        mvc.perform(options("/auth/login")
                        .header(HttpHeaders.ORIGIN, "http://localhost:5173")
                .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST")
                .header(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS,
                    "X-Auth-Mode, Authorization, Idempotency-Key"))
                .andExpect(status().isOk())
                .andExpect(header().string(
                        HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, "http://localhost:5173"))
                .andExpect(header().string(
                    HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS, "true"))
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_HEADERS,
                    containsString("X-Auth-Mode")))
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_HEADERS,
                    containsString("Authorization")))
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_HEADERS,
                    containsString("Idempotency-Key")));
    }

    @Test
    void unapprovedOriginReceivesNoCredentialedCorsHeaders() throws Exception {
        mvc.perform(options("/auth/login")
                        .header(HttpHeaders.ORIGIN, "https://evil.example")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST"))
                .andExpect(status().isForbidden())
                .andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS));
    }

    @Test
    void hardenedResponseHeadersArePresent() throws Exception {
        mvc.perform(get("/auth/me").secure(true))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Security-Policy",
                        "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"))
                .andExpect(header().string("X-Frame-Options", "DENY"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("Referrer-Policy", "strict-origin-when-cross-origin"))
                .andExpect(header().exists("Strict-Transport-Security"));
    }

    private User stubAuthenticatedUser(String token) {
        return stubAuthenticatedUser(token, Set.of("ROLE_USER"));
    }

    private User stubAuthenticatedUser(String token, Set<String> roles) {
        UUID sid = UUID.randomUUID();
        User user = new User();
        user.setId(7L);
        user.setUsername("alice");
        user.setEmail("alice@example.com");
        user.setPasswordHash("encoded-password");
        user.setRoles(roles);
        user.setTokenVersion(2L);
        user.setAccountEnabled(true);
        when(jwt.parseAndValidate(token)).thenReturn(new JwtUtil.JwtClaims(
            7L, "alice", 2L, "pryzm-api", "pryzm-web", "jwt-id", null, sid));
        when(sessions.isSessionValid(sid, 7L)).thenReturn(true);
        when(users.findByIdAndAccountEnabledTrue(7L)).thenReturn(Optional.of(user));
        return user;
    }
}

@RestController
@RequestMapping
class SecurityTestController {

    @PostMapping("/auth/login")
    Map<String, String> login() {
        return Map.of("status", "ok");
    }

    @PostMapping("/auth/signup")
    Map<String, String> signup() {
        return Map.of("status", "ok");
    }

    @PostMapping("/auth/forgot-password")
    Map<String, String> forgotPassword() {
        return Map.of("status", "ok");
    }

    @PostMapping("/auth/reset-password")
    Map<String, String> resetPassword() {
        return Map.of("status", "ok");
    }

    @PostMapping("/auth/verify-email")
    Map<String, String> verifyEmail() {
        return Map.of("status", "ok");
    }

    @GetMapping("/auth/me")
    Map<String, String> me() {
        return Map.of("status", "ok");
    }

    @GetMapping("/auth/csrf")
    Map<String, String> csrf(CsrfToken token) {
        return Map.of("token", token.getToken());
    }

    @GetMapping("/auth/private")
    Map<String, String> privateAuthRoute() {
        return Map.of("status", "ok");
    }

    @PostMapping("/protected-mutation")
    Map<String, String> protectedMutation() {
        return Map.of("status", "ok");
    }

    @GetMapping("/api/v1/admin/test")
    Map<String, String> admin() {
        return Map.of("status", "ok");
    }

    @GetMapping("/api/v1/positions/me")
    Map<String, String> positions() {
        return Map.of("status", "ok");
    }

    @GetMapping("/api/v1/users/7/wallet")
    Map<String, String> wallet() {
        return Map.of("status", "ok");
    }

    @GetMapping("/api/v1/users/7/wallet/fund-requests")
    Map<String, String> fundRequests() {
        return Map.of("status", "ok");
    }

    @GetMapping("/api/v1/ranks/7")
    Map<String, String> rank() {
        return Map.of("status", "ok");
    }

    @PostMapping("/api/v1/trades/buy")
    Map<String, String> buy() {
        return Map.of("status", "ok");
    }

    @GetMapping("/api/v1/users")
    Map<String, String> users() {
        return Map.of("status", "ok");
    }

    @GetMapping("/api/v1/admin/fund-requests")
    Map<String, String> adminFundRequests() {
        return Map.of("status", "ok");
    }

    @PutMapping("/api/v1/admin/markets/market-id")
    Map<String, String> updateMarket() {
        return Map.of("status", "ok");
    }

    @DeleteMapping("/api/v1/users/7")
    Map<String, String> deactivateUser() {
        return Map.of("status", "ok");
    }
}
