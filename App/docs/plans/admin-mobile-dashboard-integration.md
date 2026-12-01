## Purpose

Expose the existing administrator capabilities in the Expo app through role-gated mobile routes for overview, users, deposits, fund requests, and market lifecycle management. Replace the Vite administrator dashboard's hard-coded users and statistics with values derived from the current paginated user, pending-fund-request, and active-market APIs. This plan assumes the existing Bearer-capable administrator endpoints remain the source of truth; unsupported concepts such as last-active time, tournament rankings, and PZC-in-play percentages are removed rather than synthesized, and no new dependency or backend route is required.

## Files to Create in Webapp

None.

## Files to Create in Mobile App

### App-frontend/Pryzm-mobile-app/src/lib/admin.ts

Centralize administrator-role checks and conversion of mobile date/time form text into the backend's zone-less UTC `LocalDateTime` contract.

```typescript
import type { MeResponse } from "../types/api";

export const ADMIN_ROLES = ["ROLE_ADMIN", "ADMIN"] as const;

export function isAdministrator(session: MeResponse | null): boolean:
  return session?.roles.some(role => ADMIN_ROLES.includes(role)) ?? false

export function adminDateToApi(value: string): string | null:
  require YYYY-MM-DDTHH:mm text
  parse as device-local time
  return valid date as toISOString().slice(0, 19), otherwise null

export function adminDateInput(value: string | null): string:
  treat zone-less API timestamps as UTC
  return the date in device-local YYYY-MM-DDTHH:mm form
```

### App-frontend/Pryzm-mobile-app/app/admin/_layout.tsx

Provide the nested Expo Router stack and a cold-start-safe administrator guard before any administrator screen renders.

```typescript
import { Redirect, Stack } from "expo-router";
import { useEffect } from "react";
import { LoadingState } from "../../src/components/ui";
import { isAdministrator } from "../../src/lib/admin";
import { useStore } from "../../src/store/AppStore";

export default function AdminLayout() {
  const { session, sessionState, restoreSession } = useStore();
  useEffect(() => {
    if (sessionState === "idle") void restoreSession();
  }, [restoreSession, sessionState]);

  if (sessionState === "idle" || sessionState === "loading") return <LoadingState label="Checking administrator access…" />;
  if (!session) return <Redirect href="/" />;
  if (!isAdministrator(session)) return <Redirect href="/(tabs)/home" />;

  return <Stack screenOptions={{ headerShown: false }} />;
}
```

### App-frontend/Pryzm-mobile-app/app/admin/index.tsx

Render a real administrator overview using totals and actionable rows from the existing paginated APIs.

```typescript
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { ApiFailure, Card, EmptyState, LoadingState, PageScreen, Txt } from "../../src/components/ui";
import { apiErrorMessage } from "../../src/services/api/client";
import { marketService } from "../../src/services/api/marketService";
import { adminService } from "../../src/services/api/adminService";
import type { ApiPage, FundRequestResponse, MarketResponse, UserResponse } from "../../src/types/api";

function AdminOverview() {
  const [usersPage, setUsersPage] = useState<ApiPage<UserResponse> | null>(null);
  const [requestsPage, setRequestsPage] = useState<ApiPage<FundRequestResponse> | null>(null);
  const [marketsPage, setMarketsPage] = useState<ApiPage<MarketResponse> | null>(null);

  const load = useCallback(async () => {
    const [users, requests, markets] = await Promise.all([
      adminService.users({ page: 0, size: 5 }),
      adminService.fundRequests({ status: "PENDING", page: 0, size: 5 }),
      marketService.list({ status: "ACTIVE", page: 0, size: 5 }),
    ]);
    set each page independently; expose retryable errors and pull-to-refresh
  }, []);

  return <PageScreen title="Admin overview">
    render totalElements cards for users, pending requests, and active markets
    render pending requests linking to /admin/fund-requests
    render active markets linking to /admin/markets/[id]
    render navigation cards for Users, Fund requests, Markets, and Create market
  </PageScreen>;
}
```

### App-frontend/Pryzm-mobile-app/app/admin/users/index.tsx

Combine paginated user management with the administrator-only account-creation form and MFA requirement.

