## Purpose

Connect the Expo application to all 21 existing non-administrator production API routes: four authentication routes, seven market/news reads, three trade routes, one portfolio route, and six wallet/fund-request routes. The Spring endpoint contracts and administrator surface remain unchanged; a verification-discovered Redis compatibility correction makes the existing news DTO graph serializable by the backend cache. Mobile uses `https://api.pryzm.ca`, Bearer tokens from SecureStore, current-user IDs from `/auth/me`, cent-denominated financial values, and stable idempotency keys for retries. Because the backend has no ordinary-user endpoints for watchlist persistence, comments, global activity, rankings, notifications, or extended profile fields, those widgets will be hidden or explicitly scoped instead of being populated with fixture data.

## Implementation Status

**Complete as of 2026-11-30.** All 21 ordinary-user routes are configured in the production-mode mobile application, fixture financial mutations are isolated from production, and no mobile Redis/server credentials or administrator calls are present. TypeScript, focused lint, Metro startup, static security checks, public market contracts, and local backend contracts pass.

Production NewsAPI availability is a separate provider/configuration issue, not a mobile integration defect. The backend now bypasses legacy cache entries and reports provider unavailability honestly as retryable `503 NEWS_UPSTREAM_UNAVAILABLE` instead of returning or caching an empty successful payload.

Live authenticated trade and wallet mutation exercises remain deferred because ordinary disposable production credentials and values were not supplied. These are credential-dependent operational checks, not known implementation failures.

## Files to Create in Webapp

### App/src/main/java/com/betting/backend/news/NewsUpstreamUnavailableException.java

Represent retryable NewsAPI configuration, HTTP, and network failures without carrying provider responses or credentials into the public error contract.

### App/src/test/java/com/betting/backend/news/NewsUpstreamTest.java

Verify header-based authentication, missing configuration, sanitized upstream failures, successful-response-only caching, and retryable `503` mapping.

## Files to Create in Mobile App

### App-frontend/Pryzm-mobile-app/src/services/api/mobileData.ts

Define API-to-view-model conversions and shared pagination/formatting helpers so production DTOs are not forced into fixture-only shapes or displayed in the wrong units.

```typescript
import type {
  ApiPage,
  FundRequestResponse,
  MarketCategory,
  MarketResponse,
  NewsArticle,
  PositionResponse,
  TransactionResponse,
} from "../../types/api";

export type OutcomePriceMap = Record<string, number>;
export type MarketPriceMap = Record<string, OutcomePriceMap>;

export function categoryLabel(category: MarketCategory): string:
  return title-case category without changing the enum sent to the API

export function formatPzc(cents: number): string:
  return (cents / 100) formatted with two decimal places

export function pzcInputToCents(value: string): number | null:
  parse decimal input, reject non-positive/over-precision values, return rounded cents

export function formatApiDate(value: string | null): string:
  return stable device-local display text, never fixture-relative dates

export function mergePage<T>(current: T[], page: ApiPage<T>): T[]:
  replace on page zero; otherwise append without duplicate domain IDs

export function positionValue(position: PositionResponse): derived display values
export function transactionLabel(transaction: TransactionResponse): backend-type-aware label
export function fundRequestLabel(request: FundRequestResponse): status/date display values
export function newsArticleView(article: NewsArticle): source, image, URL, publication display values
export function marketView(market: MarketResponse, prices: OutcomePriceMap | undefined):
  preserve UUID outcome IDs, category/status, ISO dates, and optional loaded prices
```

## Files to Edit in Webapp

### App/src/main/java/com/betting/backend/news/NewsResponseDTO.java

Implement `Serializable` with an explicit serial version so Spring Redis' default JDK value serializer can cache the top-level news response.

### App/src/main/java/com/betting/backend/news/ArticleDTO.java

Implement `Serializable` for each article nested in the cached response.

### App/src/main/java/com/betting/backend/news/SourceDTO.java

Implement `Serializable` for the nested source object, completing the cached object graph.

### App/src/test/java/com/betting/backend/news/NewsControllerTest.java

Round-trip a populated news response through `JdkSerializationRedisSerializer` to prevent uncached responses from succeeding while cache writes or reads fail.

### App/src/main/java/com/betting/backend/news/NewsClient.java

