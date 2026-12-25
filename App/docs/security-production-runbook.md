# Production Security Runbook

## Required Render configuration

Set these values in the Render service and never commit them:

| Variable | Requirement |
| --- | --- |
| `SPRING_PROFILES_ACTIVE` | `prod` |
| `SPRING_DATASOURCE_URL` | Internal JDBC URL beginning with `jdbc:postgresql://` |
| `SPRING_DATASOURCE_USERNAME` | Least-privileged application role; must own no schema objects |
| `SPRING_DATASOURCE_PASSWORD` | Independent runtime-role password |
| `SPRING_FLYWAY_USER` | Schema-owning role used only by Flyway at startup |
| `SPRING_FLYWAY_PASSWORD` | Independent migration-role password |
| `APP_ALLOWED_ORIGINS` | Exact HTTPS browser origins, comma-separated; no wildcard |
| `JWT_SECRET` | Random value of at least 32 bytes |
| `MFA_ENCRYPTION_KEY` | Independent random value of at least 32 bytes |
| `JWT_ISSUER` | Stable production issuer, for example `pryzm-api` |
| `JWT_AUDIENCE` | Stable browser-client audience, for example `pryzm-web` |
| `MAIL_ENABLED` | `true` to send email. While `false`, password reset and verification return 503 |
| `MAIL_USERNAME`, `MAIL_PASSWORD` | Brevo SMTP login and key; required when mail is enabled |
| `MAIL_FROM` | Sender address verified in Brevo, preferably on an authenticated `pryzm.ca` domain |
| `APP_WEB_BASE_URL` | HTTPS origin of the web app used in emailed links; defaults to `https://pryzm.ca` |
| `PORT` | Supplied by Render; defaults to `8080` |
| `SIGNUP_BONUS_ENABLED` | Keep `false` unless granting transferable signup credit is explicitly approved |
| `SIGNUP_BONUS_CENTS` | Positive amount no greater than `1000000`; ignored while the bonus is disabled |

`REDIS_URL` is required because production rate limiting is enabled and login and financial
operations fail closed when Redis is unavailable. Mail and news credentials are optional while
their integrations are disabled. `MAIL_ENABLED=true` also turns on fund-request notifications.

## Account recovery

- V9 adds `users.email_verified_at` and `account_tokens`. Existing accounts start unverified and
  keep full access; verification is recorded but does not gate login or trading.
- Links are single use and stored only as SHA-256 hashes. Reset links last 30 minutes and
  verification links 24 hours. A new link replaces the previous one.
- Resetting or changing a password signs out every other session. Administrators still need their
  MFA code to log in after a reset.
- After enabling mail, reset the password of a test account end to end from a real inbox. Confirm
  that Brevo click tracking, if enabled, preserves the `#token=` part of the link.

## Schema bootstrap and upgrade paths

Flyway automatic baselining is disabled. A non-empty schema without `flyway_schema_history`
must fail closed and requires an approved adoption procedure; never enable
`baseline-on-migrate` to bypass that failure.

- **New empty database:** Flyway selects `B7__complete_schema.sql` as a baseline migration,
  creates the complete V1–V7 schema, records version 7 with type `SQL_BASELINE`, and then runs
  V8 and every later versioned migration.
- **Managed database already at V1–V7:** Flyway ignores B7 and applies V8 and later migrations
  normally. Preserve the existing history exactly, including databases originally baselined at
  version 4; do not fabricate V1–V4 history rows.
- **Unmanaged non-empty database:** stop. Take a backup, inventory ownership and schema drift,
  and obtain a reviewed migration/adoption plan. Do not edit `flyway_schema_history` manually.

For a new database, provision distinct migration and runtime LOGIN roles with independent
credentials before first startup. Neither role may have `SUPERUSER`, `CREATEDB`, `CREATEROLE`,
`REPLICATION`, or `BYPASSRLS`. The migration role must own the application schema (or have
`USAGE` and `CREATE` during initial bootstrap). The runtime role must own no schema object.
B7 validates these conditions and grants only the runtime table, sequence, and function access
needed by the application.