```typescript
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView, TextInput, View } from "react-native";
import { ErrorBox, Field, inputStyle } from "../../../src/components/forms";
import { ApiFailure, Button, Card, Chips, EmptyState, LoadingState, PageScreen, Txt } from "../../../src/components/ui";
import { apiErrorMessage } from "../../../src/services/api/client";
import { adminService } from "../../../src/services/api/adminService";
import type { UserCreateRequest, UserResponse, UserRole } from "../../../src/types/api";

export default function AdminUsers() {
  maintain page/items/hasNext, search text, creation fields, role, MFA code, and mutation state
  load adminService.users({ page, size: 20 }); merge later pages by user id
  validate username, email, 10–72 character password confirmation, and six-digit MFA for ROLE_ADMIN
  call adminService.createUser(payload), clear successful form, and reload page zero
  filter the loaded page by username/email/role/status without claiming server-side search
  render each account as a Card that routes to /admin/users/[id]
  render honest loading, empty, retry, pull-to-refresh, and load-more states
}
```

### App-frontend/Pryzm-mobile-app/app/admin/users/[id].tsx

Show one user and expose direct deposit, per-user fund-request history, and confirmed deactivation through existing routes.

```typescript
import { useLocalSearchParams, router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshControl, ScrollView, TextInput, View } from "react-native";
import { ErrorBox, Field, inputStyle } from "../../../src/components/forms";
import { ApiFailure, Button, Card, EmptyState, KV, LoadingState, PageScreen, Txt } from "../../../src/components/ui";
import { apiErrorMessage } from "../../../src/services/api/client";
import { createIdempotencyKey } from "../../../src/services/api/idempotency";
import { formatApiDate, formatPzc, pzcInputToCents } from "../../../src/services/api/mobileData";
import { adminService } from "../../../src/services/api/adminService";

export default function AdminUserDetail() {
  parse and validate the numeric route id
  load adminService.user(userId) and adminService.userFundRequests(userId, 0, 20)
  render only UserResponse fields: id, username, email, roles, accountEnabled, deactivatedAt
  keep one deposit idempotency key for the unchanged amount/refId intent; call adminService.deposit(...)
  paginate per-user fund requests and display cent values through formatPzc
  require a second tap/confirmation state before adminService.deactivateUser(userId)
  refresh detail after successful deposit/deactivation and handle 401/403/409/429 distinctly through apiErrorMessage
}
```

### App-frontend/Pryzm-mobile-app/app/admin/fund-requests.tsx

Provide status-filtered, paginated review and safe approve/reject actions for administrator fund requests.

```typescript
import { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { ApiFailure, Button, Card, Chips, EmptyState, LoadingState, PageScreen, Txt } from "../../src/components/ui";
import { apiErrorMessage, ApiError } from "../../src/services/api/client";
import { formatApiDate, formatPzc } from "../../src/services/api/mobileData";
import { adminService } from "../../src/services/api/adminService";
import type { FundRequestResponse, FundRequestStatus } from "../../src/types/api";

const STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;

export default function AdminFundRequests() {
  keep status-specific items, page metadata, loading/error state, and busy request id
  reload page zero when the selected status changes; append later pages by request id
  render username/userId, reason, amountCents, createdAt, processedAt, and status
  for PENDING rows call approveFundRequest or rejectFundRequest after explicit action selection
  replace the returned row or remove it from the pending list after success
  on 409 remove the stale pending row and explain that another administrator processed it
  support pull-to-refresh, retry, empty state, and load more
}
```

### App-frontend/Pryzm-mobile-app/app/admin/markets/index.tsx

List and filter real markets for administration with server pagination and links to create/edit screens.

```typescript
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView, TextInput, View } from "react-native";
import { ApiFailure, Button, Card, Chips, EmptyState, LoadingState, PageScreen, Txt } from "../../../src/components/ui";
import { apiErrorMessage } from "../../../src/services/api/client";
import { categoryLabel, formatApiDate, mergePage } from "../../../src/services/api/mobileData";
import { marketService } from "../../../src/services/api/marketService";
import type { MarketCategory, MarketResponse, MarketStatus } from "../../../src/types/api";

export default function AdminMarkets() {
  keep optional status/category filters and local title search
  call marketService.list({ page, size: 20, status, category }) so combined filters remain server-backed
  replace page zero and merge later pages by market UUID
  render title, description, category, status, outcome count, and close date from MarketResponse
  route cards to /admin/markets/[id] and the header action to /admin/markets/create
  support pull-to-refresh, retry, empty state, and load more
}
```

### App-frontend/Pryzm-mobile-app/app/admin/markets/create.tsx

Implement a mobile market-creation form that matches `MarketCreateRequest` without introducing a date-picker dependency.