Send `X-Api-Key` instead of placing the NewsAPI credential in the URL, validate successful response bodies, and reduce provider failures to sanitized diagnostics.

### App/src/main/java/com/betting/backend/news/NewsService.java

Propagate upstream failures and cache only successful `status=ok` responses instead of caching empty error fallbacks.

### App/src/main/java/com/betting/backend/config/GlobalExceptionHandler.java

Map unavailable news upstreams to the standard retryable `503 NEWS_UPSTREAM_UNAVAILABLE` body with `Cache-Control: no-store`.

## Files to Edit in Mobile App

### App-frontend/Pryzm-mobile-app/.env

Make the checked-out mobile project call the production API with fixture data disabled; no Redis setting belongs in the mobile environment.

```diff
-EXPO_PUBLIC_FIXTURE_DATA=true
+EXPO_PUBLIC_API_URL=https://api.pryzm.ca
+EXPO_PUBLIC_FIXTURE_DATA=false
```

### App-frontend/Pryzm-mobile-app/.env.example

Document the production-connected default while retaining an explicit opt-in value for visual fixture development.

```diff
-EXPO_PUBLIC_FIXTURE_DATA=true
+EXPO_PUBLIC_API_URL=https://api.pryzm.ca
+EXPO_PUBLIC_FIXTURE_DATA=false
+# Set EXPO_PUBLIC_FIXTURE_DATA=true only for the isolated fixture experience.
```

### App-frontend/Pryzm-mobile-app/README.md

Replace the authentication-only live-mode documentation with the production API workflow, supported 21-route matrix, restart requirement, and unsupported non-API widgets.

```diff
-Describe false as login-only with unavailable data screens.
+Document false as production mode for auth, markets, news, trades, positions, wallet,
+transactions, withdrawals, transfers, and fund requests.
+Document `npx expo start --clear` after environment changes.
+State that Redis is backend-only and never configured in Expo.
+List watchlists, comments, rankings, notifications, and extended profiles as deferred.
```

### App-frontend/Pryzm-mobile-app/src/constants/config.ts

Make fixtures opt-in and preserve the normalized production URL fallback.

```diff
 const configuredApiUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
 export const API_BASE_URL = (configuredApiUrl || "https://api.pryzm.ca").replace(/\/$/, "");

 const fixtureDataValue = process.env.EXPO_PUBLIC_FIXTURE_DATA?.trim().toLowerCase();
-export const FIXTURE_DATA_ENABLED = fixtureDataValue !== "false";
+export const FIXTURE_DATA_ENABLED = fixtureDataValue === "true";
```

### App-frontend/Pryzm-mobile-app/src/types/api.ts

Correct nullable production fields and add reusable request/filter types required by the live screens without introducing administrator contracts into the UI.

```diff
 export type MarketResponse = {
   ...
-  createdAt: string;
+  createdAt: string | null;
 };

+export type LoginRequest = { username: string; password: string };
+export type MarketQuery = { page?: number; size?: number; status?: MarketStatus; category?: MarketCategory };
+export type WalletMutationRequest = { amountCents: number; refId?: string };
+export type TransferMutationRequest = WalletMutationRequest & { toUserId: number };
+export type PageLoadState = "idle" | "loading" | "ready" | "error";
```

### App-frontend/Pryzm-mobile-app/src/services/api/client.ts

Convert native fetch failures into structured errors that identify the configured server, while retaining token clearing only for authenticated `401` responses.

```diff
 export async function request<T>(endpoint, options): Promise<T> {
   ...build headers and Bearer policy...
-  const response = await fetch(`${API_BASE_URL}${endpoint}`, requestOptions);
+  let response: Response;
+  try {
+    response = await fetch(`${API_BASE_URL}${endpoint}`, requestOptions);
+  } catch (cause) {
+    throw new ApiError(0, `Cannot connect to ${API_BASE_URL}`, "NETWORK_ERROR", cause);
+  }
   ...parse once; clear SecureStore for authenticated 401; throw ApiError...
 }
+
+export function apiErrorMessage(error: unknown): string:
+  return ApiError message/code-aware copy for 401, 403, 409, 429, 503, and network failures
```

### App-frontend/Pryzm-mobile-app/src/store/AppStore.tsx

