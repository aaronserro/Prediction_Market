## Purpose

Prepare all 34 active Spring API endpoints for the same mobile Bearer-authentication transport already implemented for login, without creating duplicate mobile routes or changing the Vite webapp’s cookie/CSRF flow. The existing global `JwtAuthenticationFilter` already makes every protected controller Bearer-capable, so this scope adds mobile Bearer signup, proves the complete route/access matrix, and creates typed Expo service wrappers for every public, user, financial, and administrator endpoint. `GET /auth/csrf` remains web-only, mobile logout clears SecureStore and relies on the current 15-minute JWT expiry, and screen-by-screen fixture replacement is intentionally deferred until this API layer is verified.

## Files to Create in Webapp

### App/src/test/java/com/betting/backend/config/ApiEndpointInventoryTest.java

Maintain an executable inventory of all 34 active controller mappings and their mobile access policy so newly added routes cannot silently escape the Bearer-readiness review.

```java
package com.betting.backend.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.web.bind.annotation.RequestMethod;

import com.betting.backend.auth.AuthController;
import com.betting.backend.markets.MarketController;
import com.betting.backend.news.NewsController;
import com.betting.backend.positions.PositionController;
import com.betting.backend.trades.TradeController;
import com.betting.backend.user.UserController;
import com.betting.backend.wallet.Controller.FundRequestAdminController;
import com.betting.backend.wallet.Controller.FundRequestController;
import com.betting.backend.wallet.Controller.WalletController;

class ApiEndpointInventoryTest {
    enum Access { PUBLIC, WEB_CSRF_ONLY, USER_BEARER, ADMIN_BEARER }
    record EndpointSpec(RequestMethod method, String path, Access access) {}

    private static final Set<EndpointSpec> EXPECTED = Set.of(
        // Auth: 5
        endpoint(GET, "/auth/csrf", WEB_CSRF_ONLY),
        endpoint(GET, "/auth/me", PUBLIC),
        endpoint(POST, "/auth/signup", PUBLIC),
        endpoint(POST, "/auth/login", PUBLIC),
        endpoint(POST, "/auth/logout", PUBLIC),

        // Markets/news: 10
        six public market GET mappings,
        endpoint(GET, "/api/v1/news/{category}", PUBLIC),
        three /api/v1/admin/markets mappings with ADMIN_BEARER,

        // User trading/portfolio/wallet/funding: 11
        three trade mappings with USER_BEARER,
        endpoint(GET, "/api/v1/positions/me", USER_BEARER),
        four ordinary wallet mappings with USER_BEARER,
        endpoint(POST, "/api/v1/users/{userId}/wallet/deposit", ADMIN_BEARER),
        two ordinary fund-request mappings with USER_BEARER,

        // Administration: 8
        four /api/v1/users mappings with ADMIN_BEARER,
        four /api/v1/admin/fund-requests mappings with ADMIN_BEARER
    );

    @Test
    void controllerMappingsMatchReviewedMobileAccessInventory() {
        Set<EndpointSpec> discovered = discoverMappings(
            AuthController.class, MarketController.class, NewsController.class,
            PositionController.class, TradeController.class, UserController.class,
            WalletController.class, FundRequestController.class,
            FundRequestAdminController.class);

        assertThat(discovered).hasSize(34).containsExactlyInAnyOrderElementsOf(EXPECTED);
    }
}
```

## Files to Create in Mobile App

### App-frontend/Pryzm-mobile-app/src/types/api.ts

Define TypeScript contracts matching the current Spring DTOs, pagination wrappers, enums, and structured errors for all endpoint groups.