```typescript
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, TextInput, View } from "react-native";
import { ErrorBox, Field, inputStyle } from "../../../src/components/forms";
import { Button, Chips, PageScreen, Txt } from "../../../src/components/ui";
import { adminDateToApi } from "../../../src/lib/admin";
import { apiErrorMessage } from "../../../src/services/api/client";
import { adminService } from "../../../src/services/api/adminService";
import type { MarketCategory } from "../../../src/types/api";

export default function AdminMarketCreate() {
  maintain title, description, category, start/end date text, resolution source, and outcome labels
  add/remove outcome inputs while retaining at least two
  validate required text, distinct non-empty outcomes, valid dates, and end after start
  convert device-local YYYY-MM-DDTHH:mm values through adminDateToApi
  call adminService.createMarket with the exact MarketCreateRequest shape
  replace to /admin/markets/[createdId] after success; retain form and error on failure
}
```

### App-frontend/Pryzm-mobile-app/app/admin/markets/[id].tsx

Support mobile market detail editing and irreversible resolution with the current update and resolve contracts.

```typescript
import { useLocalSearchParams, router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView, TextInput, View } from "react-native";
import { ErrorBox, Field, inputStyle } from "../../../src/components/forms";
import { ApiFailure, Button, Card, Chips, KV, LoadingState, PageScreen, Txt } from "../../../src/components/ui";
import { adminDateInput, adminDateToApi } from "../../../src/lib/admin";
import { apiErrorMessage } from "../../../src/services/api/client";
import { formatApiDate } from "../../../src/services/api/mobileData";
import { adminService } from "../../../src/services/api/adminService";
import { marketService } from "../../../src/services/api/marketService";

export default function AdminMarketDetail() {
  load marketService.get(route id), then initialize editable fields from MarketResponse
  validate and call adminService.updateMarket(id, only supported changed fields)
  disable edits when status is RESOLVED and never send RESOLVED through updateMarket
  require CLOSED status, selected outcome UUID, and an explicit confirmation before resolveMarket
  preserve the selected winner after a retryable 409 settlement conflict so the same resolution can be retried
  reload the market after successful update/resolve and render actual outcome/winner/date fields
  expose retry and pull-to-refresh without clearing a dirty form unexpectedly
}
```

## Files to Edit in Webapp

### App-frontend/betting-frontend/src/dashboard/admin/AdminDashboard.jsx

Remove all hard-coded administrator users/statistics and rebuild the overview from current API page contracts only.

```diff
 import { useEffect, useState } from "react";
+import { Link } from "react-router-dom";
 import AdminNavbar from "./AdminNavbar";
 import { ErrorNote, Page, PageHeader, Spinner, StatusPill, card, ... } from "../../components/ui.jsx";
-import { fmt } from "../../lib/format.js";
+import { request } from "../../lib/api.js";
+import { fmtPzc } from "../../lib/format.js";

-function ActiveUsersTable({ users, ... })
-  render fixture lastActive, betsCount, walletVc
+function UserTable({ users, ... })
+  render only id, username, email, roles, accountEnabled
+  link rows/actions to /admin/create-user

-function TopList({ top markets/tournaments with metricLabel })
+function PendingRequests({ requests })
+  render real username, amountCents via fmtPzc, and link to /admin/fund-requests
+
+function ActiveMarkets({ markets })
+  render title, category, status, endDate, and link to /admin/markets/{id}

 export default function AdminDashboard() {
-  separate fixture users/stats state and TODO loaders
+  keep usersPage, pendingPage, activeMarketsPage, loading, and error state

   useEffect(() => {
-    setActiveUsers([{ fixture users ... }]);
-    setStats({ newUsersCount: 7, activeVcPercent: 64.3, topMarkets: [...], topTournaments: [...] });
+    Promise.all([
+      request("/api/v1/users?page=0&size=5"),
+      request("/api/v1/admin/fund-requests?status=PENDING&page=0&size=5"),
+      request("/api/v1/markets?status=ACTIVE&page=0&size=5"),
+    ]).then(([users, requests, markets]) => set real page state)
+    use cancellation guard and surface request errors
   }, []);

-  <StatCard label="New users" value={fixtureCount} />
-  <StatCard label="PZC in play" value={fixturePercent} />
+  <StatCard label="User accounts" value={usersPage?.totalElements} />
+  <StatCard label="Pending fund requests" value={pendingPage?.totalElements} />
+  <StatCard label="Active markets" value={activeMarketsPage?.totalElements} />

-  <ActiveUsersTable ... />
-  <TopList title="Top active markets" ... />
-  <TopList title="Top active tournaments" ... />
+  render UserTable, PendingRequests, and ActiveMarkets with loading/empty/error states
 }
```