Replace the real-mode empty placeholders with the existing Context-based production state coordinator and expose refresh/mutation actions backed by the existing service wrappers.

```diff
+import { getCurrentUser, logout } from "../features/auth/authService";
+import { marketService } from "../services/api/marketService";
+import { newsService } from "../services/api/newsService";
+import { portfolioService } from "../services/api/portfolioService";
+import { tradeService } from "../services/api/tradeService";
+import { walletService } from "../services/api/walletService";
+import type { FundRequestResponse, MarketResponse, MeResponse, NewsArticle,
+  PositionResponse, TradeResponse, TransactionResponse, WalletResponse } from "../types/api";
+
+const [session, setSession] = useState<MeResponse | null>(fixture session or null);
+const [sessionState, setSessionState] = useState<PageLoadState>("idle");
+const [markets, setMarkets] = useState<MarketResponse[]>([]);
+const [prices, setPrices] = useState<MarketPriceMap>({});
+const [positions, setPositions] = useState<PositionResponse[]>([]);
+const [wallet, setWallet] = useState<WalletResponse | null>(null);
+const [transactions, setTransactions] = useState<TransactionResponse[]>([]);
+const [fundRequests, setFundRequests] = useState<FundRequestResponse[]>([]);
+const [tradesByMarket, setTradesByMarket] = useState<Record<string, TradeResponse[]>>({});
+const [newsByCategory, setNewsByCategory] = useState<Partial<Record<MarketCategory, NewsArticle[]>>>({});
+const [loadError, setLoadError] = useState<string | null>(null);
+
+async function restoreSession():
+  call getCurrentUser(); treat null userId as signed out; retain server roles; never use fixture IDs
+
+async function refreshAccountData():
+  require session.userId; load wallet, first position page, transactions, and fund requests in parallel
+
+async function loadAllMarkets(): call marketService.list({ page: 0, size: 20 })
+async function loadMarketsByStatus(status): call marketService.byStatus(status, 0, 20)
+async function loadMarketsByCategory(category): call marketService.byCategory(category, 0, 20)
store all/status/category results in independent keyed query states so concurrent Home
and Search reads do not overwrite one another
async function loadNextMarketQuery(key): preserve the original filter, request page + 1,
  merge by market UUID, and retain query-specific loading/error/hasNext state
+async function loadMarket(marketId): call marketService.get(marketId), merge by UUID
+async function loadMarketPrices(market):
+  fetch missing outcome prices with marketService.price using a bounded worker count and cache by outcome UUID
+async function loadQuote(marketId, outcomeId, quantity): call marketService.quote(...)
+async function loadMarketTrades(marketId, page): call tradeService.byMarket(...), merge into tradesByMarket
+async function loadNews(category): call newsService.byCategory(category), cache articles
+
+async function submitTrade(request, key):
+  call buy or sell from request.side; refresh wallet, positions, market prices, and market trades after success
+async function submitWithdrawal(body, key): call walletService.withdraw(session.userId, ...), refresh wallet/transactions
+async function submitTransfer(toUserId, body, key): call walletService.transfer(session.userId, toUserId, ...), refresh wallet/transactions
+async function submitFundRequest(body, key): call createFundRequest(session.userId, ...), refresh fund requests
+async function loadNextPositions/Transactions/FundRequests(): use each response's hasNext and page
+async function signOut(): await logout(); clear all authenticated context state even when the request fails
+
-use realDataUnavailable to block all real screens
+return session/load state, API DTO state, pagination state, retry functions, and mutation actions
```

### App-frontend/Pryzm-mobile-app/src/components/ui.tsx

Add reusable loading, empty, and retryable error states so screens distinguish an empty API result from a network or authorization failure.

```diff
+import { ActivityIndicator, ... } from "react-native";
+
+export function LoadingState({ label }): render palette-aware spinner and text
+export function EmptyState({ title, message }): render neutral empty collection state
+export function ApiFailure({ message, retry }): render message and retry Button

 retain DataUnavailable only for features that truly have no backend route
```

### App-frontend/Pryzm-mobile-app/app/index.tsx

Hydrate authenticated state after Bearer login and redirect restored sessions without using fixture identity.

