## Plan: Harden Trade Error Handling

Implement all four agreed fixes: use the authenticated `User` directly, standardize security-filter 401/403 JSON, recover narrowly from trade idempotency races, and write trade audit records atomically in the same database transaction. No outbox or schema migration is needed because the final audit sink is the same PostgreSQL database.

### Phase 1 — Standardize HTTP identity and security errors
1. Refactor `src/main/java/com/betting/backend/trades/TradeController.java` to accept `@AuthenticationPrincipal User` in buy/sell methods, remove `Principal`, `UserRepository`, and controller-level `AuditService` dependencies, and retain the order rate-limit → scope idempotency key → invoke service → return no-store 201.
2. Add a shared API-error body factory in the config package that produces the existing `{timestamp, status, error, message, code}` contract; refactor `GlobalExceptionHandler` to use it without changing existing business-error statuses or messages.
3. Add a JSON security error handler implementing both `AuthenticationEntryPoint` and `AccessDeniedHandler`, using Jackson plus the shared body factory. Return `401/AUTHENTICATION_REQUIRED` for missing, expired, or invalid authentication; return `403/CSRF_INVALID` for `CsrfException`; return `403/ACCESS_DENIED` for authenticated authorization failures. Set JSON content type and `Cache-Control: no-store`.
4. Register it in `SecurityConfig.filterChain()` while preserving existing security behavior.

### Phase 2 — Make trade execution and audit atomic
5. Add a `TradeMutationExecutor` service. Move locked, state-changing buy/sell workflows into its `@Transactional` methods.
6. Add a transaction-bound `AuditService` entry point with REQUIRED or MANDATORY propagation; keep existing `REQUIRES_NEW` behavior for unrelated flows. Audit failure rolls back the trade.
7. Convert `TradeServiceImpl` commands into non-transactional coordinators that validate, check replay, invoke the executor, and recover races.

### Phase 3 — Recover genuine idempotency races
8. Catch `DataIntegrityViolationException` only outside the rolled-back executor transaction. Reload by key, return a matching winner, reject mismatched intent, and rethrow unrelated integrity errors.
9. Keep the unique constraint and market lock as concurrency authorities. Never globally map all integrity violations to 409.

### Phase 4 — Tests and verification
10. Update `TradeControllerRateLimitTest` for direct authenticated `User` arguments.
11. Expand security and JWT tests for structured 401/403 responses.
12. Add coordinator/executor unit coverage for replay, race recovery, audit, ordering, and unrelated integrity errors.
13. Add Docker-optional PostgreSQL concurrency coverage.
14. Run focused tests, full Maven tests, and Java diagnostics.

### Decisions
- Implement all four fixes.
- Audit rows join the trade transaction; no outbox or migration.
- Replays do not create duplicate audit rows.
- Security errors retain the existing API error fields.
- Unrelated integrity violations remain server errors.