```typescript
export type ApiPage<T> = {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  hasNext: boolean;
};

export type ApiErrorBody = {
  timestamp: string;
  status: number;
  error: string;
  message: string;
  code: string;
};

export type MeResponse = { userId: number | null; username: string | null; roles: string[] };
export type AuthResponse = {
  username: string;
  tokenType?: "Bearer";
  accessToken?: string;
  expiresIn?: number;
};

export type OutcomeResponse = backend OutcomeResponse fields;
export type MarketResponse = backend MarketResponse fields using string UUID/date values;
export type TradeRequest = { marketId: string; outcomeId: string; quantity: number; side: "BUY" | "SELL" };
export type TradeResponse = backend TradeResponse fields;
export type PositionResponse = backend PositionResponse cent-denominated fields;
export type WalletResponse = { walletId: number; balanceCents: number; updatedAt: string };
export type TransactionResponse = backend TransactionResponse fields;
export type TransactionPage = Omit<ApiPage<TransactionResponse>, "totalPages">;
export type FundRequestResponse = backend FundRequestResponse fields;
export type UserResponse = backend UserResponse fields;
export type NewsResponse = { status: string; totalResults: number; articles: Article[] };
export type MarketCreateRequest = backend MarketCreateRequest fields;
export type UpdateMarketRequest = backend UpdateMarketRequest fields;
export type UserCreateRequest = backend UserCreateRequest fields;
```

### App-frontend/Pryzm-mobile-app/src/services/api/idempotency.ts

Generate one caller-owned key per financial/trade action so retries reuse the same key rather than creating duplicate mutations.

```typescript
export function createIdempotencyKey(scope: string): string {
  return `${scope}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function idempotencyHeaders(key: string): HeadersInit {
  return { "Idempotency-Key": key };
}
```

### App-frontend/Pryzm-mobile-app/src/services/api/marketService.ts

Wrap all six public market reads with typed pagination and encoded query parameters.

```typescript
import { apiClient, queryString } from "./client";
import type { ApiPage, MarketResponse } from "../../types/api";

export const marketService = {
  list: (filters: { page?: number; size?: number; status?: string; category?: string } = {}) =>
    apiClient.get<ApiPage<MarketResponse>>(`/api/v1/markets${queryString(filters)}`, { auth: "optional" }),
  get: (id: string) => apiClient.get<MarketResponse>(`/api/v1/markets/${id}`, { auth: "optional" }),
  byStatus: (status: string, page = 0, size = 20) =>
    apiClient.get<ApiPage<MarketResponse>>(`/api/v1/markets/status/${encodeURIComponent(status)}${queryString({ page, size })}`, { auth: "optional" }),
  byCategory: (category: string, page = 0, size = 20) =>
    apiClient.get<ApiPage<MarketResponse>>(`/api/v1/markets/category/${encodeURIComponent(category)}${queryString({ page, size })}`, { auth: "optional" }),
  price: (marketId: string, outcomeId: string) =>
    apiClient.get<number>(`/api/v1/markets/${marketId}/outcomes/${outcomeId}/price`, { auth: "optional" }),
  quote: (marketId: string, outcomeId: string, quantity: number) =>
    apiClient.get<number>(`/api/v1/markets/${marketId}/outcomes/${outcomeId}/quote${queryString({ quantity })}`, { auth: "optional" }),
};
```

### App-frontend/Pryzm-mobile-app/src/services/api/newsService.ts

Wrap the public category news endpoint with its existing response contract.

```typescript
import { apiClient } from "./client";
import type { NewsResponse } from "../../types/api";

export const newsService = {
  byCategory: (category: string) =>
    apiClient.get<NewsResponse>(`/api/v1/news/${encodeURIComponent(category)}`, { auth: "optional" }),
};
```

### App-frontend/Pryzm-mobile-app/src/services/api/tradeService.ts

Wrap buy, sell, and market trade history, requiring Bearer auth and explicit idempotency keys on mutations.

```typescript
import { apiClient, queryString } from "./client";
import { idempotencyHeaders } from "./idempotency";
import type { ApiPage, TradeRequest, TradeResponse } from "../../types/api";

