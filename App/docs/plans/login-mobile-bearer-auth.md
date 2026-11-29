## Purpose

Extend the existing `POST /auth/login` endpoint so the Vite webapp keeps its HttpOnly-cookie response while the Expo mobile app can request the same JWT as a Bearer token by sending `X-Auth-Mode: bearer`. The Spring API will then authenticate existing protected endpoints from either `Authorization: Bearer <token>` or the current `betauth` cookie, without duplicating login or business endpoints. This POC keeps the current JWT claims, `pryzm-web` audience, 15-minute lifetime, MFA, rate limiting, and client-side mobile logout; refresh tokens and mobile signup remain out of scope.

## Files to Create in Webapp

None.

## Files to Create in Mobile App

None.

## Files to Edit in Webapp

### App/src/main/java/com/betting/backend/auth/dto/AuthResponse.java

Extend the existing response record with nullable Bearer-token fields while preserving the webapp’s username-only JSON contract.

```java
@JsonInclude(JsonInclude.Include.NON_NULL)
public record AuthResponse(
    String username,
    String tokenType,
    String accessToken,
    Long expiresIn
) {
    public AuthResponse(String username) {
        this(username, null, null, null);
    }

    public static AuthResponse bearer(String username, String token, Duration lifetime) {
        return new AuthResponse(username, "Bearer", token, lifetime.toSeconds());
    }
}
```

### App/src/main/java/com/betting/backend/auth/AuthController.java

Add explicit response-mode selection to the existing `login()` method without changing its authentication, MFA, rate-limit, or audit sequence.

```diff
+public static final String AUTH_MODE_HEADER = "X-Auth-Mode";
+public static final String BEARER_AUTH_MODE = "bearer";

 public ResponseEntity<?> login(LoginRequest req, HttpServletRequest request) {
   rateLimiter.checkLogin(request.getRemoteAddr(), req.username());
+  boolean bearerMode = requireSupportedAuthMode(request);
   authenticate username/password
   require and verify administrator MFA when applicable
   clear login failures
   String token = jwt.generate(user);

+  if (bearerMode) {
+    return ResponseEntity.ok()
+      .cacheControl(CacheControl.noStore())
+      .body(AuthResponse.bearer(
+          user.getUsername(), token, securityProperties.getJwtLifetime()));
+  }

   return ResponseEntity.ok()
+    .cacheControl(CacheControl.noStore())
     .header(HttpHeaders.SET_COOKIE, authCookie(token).toString())
     .body(new AuthResponse(user.getUsername()));
 }

+private boolean requireSupportedAuthMode(HttpServletRequest request) {
+  String mode = request.getHeader(AUTH_MODE_HEADER);
+  if (mode == null || mode.isBlank()) return false;
+  if (BEARER_AUTH_MODE.equalsIgnoreCase(mode.trim())) return true;
+  throw new IllegalArgumentException("Unsupported X-Auth-Mode");
+}
```

### App/src/main/java/com/betting/backend/config/SecurityConfig.java

Replace the cookie-only filter with a unified cookie/Bearer resolver, reject invalid Bearer credentials without cookie fallback, and skip CSRF only for explicit Bearer transport.

```diff
 CookieCsrfTokenRepository csrfRepository = existing cookie repository
+RequestMatcher mobileLogin = request ->
+    HttpMethod.POST.matches(request.getMethod())
+    && "/auth/login".equals(request.getRequestURI())
+    && AuthController.BEARER_AUTH_MODE.equalsIgnoreCase(
+        request.getHeader(AuthController.AUTH_MODE_HEADER));
+RequestMatcher bearerRequest = request -> hasBearerScheme(request.getHeader(HttpHeaders.AUTHORIZATION));

 http
-  .csrf(csrf -> csrf.csrfTokenRepository(csrfRepository))
+  .csrf(csrf -> csrf
+      .csrfTokenRepository(csrfRepository)
+      .ignoringRequestMatchers(mobileLogin, bearerRequest))
   ...
-  .addFilterBefore(new JwtCookieFilter(jwtUtil, users, properties.getCookieName()), ...)
+  .addFilterBefore(new JwtAuthenticationFilter(jwtUtil, users, properties.getCookieName()), ...)

-static class JwtCookieFilter extends OncePerRequestFilter {
+static class JwtAuthenticationFilter extends OncePerRequestFilter {
+  enum TokenTransport { BEARER, COOKIE }
+  record ResolvedToken(String value, TokenTransport transport) {}

+  private ResolvedToken resolveToken(HttpServletRequest request) {
+    String authorization = request.getHeader(HttpHeaders.AUTHORIZATION);
+    if (authorization != null) {
+      require valid case-insensitive Bearer scheme and one nonblank credential
+      return new ResolvedToken(credential, TokenTransport.BEARER);
+    }
+    find configured betauth cookie
+    return cookie token or null;
+  }

   protected void doFilterInternal(request, response, chain) {
+    ResolvedToken resolved;
+    try {
+      resolved = resolveToken(request);
+      if (resolved != null && security context is empty) {
+        JwtClaims claims = jwt.parseAndValidate(resolved.value());
+        UserDetails user = users.findByIdAndAccountEnabledTrue(claims.userId())
+            .filter(candidate -> candidate.getTokenVersion() == claims.tokenVersion())
+            .orElseThrow(...);
+        set UsernamePasswordAuthenticationToken with current authorities;
+      }
+    } catch (Exception invalidToken) {
+      if (request contained an Authorization header) {
+        SecurityContextHolder.clearContext();
+        response.setStatus(HttpStatus.UNAUTHORIZED.value());
+        response.setHeader(HttpHeaders.WWW_AUTHENTICATE,
+            "Bearer error=\"invalid_token\"");
+        return;
+      }
+      // Preserve current behavior for stale/invalid cookies: continue anonymously.
+    }
     chain.doFilter(request, response);
   }
 }
```