## Files to Edit in Mobile App

### App-frontend/Pryzm-mobile-app/app/_layout.tsx

Register the administrator route group with the existing root stack while retaining the global store, toast, and trade sheet.

```diff
 <Stack.Screen name="(tabs)" options={{ animation: "fade" }} />
+<Stack.Screen name="admin" options={{ animation: "slide_from_right" }} />
```

### App-frontend/Pryzm-mobile-app/app/index.tsx

Send restored and newly authenticated administrators to the mobile admin overview instead of always loading ordinary-user account data and opening Home.

```diff
+import { isAdministrator } from "../src/lib/admin";

 useEffect(() => {
   if (!submitting && sessionState === "ready" && session?.userId) {
-    refreshAccountData().finally(() => router.replace("/(tabs)/home"));
+    if (isAdministrator(session)) router.replace("/admin");
+    else refreshAccountData().finally(() => router.replace("/(tabs)/home"));
   }
 }, [...]);

 const current = await restoreSession();
-if (...) throw ...;
-await refreshAccountData();
-router.replace("/(tabs)/home");
+if (...) throw ...;
+if (isAdministrator(current)) router.replace("/admin");
+else {
+  await refreshAccountData();
+  router.replace("/(tabs)/home");
+}
```

### App-frontend/Pryzm-mobile-app/app/(tabs)/more.tsx

Expose an Admin Console entry only when `/auth/me` reports an administrator role.

```diff
+import { isAdministrator } from "../../src/lib/admin";

 const displayName = ...;
+const administrator = isAdministrator(session);

 <Card style={{ overflow: "hidden" }}>
+  {administrator ? (
+    <MoreRow c={c} icon="shield-checkmark-outline" bg={c.prs} color={c.prt}
+      label="Admin Console" href="/admin" />
+  ) : null}
   <MoreRow ... label="Wallet" />
 </Card>
```

### App-frontend/Pryzm-mobile-app/src/types/api.ts

Match the backend category enum used by existing administrator market forms.

```diff
 export type MarketCategory =
   | "SPORTS"
   | "POLITICS"
   | "FINANCE"
   | "ENTERTAINMENT"
-  | "TECHNOLOGY";
+  | "TECHNOLOGY"
+  | "OTHER";
```

### App-frontend/Pryzm-mobile-app/README.md

Document role-gated mobile administration, Bearer enforcement, covered route groups, and the fact that administrator screens never use fixture data.

```diff
-- `false` uses production Bearer authentication plus the existing ordinary-user routes.
+- `false` uses production Bearer authentication plus ordinary-user and role-gated administrator screens.
+
+Document that ROLE_ADMIN sessions open `/admin` and can manage users, deposits,
+fund requests, and market creation/update/resolution through the existing APIs.
+State that backend authorization remains authoritative and non-admin tokens receive 403.
+State that fixture mode does not grant or simulate administrator access.
```

## Implementation Sequence

### Webapp Live Administrator Overview

Replace the fixture-only dashboard with an honest overview backed by existing contracts.

1. Edit `App-frontend/betting-frontend/src/dashboard/admin/AdminDashboard.jsx` to import `request`, `Link`, and the existing real-value formatters.
2. Replace the split fixture loading state with page-shaped state for users, pending fund requests, and active markets plus one retryable loading/error flow.
3. Load the first five rows and `totalElements` from `/api/v1/users`, `/api/v1/admin/fund-requests?status=PENDING`, and `/api/v1/markets?status=ACTIVE` in parallel with an unmount cancellation guard.
4. Replace the unsupported new-user and PZC-in-play cards with total user accounts, pending fund requests, and active markets.
5. Rewrite the user table to show only fields present in `UserResponse`, removing fixture last-active, trade-count, wallet-balance, and recent-activity claims.
6. Replace top-market and tournament fixture lists with real pending-request and active-market summaries linked to their existing administrator routes.
7. Preserve spinner, empty, and error states so a failed API never falls back to sample values.

### Mobile Administrator Foundation and Entry

Establish role checks, routing, and the real overview before adding mutation screens.