export const tradeService = {
  buy: (request: TradeRequest, key: string) =>
    apiClient.post<TradeResponse>("/api/v1/trades/buy", request, {
      auth: "required", headers: idempotencyHeaders(key),
    }),
  sell: (request: TradeRequest, key: string) =>
    apiClient.post<TradeResponse>("/api/v1/trades/sell", request, {
      auth: "required", headers: idempotencyHeaders(key),
    }),
  byMarket: (marketId: string, page = 0, size = 20) =>
    apiClient.get<ApiPage<TradeResponse>>(`/api/v1/trades/${marketId}${queryString({ page, size })}`, { auth: "required" }),
};
```

### App-frontend/Pryzm-mobile-app/src/services/api/portfolioService.ts

Wrap the authenticated current-user positions endpoint.

```typescript
import { apiClient, queryString } from "./client";
import type { ApiPage, PositionResponse } from "../../types/api";

export const portfolioService = {
  mine: (page = 0, size = 20) =>
    apiClient.get<ApiPage<PositionResponse>>(`/api/v1/positions/me${queryString({ page, size })}`, { auth: "required" }),
};
```

### App-frontend/Pryzm-mobile-app/src/services/api/walletService.ts

Wrap all seven ordinary-user wallet and fund-request endpoints, preserving ownership paths, cent units, pagination, and idempotency headers.

```typescript
import { apiClient, queryString } from "./client";
import { idempotencyHeaders } from "./idempotency";
import type { ApiPage, FundRequestResponse, TransactionPage, TransactionResponse, TransferResponse, WalletResponse } from "../../types/api";

export const walletService = {
  get: (userId: number) => apiClient.get<WalletResponse>(`/api/v1/users/${userId}/wallet`, { auth: "required" }),
  transactions: (userId: number, page = 0, size = 20) =>
    apiClient.get<TransactionPage>(`/api/v1/users/${userId}/wallet/transactions${queryString({ page, size })}`, { auth: "required" }),
  withdraw: (userId: number, body: { amountCents: number; refId?: string }, key: string) =>
    apiClient.post<TransactionResponse>(`/api/v1/users/${userId}/wallet/withdraw`, body, { auth: "required", headers: idempotencyHeaders(key) }),
  transfer: (fromId: number, toId: number, body: { amountCents: number; refId?: string }, key: string) =>
    apiClient.post<TransferResponse>(`/api/v1/users/${fromId}/wallet/transfer/${toId}`, body, { auth: "required", headers: idempotencyHeaders(key) }),
  createFundRequest: (userId: number, body: { amountCents: number; reason: string }, key: string) =>
    apiClient.post<FundRequestResponse>(`/api/v1/users/${userId}/wallet/fund-requests`, body, { auth: "required", headers: idempotencyHeaders(key) }),
  fundRequests: (userId: number, page = 0, size = 20) =>
    apiClient.get<ApiPage<FundRequestResponse>>(`/api/v1/users/${userId}/wallet/fund-requests${queryString({ page, size })}`, { auth: "required" }),
};
```

### App-frontend/Pryzm-mobile-app/src/services/api/adminService.ts

Wrap all 12 administrator endpoints while relying on server-side `ROLE_ADMIN` authorization from the current database authorities.

```typescript
import { apiClient, queryString } from "./client";
import { idempotencyHeaders } from "./idempotency";
import type { ApiPage, FundRequestResponse, MarketCreateRequest, MarketResponse, TransactionResponse, UpdateMarketRequest, UserCreateRequest, UserResponse } from "../../types/api";