## Sanitized restore rehearsal

Perform this procedure before every production migration and disaster-recovery change:

1. Disable production writes long enough to take a consistent PostgreSQL backup. Record its
  identifier, timestamp, PostgreSQL version, image digest, and current Flyway history.
2. Restore into an isolated PostgreSQL instance with no production ingress or third-party
  integrations. Apply the approved sanitization procedure before granting developer access;
  retain IDs, relationships, statuses, amounts, dates, and duplicate patterns needed to test
  constraints while replacing personal data and secrets.
3. Provision the same migration/runtime role split used in production. Transfer existing
  application schema, table, sequence, and trigger-function ownership to the migration role.
4. Record row counts and financial control totals for users, wallets, wallet transactions,
  trades, positions, fund requests, markets, outcomes, and audit events.
5. Before V8, audit duplicate `(user_id, outcome_id)` positions; zero wallet deltas; negative
  ledger balances; non-positive fund requests; inconsistent fund-request processing state;
  missing idempotency keys; invalid market dates/liquidity; duplicate normalized outcome
  labels; invalid winning outcomes; and invalid settled-position quantities.
6. Review V8's only automatic legacy repairs: a null/blank fund-request key becomes
  `legacy-fund-request-<id>`, and an equal market start/end advances the end by one second.
  Other ambiguous invalid data causes migration failure and requires an approved repair.
7. Start the candidate image with the production profile. Confirm Flyway connects as
  `SPRING_FLYWAY_USER`, the connection pool connects as `SPRING_DATASOURCE_USERNAME`, Flyway
  reaches the expected version, and Hibernate schema validation succeeds.
8. Verify V8 created the position uniqueness/status checks, wallet delta/balance checks,
  fund-request amount/key/state checks, market date/liquidity checks, normalized outcome-label
  uniqueness, and same-market winning-outcome foreign key.
9. Reconcile row counts and financial totals, inspect every repaired row, and exercise login,
  authenticated reads, trading, funding, market resolution, and administrator deactivation.
10. Destroy the rehearsal database and backup artifacts according to the production-data
   handling policy. Never commit dumps, credentials, or sanitized customer extracts.

## Deployment and rollback

1. Require a successful GitHub Actions `Maven verify` job for the exact commit. The job runs
  unit tests plus mandatory PostgreSQL Testcontainers migration tests with
  `./mvnw --batch-mode --no-transfer-progress verify`.
2. Enter maintenance mode, take and verify a fresh backup, and record the current image digest,
  database backup identifier, and migration checksums.
3. Deploy one instance first. Inspect Flyway history and Hibernate validation before restoring
  traffic; then exercise login, an authenticated read, a financial operation, and an
  administrator-disabled login check.
4. If migration or validation fails, stop the candidate image. Do not repair checksums, edit
  migration files already deployed, or edit `flyway_schema_history`.
5. Restore the pre-migration backup into a new database, point the previous image at it, verify
  balances and recent ledger entries, and only then restore traffic.

There is intentionally no automatic down migration. Backup restoration is the rollback path
because financial, identity, and append-only audit constraints must not be partially removed.

## Disaster recovery

1. Prefer restoring the latest verified backup to a new PostgreSQL instance, never over the
  damaged database. Recreate the migration/runtime roles and credentials first, restore as the
  migration owner, then run the candidate image so Flyway applies migrations newer than the
  backup.
2. If no database backup is usable, create an empty database owned by the migration role and
  deploy from source control. B7 plus V8 and later migrations rebuild all managed schema
  objects, constraints, indexes, functions, triggers, and runtime grants. This recovers schema,
  not lost business data.
3. Confirm the runtime role owns no objects and cannot create, alter, drop, or truncate schema
  objects. Confirm the runtime cannot read `flyway_schema_history`.