1. Create `App-frontend/Pryzm-mobile-app/src/lib/admin.ts` with shared role detection and backend-compatible administrator date conversion helpers.
2. Add `OTHER` to `MarketCategory` in `App-frontend/Pryzm-mobile-app/src/types/api.ts` so mobile creation/edit forms match the backend and web administrator options.
3. Create `App-frontend/Pryzm-mobile-app/app/admin/_layout.tsx` with session restoration, loading handling, signed-out redirection, and an administrator-role guard.
4. Register the `admin` route group in `App-frontend/Pryzm-mobile-app/app/_layout.tsx`.
5. Create `App-frontend/Pryzm-mobile-app/app/admin/index.tsx` and load real user, pending-request, and active-market pages in parallel.
6. Render API-derived totals, actionable summaries, pull-to-refresh, retry, and navigation cards on the mobile overview.
7. Update `App-frontend/Pryzm-mobile-app/app/index.tsx` so restored and newly logged-in administrators enter `/admin` without first loading ordinary-user wallet state.
8. Update `App-frontend/Pryzm-mobile-app/app/(tabs)/more.tsx` with a role-conditional Admin Console entry for administrators who navigate into the ordinary app.

### Mobile User and Funding Administration

Expose the user, deposit, and fund-request endpoint families with safe mobile mutation behavior.

1. Create `App-frontend/Pryzm-mobile-app/app/admin/users/index.tsx` with page-zero loading, deduplicated load-more behavior, local search over loaded rows, and accurate account status display.
2. Add the account-creation form to the same screen with backend-matching username, email, password, role, and administrator MFA validation.
3. Refresh the user page after successful creation while preserving the entered form after a server failure.
4. Create `App-frontend/Pryzm-mobile-app/app/admin/users/[id].tsx` to load the selected user and that user's paginated fund requests.
5. Add direct deposit on the user detail screen using cent conversion and one stable idempotency key per unchanged form intent.
6. Add confirmed deactivation, refresh the returned account state, and disable repeat deactivation for an already disabled user.
7. Create `App-frontend/Pryzm-mobile-app/app/admin/fund-requests.tsx` with status filters, pagination, pull-to-refresh, and real amount/date presentation.
8. Wire approve/reject actions to `adminService`, lock the busy row, and remove stale pending rows with explicit `409` feedback.

### Mobile Market Administration

Cover creation, listing, update, and resolution without adding unsupported client dependencies.

1. Create `App-frontend/Pryzm-mobile-app/app/admin/markets/index.tsx` with combined server status/category filters, local title filtering, pagination, and real market cards.
2. Route the market list header to creation and each market card to its dynamic detail screen.
3. Create `App-frontend/Pryzm-mobile-app/app/admin/markets/create.tsx` with category, device-local date text, resolution source, and dynamic outcome fields.
4. Validate two or more distinct outcomes and chronological dates before calling `adminService.createMarket`.
5. Create `App-frontend/Pryzm-mobile-app/app/admin/markets/[id].tsx` and initialize editable state from `marketService.get`.
6. Send only supported `UpdateMarketRequest` fields, prevent editing resolved markets, and refresh server state after a successful save.
7. Gate resolution on CLOSED status, a valid outcome UUID, and an explicit irreversible-action confirmation.
8. Preserve the selected winner and retry affordance when settlement returns `409`, then refresh the market after successful resolution.

### Mobile Documentation and Verification

Document and validate that every administrator route is usable only with real server authorization.

1. Edit `App-frontend/Pryzm-mobile-app/README.md` to document the administrator entry path, covered endpoint families, production mode, and fixture exclusion.
2. Type-check all new dynamic Expo Router paths, strict API response state, role guards, date helpers, and `OTHER` category handling.
3. Lint all created and edited mobile files without adding a test framework or UI dependency not already present in the project.
4. Verify cold-start deep links redirect signed-out users to login and ordinary users to Home while valid `ROLE_ADMIN` sessions remain in `/admin`.
5. Exercise overview refresh, user create/detail/deposit/deactivate, fund-request approve/reject, and market create/update/resolve with an administrator Bearer token.
6. Repeat representative reads and mutations with an ordinary Bearer token and confirm backend `403` responses are surfaced without rendering stale privileged data.
7. Verify failed deposit retries retain one idempotency key, fund-request conflicts remove stale rows, and failed market resolution retains the same winning outcome for retry.
8. Confirm the web administrator overview contains no hard-coded account, statistic, market, tournament, or PZC values and displays API errors instead of fixtures.