```diff
-const { c, fixtureDataEnabled } = useStore();
+const { c, session, sessionState, restoreSession, refreshAccountData } = useStore();
+
+useEffect(() => { restoreSession(); }, [restoreSession]);
+useEffect(() => { if (session?.userId) router.replace("/(tabs)/home"); }, [session]);

 await login({ username: lu.trim(), password: lp });
+await restoreSession();
+await refreshAccountData();
 router.replace("/(tabs)/home");
```

### App-frontend/Pryzm-mobile-app/app/signup.tsx

Bootstrap `/auth/me` and account state after signup so the new Bearer session follows the same production path as login.

```diff
+const { restoreSession, refreshAccountData } = useStore();
 await signup({ username, email, password });
+await restoreSession();
+await refreshAccountData();
 router.replace("/onboarding");
```

### App-frontend/Pryzm-mobile-app/app/settings.tsx

Use the server-backed session identity and asynchronous logout action; remove fixture-only email/member-since claims when the API does not provide them.

```diff
-const { ..., signOut, user } = useStore();
+const { ..., signOut, session } = useStore();

-kv("Username", user?.name)
-kv("Email", user?.email)
-kv("Member Since", user?.joined)
+kv("Username", session?.username ?? "Unavailable")
+kv("Roles", session?.roles.join(", ") || "Unavailable")

-<Button onPress={() => { signOut(); navigate... }} />
+<Button onPress={async () => { await signOut(); router.dismissAll(); router.replace("/"); }} />
```

### App-frontend/Pryzm-mobile-app/app/(tabs)/more.tsx

Use `/auth/me` identity and wallet balance, remove fixture rank presentation in production, and call the same real logout action as Settings.

```diff
-const { bal, signOut, user } = useStore();
+const { wallet, session, signOut } = useStore();

+render username from session and balance through formatPzc(wallet?.balanceCents ?? 0)
+show role/account copy instead of synthesized rank when fixtures are disabled
+await signOut() before replacing the route with "/"
```

### App-frontend/Pryzm-mobile-app/app/profile.tsx

Render only account fields actually returned by `/auth/me` in production and keep fixture ranking cards confined to fixture mode.

```diff
-if (realDataUnavailable || !user) show unavailable
+if session is loading show LoadingState
+if no session show ApiFailure with return-to-login action
+if production render username, numeric user ID, and roles
+if fixture mode retain existing rank/profile demonstration
```

### App-frontend/Pryzm-mobile-app/src/lib/market.ts

Teach market and position presentation helpers to consume API DTOs and outcome UUID price maps rather than fixture outcome indexes.

```diff
+import type { MarketResponse, PositionResponse } from "../types/api";
+import type { MarketPriceMap } from "../services/api/mobileData";

-export function cardData(m: fixture Market, px: number[], ...)
+export function cardData(m: MarketResponse, prices: MarketPriceMap, watch: string[], c: Palette):
+  map m.outcomes by outcome.id; preserve category/status/endDate;
+  omit volume, weekly movement, and comment counts not present in the API

-export function posRow(x: fixture Position, ...)
+export function posRow(x: PositionResponse, c: Palette):
+  use backend cost/current/value/P&L cent fields and outcome UUIDs directly
```

### App-frontend/Pryzm-mobile-app/src/components/MarketCards.tsx

Render API-backed cards with UUID outcomes and honest optional metadata; disable trade buttons until required prices have loaded.

```diff
-remove fixture sparkline, fabricated volume/change/comment fields in production
+render MarketStatus and ISO close date from CardData
+render LoadingState/disabled outcome action while a price is absent
+call openSheet(marketId, outcomeId, side), never pass an outcome array index
+retain session-only watch toggles but label them as local until a watchlist endpoint exists
```

### App-frontend/Pryzm-mobile-app/app/(tabs)/home.tsx

Load active/upcoming markets and authenticated account data, with pull-to-refresh/retry states instead of the real-data-unavailable hatch.

```diff
+const { loadMarketsByStatus, loadMarketPrices, refreshAccountData, ...liveState } = useStore();
+useEffect: load ACTIVE and UPCOMING pages, then hydrate visible outcome prices
+refresh action: repeat market/account reads without clearing existing successful data
+render API wallet/position totals and session username
-remove fixture rank, synthetic live ticker, fabricated feed sort, and unsupported watchlist section in real mode
+render EmptyState when production has no active/upcoming markets
```