export const adminService = {
  createMarket: (body: MarketCreateRequest) => apiClient.post<MarketResponse>("/api/v1/admin/markets", body, { auth: "required" }),
  updateMarket: (marketId: string, body: UpdateMarketRequest) => apiClient.put<MarketResponse>(`/api/v1/admin/markets/${marketId}`, body, { auth: "required" }),
  resolveMarket: (marketId: string, winningOutcomeId: string) => apiClient.post<void>(`/api/v1/admin/markets/${marketId}/resolve${queryString({ winningOutcomeId })}`, undefined, { auth: "required" }),
  createUser: (body: UserCreateRequest) => apiClient.post<UserResponse>("/api/v1/users", body, { auth: "required" }),
  users: (filters = {}) => apiClient.get<ApiPage<UserResponse>>(`/api/v1/users${queryString(filters)}`, { auth: "required" }),
  user: (userId: number) => apiClient.get<UserResponse>(`/api/v1/users/${userId}`, { auth: "required" }),
  deactivateUser: (userId: number) => apiClient.delete<void>(`/api/v1/users/${userId}`, { auth: "required" }),
  deposit: (userId: number, body: { amountCents: number; refId?: string }, key: string) => apiClient.post<TransactionResponse>(`/api/v1/users/${userId}/wallet/deposit`, body, { auth: "required", headers: idempotencyHeaders(key) }),
  fundRequests: (filters = {}) => apiClient.get<ApiPage<FundRequestResponse>>(`/api/v1/admin/fund-requests${queryString(filters)}`, { auth: "required" }),
  userFundRequests: (userId: number, page = 0, size = 20) => apiClient.get<ApiPage<FundRequestResponse>>(`/api/v1/admin/users/${userId}/fund-requests/${queryString({ page, size })}`, { auth: "required" }),
  approveFundRequest: (requestId: number) => apiClient.put<FundRequestResponse>(`/api/v1/admin/fund-requests/${requestId}/approve`, undefined, { auth: "required" }),
  rejectFundRequest: (requestId: number) => apiClient.put<FundRequestResponse>(`/api/v1/admin/fund-requests/${requestId}/reject`, undefined, { auth: "required" }),
};
```

## Files to Edit in Webapp

### App/src/main/java/com/betting/backend/auth/AuthController.java

Apply the existing `X-Auth-Mode: bearer` response selection to signup while preserving the browser cookie response and all existing signup controls.

```diff
 @PostMapping("/signup")
 public ResponseEntity<?> signup(SignupRequest req, HttpServletRequest request) {
   rateLimiter.checkSignup(request.getRemoteAddr());
+  boolean bearerMode = requireSupportedAuthMode(request);
   User user = signupService.signup(req);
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
```

### App/src/main/java/com/betting/backend/config/SecurityConfig.java

Generalize the explicit mobile-auth CSRF matcher to cover Bearer-mode signup as well as login; all requests carrying `Authorization: Bearer` continue through the global filter and remain CSRF-exempt.

```diff
-RequestMatcher mobileLogin = request ->
+RequestMatcher mobileAuth = request ->
   HttpMethod.POST.matches(request.getMethod())
-    && "/auth/login".equals(request.getRequestURI())
+    && Set.of("/auth/login", "/auth/signup").contains(request.getRequestURI())
     && AuthController.BEARER_AUTH_MODE.equalsIgnoreCase(
       request.getHeader(AuthController.AUTH_MODE_HEADER));

 http.csrf(csrf -> csrf
   .csrfTokenRepository(csrfRepository)
-  .ignoringRequestMatchers(mobileLogin, bearerRequest));
+  .ignoringRequestMatchers(mobileAuth, bearerRequest));

 // Keep the existing policy matrix:
 // public: auth handshake, market GET, news GET
 // ROLE_ADMIN: /api/v1/admin/**, /api/v1/users/**, direct deposit
 // authenticated: trades, positions, ordinary wallet/fund-request routes