### App/src/main/java/com/betting/backend/config/CorsConfig.java

Allow the login transport selector during Expo Web or browser-based mobile-beta preflight while retaining the existing credential and origin policy.

```diff
 config.setAllowedHeaders(List.of(
     "Authorization",
     "Content-Type",
     "Accept",
     "X-Requested-With",
     "X-XSRF-TOKEN",
+    "X-Auth-Mode",
     "Idempotency-Key",
     "X-Request-ID"));
```

### App/src/test/java/com/betting/backend/auth/AuthControllerRateLimitTest.java

Verify that the login response transport changes only token delivery and cannot bypass existing authentication controls.

```diff
+@Test
+void successfulBearerLoginReturnsTokenWithoutCookie() {
+  when(request.getHeader(AuthController.AUTH_MODE_HEADER)).thenReturn("bearer");
+  authenticate ordinary user;
+  when(jwt.generate(user)).thenReturn("token");
+  ResponseEntity<?> response = controller.login(body, request);
+  assert body equals AuthResponse.bearer("alice", "token", configured lifetime);
+  assert Cache-Control is no-store;
+  assert Set-Cookie is absent;
+}

+@Test
+void unsupportedAuthModeDoesNotAuthenticateOrIssueToken() {
+  when(request.getHeader(AuthController.AUTH_MODE_HEADER)).thenReturn("unknown");
+  assert login throws IllegalArgumentException;
+  verify no authentication or JWT generation;
+}

+parameterize/admin bearer test:
+  X-Auth-Mode = bearer
+  requireEnabled(admin)
+  verify(admin, mfaCode)
+  token appears in body only after MFA succeeds

 retain web-cookie, blocked-login, Redis-outage, bad-password, and failed-MFA tests
```

### App/src/test/java/com/betting/backend/auth/JwtSecurityTest.java

Cover Bearer authentication, strict source precedence, and all existing account-revocation guarantees.

```diff
+@Test validBearerTokenAuthenticatesProtectedEndpoint():
+  issue JWT and mock enabled current-version user
+  GET /protected with Authorization: Bearer <token>
+  expect 200

+@Test bearerSchemeIsCaseInsensitive():
+  GET /protected with Authorization: bearer <token>
+  expect 200

+@Test invalidBearerDoesNotFallBackToValidCookie():
+  GET /protected with Authorization: Bearer invalid and valid betauth cookie
+  expect 401 and WWW-Authenticate invalid_token

+@Test malformedOrBlankBearerIsRejected(): expect 401
+@Test expiredBearerIsRejected(): expect 401
+@Test bearerForDisabledOrChangedVersionUserIsRejected(): expect 401

 retain all existing cookie JWT tests
```

### App/src/test/java/com/betting/backend/config/SecurityConfigTest.java

Prove that CSRF remains mandatory for cookie requests but not explicit mobile/Bearer requests, and verify the new preflight header.

```diff
 retain: POST /auth/login without CSRF -> 403
 retain: POST /auth/login with CSRF -> 200

+POST /auth/login with X-Auth-Mode: bearer and no CSRF -> 200
+POST /protected-mutation with cookie/user auth and no CSRF -> 403
+POST /protected-mutation with valid Bearer and no CSRF -> 200
+POST /protected-mutation with invalid Bearer plus valid cookie -> 401

 OPTIONS /auth/login approved-origin preflight:
+  Access-Control-Request-Headers: X-Auth-Mode, Authorization
+  expect Access-Control-Allow-Headers contains both

+@PostMapping("/protected-mutation")
+Map<String, String> protectedMutation() { return Map.of("status", "ok"); }
```

## Files to Edit in Mobile App

### App-frontend/Pryzm-mobile-app/src/services/api/client.ts

Allow login to supply the transport-selection header while preserving automatic Bearer attachment from `expo-secure-store` for subsequent requests.