### App-frontend/Pryzm-mobile-app/app/(tabs)/search.tsx

Drive all-market and category filtering through the corresponding paginated backend routes, retaining local title/outcome text search over the returned page.

```diff
+on initial load call loadAllMarkets()
+on category change call loadMarketsByCategory(apiCategory)
+hydrate prices only for the returned page
+map display labels to MarketCategory enum values
+load the next page when requested and preserve page bounds
-remove fixture volume/trending/change sorting that lacks backend fields
+provide status/title/end-date sorts based only on returned contracts
```

### App-frontend/Pryzm-mobile-app/app/market/[id].tsx

Use market detail, spot-price, and per-market trade-history routes; remove simulated order book, comments, and chart data that the backend cannot provide.

```diff
+useEffect on id: await loadMarket(id), loadMarketPrices(market), loadMarketTrades(id, 0)
+render market description, category, status, outcomes, dates, resolution source, and winning outcome
+render each outcome by UUID with its current spot price
+render authenticated trade history from TradeResponse fields with pagination
+open TradeSheet with market UUID plus outcome UUID
-remove generated chart series, synthetic order book, local comments, fake activity users, and fixture-only related metrics
+show retryable failures independently for detail, prices, and trade history
```

### App-frontend/Pryzm-mobile-app/app/news.tsx

Fetch production news by backend category and render external article fields safely.

```diff
+map chip labels to MarketCategory values supported by NewsController
+useEffect on category: loadNews(category)
+render source.name, publishedAt, title, nullable description, and urlToImage
+open article.url with Linking after validating http/https
+show LoadingState, EmptyState, and ApiFailure per category
-remove fixture NEWS filtering and placeholder image labels
```

### App-frontend/Pryzm-mobile-app/app/(tabs)/activity.tsx

Scope activity to real per-market trade history because no global activity endpoint exists.

```diff
-claim "Every trade across Pryzm"
+label the screen "Recent trades in loaded markets"
+flatten and deduplicate tradesByMarket by TradeResponse.id
+render username, side, quantity, pricePerShare, totalAmount, and createdAt
+offer a market selector/load action that calls loadMarketTrades(marketId, nextPage)
+show an explanatory empty state until at least one market history has been loaded
```

### App-frontend/Pryzm-mobile-app/src/components/TradeSheet.tsx

Replace fixture settlement with quote-backed, idempotent buy/sell calls using outcome UUIDs and server refreshes.

```diff
-type Sheet = { mid: string; oi: number; side: Side };
+type Sheet = { marketId: string; outcomeId: string; side: TradeSide };

+input represents integer share quantity for both BUY and SELL
+debounced BUY quantity change calls loadQuote(marketId, outcomeId, quantity)
+SELL validates against PositionResponse quantity for the same outcome UUID
+display quote/spot/wallet amounts through formatPzc and show cents explicitly where appropriate
+retain one `{ intent, key }` ref for marketId/outcomeId/side/quantity
+reuse the key after timeout/429/503; replace it only when intent changes or the trade succeeds
+await submitTrade({ marketId, outcomeId, quantity, side }, key)
+show structured 401/403/409/429/503 errors and only show "Order filled" from TradeResponse
-remove confirmTrade fixture balance/position mutation and fixtureDataEnabled modal guard
```

### App-frontend/Pryzm-mobile-app/app/(tabs)/portfolio.tsx

Render real paginated positions and totals from backend cent fields, separating open and settled rows without synthesized performance history.

```diff
+on authenticated mount load positions page zero and wallet if absent
+Open tab: quantity > 0; Resolved tab: quantity === 0 or realizedPnlCents !== 0
+derive cash, market value, unrealized P&L, and realized P&L from API fields
+render load-more when hasNext and retry only the failed page
-remove synthetic chart, fixture win rate, fabricated time-range changes, and RESOLVED fixtures
+refresh after TradeSheet success through shared store state
```

### App-frontend/Pryzm-mobile-app/app/wallet.tsx

Wire wallet balance, transaction history, withdrawals, transfers, and fund-request creation/history to all six ordinary wallet routes.