```

### App/src/test/java/com/betting/backend/auth/AuthControllerRateLimitTest.java

Verify Bearer signup returns the JWT in JSON without weakening cookie signup, rate limiting, or wallet-credit protections.

```diff
+@Test
+void successfulBearerSignupReturnsTokenWithoutCookie() {
+  when(request.getHeader(AuthController.AUTH_MODE_HEADER)).thenReturn("bearer");
+  when(signupService.signup(body)).thenReturn(user);
+  when(jwt.generate(user)).thenReturn("token");
+
+  ResponseEntity<?> response = controller.signup(body, request);
+
+  assertThat(response.getBody()).isEqualTo(
+      AuthResponse.bearer("alice", "token", configuredLifetime));
+  assertThat(response.getHeaders()).doesNotContainKey(HttpHeaders.SET_COOKIE);
+  assertThat(response.getHeaders().getCacheControl()).isEqualTo("no-store");
+}
+
+retain web-cookie signup, blocked signup, and Redis-outage assertions
```

### App/src/test/java/com/betting/backend/config/SecurityConfigTest.java

Exercise Bearer-mode signup and representative GET/POST/PUT/DELETE routes for public, user, owner-sensitive, administrator, and CSRF-cookie policy classes.

```diff
+@Test bearerModeSignupDoesNotRequireCsrfToken():
+  POST /auth/signup with X-Auth-Mode: bearer -> 200
+
+@ParameterizedTest protectedRoutesAcceptValidBearer(Method, path):
+  GET /api/v1/positions/me
+  GET /api/v1/users/7/wallet
+  POST /api/v1/trades/buy
+  PUT representative protected mutation
+  DELETE representative protected mutation
+  expect request reaches test controller without CSRF rejection
+
+@Test ordinaryBearerCannotAccessAdminRoute(): expect 403
+@Test administratorBearerCanAccessAdminRoute(): expect controller response
+@Test noCredentialCannotAccessEachProtectedPolicyClass(): expect 401
+
 retain cookie mutation -> 403 without CSRF
 retain invalid Bearer plus valid cookie -> 401 without fallback
 retain CORS preflight for Authorization, X-Auth-Mode, and Idempotency-Key
```

### App/src/test/java/com/betting/backend/auth/JwtSecurityTest.java

Extend transport tests across HTTP methods and assert that disabled users, changed token versions, malformed headers, and database authority changes behave identically for every endpoint family.

```diff
+@ParameterizedTest
+@MethodSource("bearerProtectedRequests")
+void validBearerAuthenticatesAcrossSupportedMethods(RequestBuilder request) {
+  enabled current-version user in database;
+  request.header(Authorization, "Bearer " + token);
+  expect controller response rather than 401/403 CSRF;
+}
+
+@Test changedRoleIsAppliedToAdminEndpointWithoutReissuingToken()
+@Test removedRoleImmediatelyForbidsAdminEndpoint()
+@Test disabledUserBearerFailsBeforeControllerExecution()
+@Test changedTokenVersionFailsBeforeControllerExecution()
+
 retain Authorization-before-cookie precedence and invalid-token WWW-Authenticate assertions
```

## Files to Edit in Mobile App

### App-frontend/Pryzm-mobile-app/src/constants/config.ts

Replace the hardcoded production host with an Expo public environment override while retaining production as the fallback.

```diff
-export const API_BASE_URL = "https://api.pryzm.ca";
+const configuredApiUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
+export const API_BASE_URL = (configuredApiUrl || "https://api.pryzm.ca").replace(/\/$/, "");
```

### App-frontend/Pryzm-mobile-app/src/services/api/client.ts

Turn the current untyped fetch helper into the shared transport for every endpoint, with explicit auth policy, generic return types, no stale token on login/signup, idempotency-header support, empty-body handling, and structured error propagation.

```diff
+import { clearToken, getToken } from "../storage/authStorage";
+import type { ApiErrorBody } from "../../types/api";
+
+export type AuthPolicy = "none" | "optional" | "required";
+export type RequestOptions = Omit<RequestInit, "headers"> & {
+  auth?: AuthPolicy;
+  headers?: HeadersInit;
+};
+
-export async function request(endpoint: string, options: RequestInit = {}) {
+export async function request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
+  const auth = options.auth ?? "required";
   const token = await getToken();
+  if (auth === "required" && !token) throw new ApiError(401, "Authentication is required", "AUTHENTICATION_REQUIRED");
   const headers = {
     "Content-Type": "application/json",
-    ...(token ? { Authorization: `Bearer ${token}` } : {}),
+    ...(auth !== "none" && token ? { Authorization: `Bearer ${token}` } : {}),
     ...options.headers,
   };
   const response = await fetch(`${API_BASE_URL}${endpoint}`, { ...options, headers });
+  const data = response.status === 204 ? undefined : await parseBody(response);
   if (!response.ok) {
+    if (response.status === 401 && auth !== "none") await clearToken();
+    throw ApiError.from(response.status, data as ApiErrorBody);
   }
-  return data;
+  return data as T;
 }