4. Reconcile backup checksums, Flyway history, row counts, wallet balances, ledger totals, and
  recent trades before DNS or service endpoints are switched.
5. Preserve the failed database and logs for investigation until incident response authorizes
  disposal.

## Key rotation and revocation

### JWT incident response

- Deactivate one account and revoke all of its existing JWTs through the administrator
  `DELETE /api/v1/users/{userId}` operation. Do not bypass the lifecycle service with a
  direct `account_enabled` update because V2 requires matching deactivation metadata.
- Revoke one account without disabling it:
  `update users set token_version = token_version + 1 where id = ?;`
- Revoke every JWT by replacing `JWT_SECRET` and restarting every instance. Existing cookies then fail signature validation.
- Preserve relevant audit records and request IDs before broader remediation.

### MFA encryption-key rotation

MFA secrets cannot be decrypted after replacing `MFA_ENCRYPTION_KEY`. Enter maintenance mode, disable administrator access, remove existing administrator MFA credentials through an approved database change, rotate the key, and require every administrator to enroll again through the controlled enrollment flow before re-enabling access. Never log or export plaintext TOTP secrets.

## Operational checks

- Confirm cookies are host-only, `Secure`, `HttpOnly`, and `SameSite=Lax`.
- Confirm a signup with `SIGNUP_BONUS_ENABLED` absent or `false` creates a zero-balance wallet and no signup-bonus ledger entry.
- Treat bonus activation as a reviewed deployment: record the approver, configured amount, deployment time, and abuse-monitoring plan, then set `SIGNUP_BONUS_ENABLED=true` and redeploy.
- After activation, confirm one disposable signup receives exactly one `SIGNUP_BONUS` ledger credit for `SIGNUP_BONUS_CENTS`, including after an idempotent retry.
- Roll back by setting `SIGNUP_BONUS_ENABLED=false` and redeploying. Disabling the switch prevents future credits but does not reverse existing credits.
- Confirm responses hide exception messages and stack traces.
- Confirm `spring.jpa.hibernate.ddl-auto=validate` and Flyway are active in production.
- Confirm administrator deactivation returns `204 No Content` but retains the user row,
  wallet, wallet ledger, trades, positions, fund requests, and audit history.
- Confirm the deactivated username and email use the deterministic ID-based tombstone,
  roles and MFA credentials are removed, and an otherwise valid old JWT receives `401`.
- Confirm self-deactivation and attempted deactivation of the final enabled administrator
  each return `409 Conflict`.
- Confirm repeat deactivation requests return `204 No Content` without creating another
  lifecycle audit event.
- Confirm administrator-created accounts reject any role other than `ROLE_USER` and
  `ROLE_ADMIN`. Creating an account with `ROLE_ADMIN` must require a current valid TOTP from
  the acting administrator and emit `USER_CREATE_ADMIN` without recording identity or MFA data.
- Confirm direct `DELETE FROM users` is rejected by `users_no_delete` and leaves related
  records intact. Account reactivation is not supported; use backup restoration and an
  approved repair procedure for administrative recovery rather than editing tombstones.
- Connect using the runtime role and confirm required application DML and identity-sequence
  access work, but `CREATE TABLE`, `ALTER TABLE`, `DROP TABLE`, trigger creation/removal, and
  `TRUNCATE` are denied. Confirm the runtime role owns no application object and has no elevated
  PostgreSQL role attributes.
- Connect using the migration role on a restored backup and confirm `TRUNCATE` of users,
  wallets, wallet transactions, fund requests, trades, positions, and audit events is rejected
  by the statement-level history guards.
- Confirm the container runs as UID/GID `10001`, writes temporary files only under `/tmp`, and passes its health check.
- Generate a CycloneDX SBOM and run Maven and container vulnerability scans in CI before deployment. The repository CI workflow must remain a required branch check.
- Rehearse backup restoration, migration, rollback, JWT revocation, MFA re-enrollment, and administrator lockout recovery before opening production traffic.