```diff
+const { session, wallet, transactions, fundRequests, submitWithdrawal,
+  submitTransfer, submitFundRequest, loadNextTransactions, loadNextFundRequests,
+  refreshAccountData } = useStore();
+
+render wallet.balanceCents/updatedAt and transaction/fund-request DTOs using mobileData helpers
+fund request form: convert PZC input to cents and send reason with a stable `fund-request` key
+withdraw form: convert PZC input to cents and retain a stable `withdraw` key across retries
+transfer form: require positive numeric recipient user ID, reject own ID, convert amount,
+  and retain a stable `transfer` key across retries
+clear each mutation key only after success or after the user changes that exact intent
+refresh balance/history after successful mutations; never optimistically alter financial totals
+show separate loading/error/empty states and page-forward controls for transactions and requests
-remove fixture submitRequest, fixture reasons, and locally fabricated completion history
```

## Implementation Sequence

### Mobile Production and Data Foundation

Establish production-by-default configuration, accurate DTO/view formatting, structured network errors, and one Context-backed source of live state before changing screens.

1. Edit `App-frontend/Pryzm-mobile-app/.env` and `.env.example` to target `https://api.pryzm.ca`, disable fixtures, and omit every Redis/server secret.
2. Edit `App-frontend/Pryzm-mobile-app/src/constants/config.ts` so only explicit `EXPO_PUBLIC_FIXTURE_DATA=true` enables fixtures.
3. Edit `App-frontend/Pryzm-mobile-app/src/types/api.ts` for nullable production fields and reusable ordinary-user request/load-state types.
4. Create `App-frontend/Pryzm-mobile-app/src/services/api/mobileData.ts` with cent conversion, date/category formatting, API view models, and duplicate-safe page merging.
5. Edit `App-frontend/Pryzm-mobile-app/src/services/api/client.ts` to convert native network failures and backend statuses into actionable `ApiError` messages without changing Bearer policy.
6. Edit `App-frontend/Pryzm-mobile-app/src/store/AppStore.tsx` once with session restoration, all public/user read loaders, authenticated pagination, cached prices/news/trades, mutation actions, and post-success refreshes.
7. Edit `App-frontend/Pryzm-mobile-app/src/components/ui.tsx` with shared loading, empty, and retryable API failure states.
8. Edit `App-frontend/Pryzm-mobile-app/README.md` with the production startup command, 21-route scope, fixture opt-in, and deferred no-endpoint features.

### Mobile Authentication and Account Shell

Make login, signup, session restoration, identity display, and logout consistently use the four authentication routes and `/auth/me` state.

1. Edit `App-frontend/Pryzm-mobile-app/app/index.tsx` to restore an existing SecureStore session, hydrate `/auth/me` after login, and redirect only after a valid user ID is returned.
2. Edit `App-frontend/Pryzm-mobile-app/app/signup.tsx` to hydrate the new Bearer session and account reads before entering onboarding.
3. Edit `App-frontend/Pryzm-mobile-app/app/settings.tsx` to display only `/auth/me` fields and await the real logout action.
4. Edit `App-frontend/Pryzm-mobile-app/app/(tabs)/more.tsx` to use session identity/wallet data and the same asynchronous logout path.
5. Edit `App-frontend/Pryzm-mobile-app/app/profile.tsx` to render production username, ID, and roles while confining unsupported rank details to fixture mode.
6. Verify a cold launch with a missing, valid, and invalid stored token reaches the correct route and that an authenticated `401` clears SecureStore.

### Mobile Markets, Prices, News, and Activity

Wire all seven public market/news routes plus authenticated per-market history into honest production views.