+
+export function queryString(values: Record<string, unknown>): string {
+  encode defined values with encodeURIComponent and return "?" + pairs or "";
+}

 export const apiClient = {
-  get: (endpoint: string) => request(endpoint, { method: "GET" }),
-  post: (endpoint: string, body?: unknown, headers: HeadersInit = {}) => ...,
-  put: (endpoint: string, body?: any) => ...,
-  delete: (endpoint: string) => ...,
+  get: <T>(endpoint: string, options?: RequestOptions) => request<T>(endpoint, { ...options, method: "GET" }),
+  post: <T>(endpoint: string, body?: unknown, options?: RequestOptions) => request<T>(endpoint, { ...options, method: "POST", body: body === undefined ? undefined : JSON.stringify(body) }),
+  put: <T>(endpoint: string, body?: unknown, options?: RequestOptions) => request<T>(endpoint, { ...options, method: "PUT", body: body === undefined ? undefined : JSON.stringify(body) }),
+  delete: <T>(endpoint: string, options?: RequestOptions) => request<T>(endpoint, { ...options, method: "DELETE" }),
 };
```

### App-frontend/Pryzm-mobile-app/src/features/auth/authService.ts

Expand the existing login service to cover mobile signup, `/auth/me`, and client-side logout, explicitly suppressing stale credentials during login/signup.

```diff
-import { saveToken } from "../../services/storage/authStorage";
+import { clearToken, saveToken } from "../../services/storage/authStorage";
+import type { AuthResponse, MeResponse } from "../../types/api";

 export async function login(credentials: LoginRequest) {
-  const data = await apiClient.post("/auth/login", credentials, {
-    "X-Auth-Mode": "bearer",
+  const data = await apiClient.post<AuthResponse>("/auth/login", credentials, {
+    auth: "none",
+    headers: { "X-Auth-Mode": "bearer" },
   });
   validate Bearer response and save accessToken;
   return data;
 }
+
+export async function signup(request: { username: string; password: string; email: string }) {
+  const data = await apiClient.post<AuthResponse>("/auth/signup", request, {
+    auth: "none", headers: { "X-Auth-Mode": "bearer" },
+  });
+  validate Bearer response and save accessToken;
+  return data;
+}
+
+export const getCurrentUser = () =>
+  apiClient.get<MeResponse>("/auth/me", { auth: "required" });
+
+export async function logout() {
+  try { await apiClient.post<void>("/auth/logout", undefined, { auth: "required" }); }
+  finally { await clearToken(); }
+}
```

### App-frontend/Pryzm-mobile-app/app/signup.tsx

Replace the fixture-only navigation with `authService.signup()`, enforce the backend’s 10-character password minimum, display structured API errors, and continue through the existing onboarding route after token persistence.

```diff
+import { signup } from "../src/features/auth/authService";

-const doSignup = () => {
+const doSignup = async () => {
   validate username and email;
-  validate password length >= 8;
+  validate password length >= 10;
+  setSubmitting(true);
+  try {
+    await signup({ username: su.trim(), email: se.trim(), password: sp });
+    router.replace("/onboarding");
+  } catch (error) {
+    setErr(toApiMessage(error));
+  } finally {
+    setSubmitting(false);
+  }
 };
```

## Implementation Sequence

### Backend Endpoint Contract

Make the one existing API surface explicitly mobile-ready without duplicating business routes.

1. Create `App/src/test/java/com/betting/backend/config/ApiEndpointInventoryTest.java` with the exact 34 active method/path mappings from all nine controllers.
2. Classify every inventory entry as `PUBLIC`, `WEB_CSRF_ONLY`, `USER_BEARER`, or `ADMIN_BEARER` and fail when an unreviewed mapping appears.
3. Edit `App/src/main/java/com/betting/backend/auth/AuthController.java` so `POST /auth/signup` uses the existing `X-Auth-Mode` selector and `AuthResponse.bearer()` factory.
4. Preserve the current HttpOnly-cookie signup response when the selector is absent and apply `Cache-Control: no-store` to both success variants.
5. Edit `App/src/main/java/com/betting/backend/config/SecurityConfig.java` to exempt only explicit Bearer-mode login/signup and requests carrying a Bearer scheme from CSRF.
6. Retain the existing Authorization-first token resolution, no cookie fallback after invalid Bearer input, account-enabled lookup, token-version check, and current-database-authority loading.
7. Retain the current authorization and ownership split for public market/news reads, ordinary user operations, direct deposit, user administration, and `/api/v1/admin/**`.

### Backend Bearer Verification

Prove that the global transport works consistently for every endpoint policy and supported HTTP method.

1. Edit `App/src/test/java/com/betting/backend/auth/AuthControllerRateLimitTest.java` with Bearer signup, no-cookie, no-store, and unchanged web-signup cases.
2. Retain signup rate-limit and disabled-bonus tests so mobile transport selection cannot bypass abuse or financial controls.
3. Edit `App/src/test/java/com/betting/backend/config/SecurityConfigTest.java` with Bearer-mode signup and representative authenticated GET, POST, PUT, and DELETE requests without CSRF.
4. Add ordinary-user versus administrator Bearer assertions for the admin route families in `SecurityConfigTest.java`.
5. Add unauthenticated rejection assertions for trades, positions, wallet, fund-request, user-management, and administrator policy classes.
6. Edit `App/src/test/java/com/betting/backend/auth/JwtSecurityTest.java` with method-independent Bearer authentication and immediate role-removal/role-addition cases.
7. Retain invalid, expired, disabled-account, changed-version, malformed-header, and invalid-Bearer-plus-valid-cookie tests, then run focused and full Maven suites.

### Mobile Transport Foundation

Establish one safe, typed transport used by all mobile endpoint wrappers.

1. Create `App-frontend/Pryzm-mobile-app/src/types/api.ts` from the actual Spring response/request DTO field names, cent units, UUID strings, ISO timestamps, and `PageResponse<T>` shape.
2. Edit `App-frontend/Pryzm-mobile-app/src/constants/config.ts` to read `EXPO_PUBLIC_API_URL` with the current production URL as fallback.
3. Edit `App-frontend/Pryzm-mobile-app/src/services/api/client.ts` with generic methods, explicit `none`/`optional`/`required` auth policy, and correct parsing for JSON, text, and `204` responses.
4. Ensure `auth: "none"` never attaches a stale SecureStore token to login or signup, while required requests fail locally when no token exists.
5. Clear SecureStore after authenticated `401` responses and preserve backend `status`, `message`, `code`, and payload in a typed `ApiError`.
6. Add encoded query construction and caller-supplied header merging so pagination, filters, `Authorization`, and `Idempotency-Key` coexist.
7. Create `App-frontend/Pryzm-mobile-app/src/services/api/idempotency.ts` and require callers to retain one generated key across retries of the same mutation.

### Mobile Public and User API Layer

Expose every non-administrator endpoint through typed services without yet rewriting fixture-backed screens.

1. Create `App-frontend/Pryzm-mobile-app/src/services/api/marketService.ts` for all six public market list/detail/status/category/price/quote routes.
2. Create `App-frontend/Pryzm-mobile-app/src/services/api/newsService.ts` for the public category news route.
3. Create `App-frontend/Pryzm-mobile-app/src/services/api/tradeService.ts` for buy, sell, and authenticated market trade history, including caller-owned idempotency keys.
4. Create `App-frontend/Pryzm-mobile-app/src/services/api/portfolioService.ts` for paginated `/api/v1/positions/me` access.
5. Create `App-frontend/Pryzm-mobile-app/src/services/api/walletService.ts` for wallet balance, transactions, withdraw, transfer, fund-request creation, and fund-request history.
6. Keep `{userId}` ownership explicit by obtaining the signed-in ID from `/auth/me`; never trust a fixture user ID or permit callers to infer another user’s wallet.
7. Use `auth: "optional"` only for public market/news endpoints and `auth: "required"` for trades, positions, wallets, and fund requests.
8. Preserve backend page bounds, cent-denominated amounts, `Cache-Control` semantics, and `Idempotency-Key` response/error details in service return values.

### Mobile Authentication and Signup

Complete the remaining authentication endpoint contracts around the already-working Bearer login.

1. Edit `App-frontend/Pryzm-mobile-app/src/features/auth/authService.ts` so login uses `auth: "none"` and cannot send a stale stored credential.
2. Add Bearer-mode signup through the same `X-Auth-Mode: bearer` selector and validate `tokenType`, `accessToken`, and `expiresIn` before saving.
3. Add `getCurrentUser()` for `/auth/me` so the mobile session obtains `userId`, username, and current roles from the server.
4. Add `logout()` that calls the existing endpoint when possible and always clears SecureStore locally; document that server validity ends at the current 15-minute expiry unless `tokenVersion` changes.
5. Edit `App-frontend/Pryzm-mobile-app/app/signup.tsx` to call the real signup service, use the backend’s 10-character minimum, and prevent duplicate submissions.
6. Route successful signup through the existing onboarding flow and render the backend’s structured validation/conflict message on failure.
7. Leave `GET /auth/csrf` unused on native mobile and unchanged for the Vite cookie client.

### Mobile Administrator API Layer

Expose every administrator route to the mobile codebase without adding an administrator UI in this scope.

1. Create `App-frontend/Pryzm-mobile-app/src/services/api/adminService.ts` with create, update, and resolve operations for markets.
2. Add create, list/filter, detail, and deactivate operations for `/api/v1/users`.
3. Add the direct wallet deposit operation with a caller-owned `Idempotency-Key`.
4. Add all fund-request list, per-user list, approve, and reject operations with typed pagination and statuses.
5. Require Bearer auth for every method and rely on backend `ROLE_ADMIN` checks rather than hiding methods based only on client state.
6. Surface `401`, `403`, `409`, `429`, and `503` distinctly so a future administrator UI can react without changing the transport layer.

### Mobile Contract Validation

Verify the complete service layer before replacing fixtures in feature screens.

1. Run TypeScript checking and Expo lint for the edited client, auth service, signup screen, shared contracts, and every new API service.
2. Start Expo with `EXPO_PUBLIC_FIXTURE_DATA=false` and `EXPO_PUBLIC_API_URL` pointed at the reachable local or Render backend.
3. Verify login, signup, `/auth/me`, and logout with no cookies or CSRF headers, including a stale-token re-login case.
4. Smoke-test all public reads, authenticated reads, and one idempotent mutation from each trade, wallet, and fund-request family using an ordinary Bearer token.
5. Smoke-test all 12 administrator wrappers with an administrator token and confirm the same calls return `403` for an ordinary token.
6. Verify expired/invalid tokens clear the mobile session, invalid Bearer never falls back to cookies, and duplicate mutation retries reuse one idempotency key.
7. Record any DTO mismatch before wiring `AppStore.tsx`, market, portfolio, wallet, news, or future administrator screens; screen migration remains a separate implementation phase.