```diff
-post: (endpoint: string, body?: any) => request(endpoint, {
+post: (endpoint: string, body?: unknown, headers: HeadersInit = {}) => request(endpoint, {
   method: "POST",
   body: JSON.stringify(body),
+  headers,
 })

 request(endpoint, options):
   token = await getToken()
   headers = {
     "Content-Type": "application/json",
     ...(token ? { Authorization: `Bearer ${token}` } : {}),
     ...options.headers,
   }
   fetch API_BASE_URL + endpoint
   preserve backend status/message in thrown error
```

### App-frontend/Pryzm-mobile-app/src/features/auth/authService.ts

Request Bearer delivery from the existing login endpoint, consume the backend’s `accessToken` field, and persist it using the existing secure-storage helper.

```diff
+type LoginResponse = {
+  username: string;
+  tokenType: "Bearer";
+  accessToken: string;
+  expiresIn: number;
+};

-const data = await apiClient.post("/auth/login", { username, password });
-const token = data.token;
+const data = await apiClient.post("/auth/login", { username, password }, {
+  "X-Auth-Mode": "bearer",
+}) as LoginResponse;
+const token = data.accessToken;

 if (!token || data.tokenType !== "Bearer") {
   throw new Error("No token returned from login response");
 }
 await saveToken(token);
 return data;
```

## Implementation Sequence

### Webapp API Login Contract

Keep one login implementation while selecting a secure response transport for web or mobile callers.

1. Expand `App/src/main/java/com/betting/backend/auth/dto/AuthResponse.java` with nullable `tokenType`, `accessToken`, and `expiresIn` fields.
2. Add `@JsonInclude(NON_NULL)` and retain the one-argument constructor so browser JSON remains username-only.
3. Add `AuthResponse.bearer()` to build the mobile response from the existing configured JWT lifetime.
4. Add the `X-Auth-Mode` and `bearer` constants to `App/src/main/java/com/betting/backend/auth/AuthController.java`.
5. Validate the requested mode after the existing login rate-limit check but before password authentication.
6. Return the Bearer response without `Set-Cookie` for mobile mode and preserve the existing HttpOnly cookie response for web mode.
7. Apply `Cache-Control: no-store` to both successful login response variants.

### Webapp API Authentication Transport

Authenticate all existing API routes through one filter while retaining cookie CSRF protection.

1. Rename `JwtCookieFilter` to `JwtAuthenticationFilter` in `App/src/main/java/com/betting/backend/config/SecurityConfig.java`.
2. Add `TokenTransport`, `ResolvedToken`, and `resolveToken()` with Authorization-first precedence and cookie fallback only when Authorization is absent.
3. Reuse `JwtUtil.parseAndValidate()`, enabled-user lookup, `tokenVersion`, and current authorities for both transports.
4. Return `401` plus `WWW-Authenticate` for invalid Bearer credentials, but preserve anonymous continuation for stale cookies.
5. Register the unified filter before `UsernamePasswordAuthenticationFilter`.
6. Add mobile-login and Bearer-request CSRF ignore matchers while leaving all cookie requests under `CookieCsrfTokenRepository`.
7. Add `X-Auth-Mode` to the CORS allowed headers in `App/src/main/java/com/betting/backend/config/CorsConfig.java`.

### Webapp API Verification

Lock down compatibility, revocation, precedence, CSRF, and CORS behavior before connecting mobile login.

1. Add cookie-versus-Bearer response assertions to `App/src/test/java/com/betting/backend/auth/AuthControllerRateLimitTest.java`.
2. Add unsupported-mode and Bearer administrator-MFA cases to `AuthControllerRateLimitTest.java`.
3. Add valid and case-insensitive Bearer authentication cases to `App/src/test/java/com/betting/backend/auth/JwtSecurityTest.java`.
4. Add malformed, expired, disabled-user, and changed-version Bearer rejection cases to `JwtSecurityTest.java`.
5. Add the invalid-Bearer-plus-valid-cookie no-fallback case to `JwtSecurityTest.java`.
6. Add mobile-login, protected-mutation, cookie-CSRF, Bearer-CSRF, and preflight cases to `App/src/test/java/com/betting/backend/config/SecurityConfigTest.java`.
7. Run the three focused test classes, then the complete Maven test suite.

### Mobile Login Wiring

Connect the existing Expo login screen to the enhanced endpoint and persist the returned credential securely.

1. Extend `post()` in `App-frontend/Pryzm-mobile-app/src/services/api/client.ts` to accept caller-provided headers.
2. Preserve the existing header merge order so explicit login headers coexist with JSON content headers and later requests still receive stored Bearer credentials.
3. Define the concrete `LoginResponse` type in `App-frontend/Pryzm-mobile-app/src/features/auth/authService.ts`.
4. Send `X-Auth-Mode: bearer` from `authService.login()` while keeping the existing username/password body.
5. Read `accessToken` instead of the fixture-era `token` response field and verify `tokenType` is `Bearer`.
6. Save the token through the existing `saveToken()` backed by `expo-secure-store`; do not add AsyncStorage or another dependency.
7. Run Expo lint and manually verify login redirects through the existing `app/index.tsx` flow, then verify a protected request receives the stored Authorization header.