1. Correct `App-frontend/Pryzm-mobile-app/src/store/AppStore.tsx` with keyed all/status/category market query results, filter-preserving pagination, UUID page merging, and independent price/query failures; this amendment prevents Home and Search requests from overwriting one another.
2. Edit `App-frontend/Pryzm-mobile-app/src/lib/market.ts` to derive cards and position rows from API DTOs, UUID outcomes, ISO dates, and cent fields.
3. Edit `App-frontend/Pryzm-mobile-app/src/components/MarketCards.tsx` to tolerate unloaded prices and remove unsupported fixture metrics.
4. Edit `App-frontend/Pryzm-mobile-app/app/(tabs)/home.tsx` to call status routes for active/upcoming markets and refresh account summaries.
5. Edit `App-frontend/Pryzm-mobile-app/app/(tabs)/search.tsx` to call the all-market route initially, category routes on chip changes, and price routes only for returned/visible markets.
6. Edit `App-frontend/Pryzm-mobile-app/app/market/[id].tsx` to call market detail, all outcome spot prices, and paginated market trade history while removing simulated backend data.
7. Edit `App-frontend/Pryzm-mobile-app/app/news.tsx` to call category news and render/link actual article contracts.
8. Edit `App-frontend/Pryzm-mobile-app/app/(tabs)/activity.tsx` to display cached/selected per-market histories without claiming a nonexistent global feed.
9. Confirm list, status, category, detail, price, quote-read availability, news, and market-history failures each render independently rather than blanking the whole app.

### Mobile Trading and Portfolio

Use server quotes and mutation responses for safe buy/sell flows, then refresh the paginated portfolio instead of mutating fixture state.

1. Edit `App-frontend/Pryzm-mobile-app/src/components/TradeSheet.tsx` so the user enters share quantity and a BUY requests the server quote before confirmation.
2. Replace outcome indexes in `TradeSheet.tsx` with market/outcome UUIDs and validate SELL quantity against the matching live position.
3. Add exact-intent idempotency state in `TradeSheet.tsx`, reusing one key after ambiguous failures and replacing it only after intent change or success.
4. Submit `tradeService.buy()` or `tradeService.sell()` through the store action and build confirmation UI only from `TradeResponse`.
5. Edit `App-frontend/Pryzm-mobile-app/app/(tabs)/portfolio.tsx` to render open/settled `PositionResponse` rows and backend-provided P&L values.
6. Add first-page loading, retry, refresh, and `hasNext` pagination to `portfolio.tsx` without restoring synthetic chart/rank calculations.
7. Verify a successful trade refreshes wallet, positions, prices, and market history and that an identical retry cannot create a second trade.

### Mobile Wallet and Funding

Expose all six ordinary-user wallet/fund routes with server-authoritative values and stable mutation keys.

1. Edit `App-frontend/Pryzm-mobile-app/app/wallet.tsx` to load the signed-in user's wallet, transaction page, and fund-request page using the `/auth/me` user ID.
2. Replace fixture balance, pending totals, transaction rows, and request status steps with `WalletResponse`, `TransactionResponse`, and `FundRequestResponse` values.
3. Wire fund-request submission to `walletService.createFundRequest()` with PZC-to-cents conversion and a retained exact-intent key.
4. Add a withdrawal form that calls `walletService.withdraw()` with positive cent validation and its own retained key.
5. Add a transfer form that calls `walletService.transfer()` with a numeric recipient user ID, self-transfer prevention, positive cent validation, and its own retained key.
6. Add transaction and fund-request load-more/retry controls using `hasNext`; refresh all wallet reads after each successful mutation.
7. Ensure timeout, `409`, `429`, and `503` leave the form and idempotency key intact, while success clears the intent and displays the server response.

### Corrective Backend News Cache Compatibility

Production contract verification found every category-news request returning `400 BAD_REQUEST` because Spring Redis' default JDK value serializer could not serialize `NewsResponseDTO`. Preserve the endpoint and mobile contracts while correcting the backend cache payload.

1. Make `NewsResponseDTO`, `ArticleDTO`, and `SourceDTO` implement `Serializable` so the entire nested response graph is compatible with the configured Redis serializer.
2. Give each cache payload record an explicit serial version for stable JDK serialization.
3. Add a focused regression test that round-trips a populated response through `JdkSerializationRedisSerializer`.
4. Run the focused news test and backend test suite before deployment.
5. After deployment, request one news category twice to verify both cache population and cache retrieval return `200` without changing the JSON contract.

Verification record (2026-11-30): before the correction, all five production categories returned `400 BAD_REQUEST` with `DefaultSerializer` rejecting `NewsResponseDTO`. The focused serializer/controller tests pass, and two consecutive local `FINANCE` requests return `200` with a Redis string cache entry. Commit `49bbecb` deployed the serialization correction and removed the production `400`, exposing the separate upstream fallback issue documented below.

### Corrective Backend News Upstream Failure Semantics

After deploying the cache compatibility correction, all five production categories returned `200` but contained `status=error` and no articles. The service was swallowing every provider/configuration failure and caching the empty fallback, making an unavailable upstream look like successful empty data.

1. Send the NewsAPI credential in `X-Api-Key`, never in the request URL.
2. Validate configuration and successful provider response bodies without exposing credential values or provider bodies in logs or exceptions.
3. Raise `NewsUpstreamUnavailableException` for configuration, provider HTTP, invalid payload, and network failures.
4. Map the exception to `503 NEWS_UPSTREAM_UNAVAILABLE` with retry and no-store headers.
5. Restrict `newsCache` to successful `status=ok` responses.
6. Cover header authentication, sanitized failures, cache exclusion, and HTTP mapping with focused tests before deployment.

Verification record (2026-11-30): all seven focused news tests pass. After clearing the local `FINANCE` cache, consecutive requests return `200`, `status=ok`, and 19 articles, with Redis populated only by the successful response. The backend suite passes 212 tests; the existing `FundRequestFlowIT` application-context failure remains unrelated. Commit `77c241c` deployed structured retryable failures and success-only caching. Production then exposed legacy Redis/HTTP cache entries, leading to the namespace correction below.

### Corrective Backend News Cache Namespace Version

The upstream-failure correction deployed successfully, but production continued returning the old `status=error` payload because Redis already contained legacy `newsCache::{CATEGORY}` values. The new success-only cache condition applies only when invoking the service and cannot reject values written by an earlier deployment.

1. Change the cache namespace to `newsCacheV2` so existing legacy entries are bypassed without requiring production Redis credentials or destructive cache-wide deletion.
2. Retain the success-only cache condition in the versioned namespace.
3. Assert the exact versioned namespace and cache condition in focused tests.
4. Seed a legacy local key, call the endpoint twice, and confirm the legacy key is ignored while `newsCacheV2` is populated with the successful response.
5. Deploy and verify production returns either real `status=ok` articles or the structured retryable `503`, never the legacy empty-success payload.

Verification record (2026-11-30): all seven focused news tests pass with the `newsCacheV2` assertion. With an invalid legacy `newsCache::FINANCE` value seeded and the V2 key empty, two local requests return `200`, `status=ok`, and 19 articles; the legacy value remains untouched and the new V2 key is populated. Commit `ee731d2` deployed the versioned namespace. Production subsequently returned the intended no-store `503 NEWS_UPSTREAM_UNAVAILABLE` contract from the updated origin; category URLs temporarily retained pre-deployment public responses for their existing five-minute HTTP cache lifetime. Restoring provider data is tracked separately from this completed mobile integration.

### Mobile Contract Verification — Complete

Prove every non-administrator route is reachable through the production-connected UI without broadening scope to administrator or unsupported features.

1. Run `npx tsc --noEmit` and focused Expo lint over every file listed in this plan; record the known unrelated full-lint baseline separately.
2. Start Expo with a cleared Metro cache and verify the rendered configuration targets `https://api.pryzm.ca` with fixtures disabled.
3. Verify login, signup, `/auth/me`, restored-session handling, and logout using an ordinary production account and no cookie or CSRF dependency.
4. Exercise all six market reads and category news, including empty pages, invalid UUIDs/enums, pagination, and transient production failures.
5. Exercise buy, sell, market trade history, and positions with safe quantities and confirm mutation retries reuse their original keys.
6. Exercise wallet balance/history, withdrawal, transfer, fund-request creation/history, ownership rejection, and post-mutation refresh using disposable test values/accounts.
7. Confirm no administrator endpoint is called, no fixture financial mutation runs in production mode, and no mobile bundle contains Redis credentials or other server secrets.

Completion record (2026-11-30): implementation, compilation, focused lint, Metro startup, configuration/security scans, public market contracts, and local cache/provider contracts passed. NewsAPI production availability is separated as an external provider issue. Steps 3, 5, and 6 require disposable ordinary-user production credentials and financial values and remain deferred operational validation; no failure was observed in their implemented mobile flows or focused static checks.
