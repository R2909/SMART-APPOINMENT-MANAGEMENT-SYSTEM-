# Testing Report — Smart Appointment Management System

**Document type:** Formal test report  
**Project:** Sakina — Smart Appointment Management System  
**Stack:** Next.js 15, React 19, TypeScript, Supabase, Vitest, pgTAP  
**Status:** Passed (application suite 35 files / 336 tests); Supabase Cloud migrations `0001`–`0011` applied and pgTAP verified on cloud (71 assertions via MCP + 6-case probe for 0006); local Node pgTAP runner not yet used (connection strings empty; not automated in CI)

---

## 1. Executive Summary

The application test suite comprises **35 test files and 336 test cases**, all passing. The suite covers domain time rules, booking invariants, authentication, internationalization, the eight GoF patterns (Factory Method, Strategy, Observer, Adapter, Facade, Template Method, Singleton, Command), AI action/policy/provider/session/verify behavior, database-runner helpers, repository contracts and concurrency, notification identity, admin bulk review, CSV reports, and the end-to-end booking lifecycle. Type checking and the production build also pass.

A clean staged-tree checkout was verified with `npm ci`, `npm run build`, and `npm run test:run`; all succeeded without a local `.env.local`.

The Supabase database suite contains **6 pgTAP files with 77 assertions** (`supabase/tests/*.sql`). `npm run test:db` runs `scripts/run-db-tests.mjs`, a pure-Node runner that connects to Supabase Cloud with `pg` (node-postgres). It prefers `DIRECT_URL` (direct port-5432 session connection) and falls back to `DATABASE_URL`, warning when the chosen URL looks like a pooler (port 6543 or pooler host). Before connecting it validates every test file: each must contain `BEGIN` and end with `ROLLBACK;`, rejecting `COMMIT` or `ROLLBACK TO` outside comments. TAP evaluation requires a `1..N` plan, `ok` count equal to the plan, zero failures, and non-empty TAP output; statement/lock/query timeouts default to 60s/15s/90s (env-overridable). It does not use Docker, a local Supabase stack, or a CLI container, and requires cloud migrations and the pgTAP extension (migration `0001` installs it into `extensions`; the runner auto-creates it if absent). The Node runner has not yet been used against cloud because both connection strings are currently empty, and CI does not run the database suite automatically. On 2026-12-18 migrations `0001`–`0011` were applied to the single Supabase Cloud project via Supabase MCP (9 migrations in history, 11 public tables, catalog seeded: 6 doctors / 8 services / 5 departments / 30 availability rules / 1 clinic setting; test fixtures rolled back leaving 0 profiles/appointments/events). pgTAP `0001`–`0005` (71 assertions) passed via Supabase MCP, and `0006` (6 assertions) passed an equivalent transactional probe; the `throws_ok` arity in tests 0001–0003 was fixed to pass an explicit error message `null`.

---

## 2. Scope and Objectives

The testing effort verifies:

1. Booking correctness: conflict prevention, slot membership, idempotency, cancellation cutoff, and status transitions.
2. Authorization: patient, doctor, and administrator boundaries.
3. Availability: clinic timezone handling, half-open intervals, blocked ranges, and booked slots.
4. Design pattern behavior: notification creation, channel delivery, event publication, AI provider adaptation, booking-flow facade aggregation, CSV report template/injection guard, process-wide runtime singleton, and command-based bulk admin review.
5. Data-access contracts: atomic `createIfSlotFree`, replay, conflict, reschedule rejection, and cancellation release.
6. Database security: RLS policies, RPC authorization, exclusion constraints, and append-only audit events.
7. Build reproducibility: a clean public checkout installs, builds, and tests without private files.

Out of scope for this report:

- Real email/SMS provider delivery.
- Live AI provider evaluation.
- Browser end-to-end automation and visual regression testing.

---

## 3. Test Strategy

```
        ┌─────────────────────────────┐
        │ Manual / smoke (browser)    │  booking, admin, doctor, AI, RTL
        ├─────────────────────────────┤
        │ pgTAP (Supabase Cloud)      │  RLS, RPC, exclusion constraint
        ├─────────────────────────────┤
        │ Integration (services)      │  booking lifecycle, authorization
        ├─────────────────────────────┤
        │ Contract (repositories)     │  atomic booking contract
        ├─────────────────────────────┤
        │ Unit (domain + patterns)    │  time, auth, i18n, patterns, AI
        └─────────────────────────────┘
```

The strategy follows the test pyramid. Critical correctness paths receive both unit and integration coverage. Database security is tested at the SQL layer because RLS and exclusion constraints cannot be faithfully simulated in a JavaScript environment.

---

## 4. Environment and Tools

| Tool | Version / Role |
|------|----------------|
| Node.js | >= 22.20.0 |
| Vitest | 5.1.2 |
| @testing-library/react | UI interaction support |
| jsdom | Browser-like test environment |
| @vitest/coverage-v8 | Coverage reporting |
| pgTAP | PostgreSQL/Supabase test harness (extensions schema) |
| node-postgres (`pg`) | Pure-Node pgTAP runner (`scripts/run-db-tests.mjs`) against Supabase Cloud via `DIRECT_URL` (preferred) / `DATABASE_URL` fallback; no Docker or local stack |
| Supabase CLI | Pinned `npx --yes supabase@3.7.0`, used only by `db:link` and `db:push` (not the test runner) |

Test configuration: `vitest.config.ts`  
Setup: `tests/setup.ts`  
Server-only mock: `tests/mocks/server-only.ts`

---

## 5. Test Inventory

### 5.1 Unit Tests

30 unit files:

| File | Coverage Focus |
|------|----------------|
| `tests/unit/ai-action.test.ts` | Server action question-budget cookie enforcement, signed-cookie trust, missing-secret fallback to history, cookie catch-up, guardrail replies exempt from budget |
| `tests/unit/ai-policy.test.ts` | Conversation limits, handoff thresholds, question counting, question-budget cookie policy |
| `tests/unit/ai-providers.test.ts` | Gemini-only provider factory (null without key, `GeminiAdapter` with key) |
| `tests/unit/ai-session.test.ts` | Signed question-budget cookie helpers (HMAC-SHA256 with `AUTH_SECRET`; tampered/unsigned/wrong-secret/expired cookies rejected; increments stay signed) |
| `tests/unit/ai-service.test.ts` | Guardrail short-circuiting, conversation limits, unavailable fallback, localization, PII redaction including truncated phone prefixes in history and current message |
| `tests/unit/ai-verify.test.ts` | Output verification rejects empty/oversized/unsafe claims (including mixed refusal+diagnosis claims) and accepts normal guidance |
| `tests/unit/appointment-expiry.test.ts` | Pending expiry mapping, 48h TTL clamp, stale-hold sweeps, cron authorization |
| `tests/unit/auth.test.ts` | Static login, registration, duplicate email, guest session |
| `tests/unit/availability-draft.test.ts` | Weekly draft build/validation, payload mapping, diffing, server field errors |
| `tests/unit/availability-editor.test.tsx` | Availability editor prefill, dirty gating, time-range validation, confirmation flow |
| `tests/unit/booking.test.ts` | Conflict rejection, exact slot membership, idempotent replay, cutoff, idempotent cancellation |
| `tests/unit/check-env.test.ts` | Env checker accepts publishable key/legacy alias, rejects missing/mismatched keys, never echoes secrets |
| `tests/unit/doctor-schedule.test.ts` | Schedule replacement authorization, validation, ownership resolution |
| `tests/unit/env.test.ts` | Production fail-closed rules, publishable key naming/legacy alias, Gemini model defaulting |
| `tests/unit/i18n-doctor-data.test.ts` | Arabic, English, and Turkish localization of doctors, services, and UI strings |
| `tests/unit/notification-outbox.test.ts` | Notification record mapping and `patient_id` persistence in the Supabase outbox |
| `tests/unit/patient-account.test.ts` | Patient appointment dashboard counters without overlap |
| `tests/unit/run-db-tests.test.ts` | 36 pure tests for runner helpers: TAP evaluation, result extraction, error sanitization, connection preference (`DIRECT_URL` over `DATABASE_URL`, pooler warning), timeouts, SQL file validation |
| `tests/unit/store-lock.test.ts` | Per-key async store lock serialization, isolation, and release on error |
| `tests/unit/time.test.ts` | Clinic timezone conversion, half-open overlap, month boundaries, weekday calculation |
| `tests/unit/patterns/factory-method.test.ts` | Event-to-notification-draft mapping per event type |
| `tests/unit/patterns/strategy.test.ts` | Injected channels, failure isolation, missing-channel handling |
| `tests/unit/patterns/observer.test.ts` | Multi-subscriber delivery, failure isolation, unsubscribe |
| `tests/unit/patterns/adapter.test.ts` | Gemini request-response mapping, prompt building, emergency/diagnosis guardrails, PII redaction |
| `tests/unit/patterns/facade.test.ts` | Booking wizard data aggregation and localization, doctor booking context with availability, missing/deactivated doctors, no-services doctor |
| `tests/unit/patterns/template-method.test.ts` | Fixed report hook order, validation before hooks, BOM/header/CRLF CSV output, filename sanitization, RFC 4180 quoting, CSV formula-injection guard, filter normalization |
| `tests/unit/patterns/singleton.test.ts` | Process-wide `AppRuntime` instance, memoized repositories/event bus via container, reset behavior, survival across module reload (`globalThis`) |
| `tests/unit/patterns/command.test.ts` | Approve/reject/cancel command delegation, invoker outcome mapping, non-throwing rejection capture, sequential execution, empty batch |
| `tests/unit/reports.test.ts` | Appointments/outbox CSV rows and clinic-date filtering, defaults, authorization before dispatch, unknown kinds, invalid filters mapped to `INVALID_INPUT` with no CSV body |
| `tests/unit/reports-route.test.ts` | Admin CSV download headers, outbox route, 400 invalid range, 401/403/404 responses without CSV leakage |

### 5.2 Contract Tests

2 contract files:

| File | Coverage Focus |
|------|----------------|
| `tests/contract/appointment-concurrency.test.ts` | Concurrent `createIfSlotFree` race: one winner, idempotent replay collapse, per-doctor keying, no leaked locks |
| `tests/contract/appointment-repository.test.ts` | Atomic create, overlap conflict, adjacent ranges, idempotency replay and reuse, reschedule conflict, cancellation release |

### 5.3 Integration Tests

3 integration files:

| File | Coverage Focus |
|------|----------------|
| `tests/integration/booking-service.test.ts` | Full booking lifecycle, reschedule status rules by actor, audit and notification side effects, approval, rejection, cancellation, completion, no-show, forbidden actions, invalid transitions |
| `tests/integration/notification-outbox-identity.test.ts` | Outbox identity through the real event bus: legacy null/empty owner handling and no cross-patient leakage |
| `tests/integration/admin-bulk-review.test.ts` | Bulk approve/reject Command flow: sequential per-item outcomes, validated reason, failures not aborting the batch, unexpected error mapping to `UNAVAILABLE`, auth/role/schema rejection, bulk schema coercion |

### 5.4 Database Tests (pgTAP)

6 files / 77 assertions:

| File | Assertions | Coverage Focus |
|------|------------|----------------|
| `supabase/tests/0001_rls.test.sql` | 14 | Patient/doctor/admin row isolation, role protection, direct DML denial, public catalog reads |
| `supabase/tests/0002_booking.test.sql` | 12 | Booking RPC, overlap rejection, adjacent slot, idempotency, cancellation release, cutoff |
| `supabase/tests/0003_events.test.sql` | 12 | Append-only audit, one event per mutation, privacy of busy ranges |
| `supabase/tests/0004_schedule.test.sql` | 16 | Atomic schedule replacement, ownership checks, admin override, full replacement semantics |
| `supabase/tests/0005_pending_expiry.test.sql` | 17 | Stale pending sweeps, slot reuse, pending deadline lifecycle, confirmed rows never swept, service-role-only sweeper |
| `supabase/tests/0006_reschedule_status.test.sql` | 6 | Reschedule status preservation by actor (admin/doctor/patient), pending preservation, non-owner denial |

---

## 6. Results Summary

### 6.1 Application Suite

```
Test Files  35 passed (35)
Tests       336 passed (336)
```

### 6.2 Static Quality Gates

| Gate | Command | Result |
|------|---------|--------|
| TypeScript | `npm run typecheck` | Passed (exit 0) |
| Unit + contract + integration tests | `npm run test:run` | 35 files / 336 tests passed |
| Coverage | `npm run test:coverage` | Thresholds passed |
| Production build | `npm run build` | Passed; all routes compiled |
| Environment validation | `npm run env:check` | Passed in static mode |
| Clean public checkout | `npm ci && npm run build && npm run test:run` | Passed |
| Database tests | `npm run test:db` | Node runner pending (`DATABASE_URL`/`DIRECT_URL` empty); Supabase Cloud verified via MCP on 2026-12-18: migrations 0001–0011 applied, pgTAP 0001–0005 (71 assertions) passed + 0006 6-case probe passed; no Docker; CI does not run it automatically |

### 6.3 Coverage

```
Statements : 76.66%
Branches   : 68.3%
Functions  : 73.79%
Lines      : 78.68%
```

Thresholds are enforced by `npm run test:coverage` and passed. Coverage is deliberately concentrated on correctness-critical code; translation dictionaries, seed data, and the Supabase adapter are excluded from the unit coverage gate because they are either declarative or covered by database tests.

### 6.4 Critical-Path Coverage Gates

| Path | Gate | Actual |
|------|------|--------|
| `lib/services/booking.ts` | 75% lines | 79.87% |
| `lib/services/availability.ts` | 85% lines | 93.44% |
| `lib/events/**` | 90% lines | Threshold passed |
| `lib/notifications/**` | 85% lines | Threshold passed |
| `lib/ai/**` | 70% lines | 100% |

---

## 7. Requirement Traceability

| PDF Requirement | Evidence |
|-----------------|----------|
| PDF-01 View doctors, services, and available times | `i18n-doctor-data.test.ts`, availability unit and integration tests, manual catalog check |
| PDF-02 Create, update, and cancel appointments | `booking.test.ts`, `booking-service.test.ts` |
| PDF-03 Prevent appointment conflicts | `booking.test.ts`, repository contract test, pgTAP booking test |
| PDF-04 Patient / doctor / admin roles | Auth tests, integration authorization matrix, pgTAP RLS test |
| PDF-05 Next.js + TypeScript + layered/MVC | Type check, architecture review, contract tests |
| PDF-06 Supabase + RLS + database conflict prevention | pgTAP RLS and booking tests, exclusion constraint |
| PDF-07 Vercel deployment | Production build, deployment documentation |
| PDF-08 Factory Method for notifications | `patterns/factory-method.test.ts` |
| PDF-09 Strategy for email/SMS channels | `patterns/strategy.test.ts` |
| PDF-10 Observer for appointment events | `patterns/observer.test.ts` |
| PDF-11 Adapter for AI providers | `patterns/adapter.test.ts` |
| PDF-12 AI guides, never diagnoses or treats | AI service and guardrail tests |
| PDF-13 Admin manages doctors, services, and appointments | Integration tests and manual admin verification |
| PDF-14 System checks confirmation and availability | Booking service tests, pgTAP booking tests |
| Assignment 1 — Facade + Template Method | `patterns/facade.test.ts`, `patterns/template-method.test.ts`, `reports.test.ts`, `reports-route.test.ts` |
| Assignment 2 — Singleton + Command | `patterns/singleton.test.ts`, `patterns/command.test.ts`, `admin-bulk-review.test.ts` |

---

## 8. Critical Scenario Validation

### 8.1 Double Booking

1. An available slot is selected for doctor `d1`.
2. Patient A books the slot.
3. Patient B attempts an overlapping booking.
4. Result: `SLOT_TAKEN`; exactly one active appointment remains.
5. In Supabase mode, the exclusion constraint is the final arbiter.

### 8.2 Idempotency

1. A booking request is submitted with key `K`.
2. The same key and payload are retried.
3. Result: the original appointment is returned; no duplicate row is created.
4. The same key with a different fingerprint is rejected with `IDEMPOTENCY_KEY_REUSED`.

### 8.3 Cancellation Cutoff

1. A confirmed appointment less than 24 hours away is selected.
2. A patient attempts cancellation.
3. Result: `CUTOFF_PASSED`; the status remains unchanged.
4. Administrator cancellation remains permitted.

### 8.4 Timezone and Intervals

1. Clinic-local dates are interpreted in `Asia/Riyadh`.
2. A secondary `Europe/Istanbul` time is displayed where relevant.
3. Half-open intervals `[start, end)` allow adjacent bookings and reject partial overlap.

### 8.5 Authorization Matrix

| Actor | Own Appointment | Other Patient | Other Doctor | Admin Actions |
|-------|-----------------|---------------|--------------|---------------|
| Patient | Read, cancel before cutoff | Denied | Denied | Denied |
| Doctor | Read, complete, no-show | Denied | Denied | Denied |
| Admin | Read, cancel, approve, reject | Allowed | Allowed | Allowed |
| Anonymous | Denied | Denied | Denied | Denied |

---

## 9. Manual QA Checklist

- [ ] Landing page renders in Arabic RTL, English LTR, and Turkish LTR.
- [ ] Language selection persists across navigation.
- [ ] Doctor catalog filters by department, session type, and gender.
- [ ] Booking wizard completes service → doctor → slot → details → review.
- [ ] New booking appears as `pending`.
- [ ] Admin approval changes the status to `confirmed`.
- [ ] Patient cancellation before 24 hours returns the slot to availability.
- [ ] Patient cancellation inside 24 hours is rejected.
- [ ] Doctor sees only their own appointments.
- [ ] Doctor schedule update changes available slots.
- [ ] Admin can activate and deactivate doctors and services.
- [ ] Notification outbox displays generated records.
- [ ] Assistant refuses diagnosis and escalates emergencies.
- [ ] Keyboard-only navigation works and focus is visible.
- [ ] Layouts at 375, 768, and 1280 px do not overflow.

---

## 10. Known Limitations and Open Items

1. `npm run test:db` runs the pure-Node pgTAP runner (`scripts/run-db-tests.mjs`) with `pg` against Supabase Cloud, preferring `DIRECT_URL` and falling back to `DATABASE_URL`; both are currently empty, so this Node runner has not yet been used against cloud. It validates test files (`BEGIN`/trailing `ROLLBACK;`, no `COMMIT`/`ROLLBACK TO` outside comments) and enforces TAP plan/ok-count/failure checks with default timeouts 60s/15s/90s (env-overridable). No Docker or local Supabase stack is used, and CI does not currently run the database suite automatically. On 2026-12-18 migrations `0001`–`0011` were applied to the single Supabase Cloud project via Supabase MCP (9 migrations in history, 11 public tables, catalog seeded: 6 doctors / 8 services / 5 departments / 30 availability rules / 1 clinic setting; test fixtures rolled back leaving 0 profiles/appointments/events). pgTAP `0001`–`0005` (71 assertions) passed via Supabase MCP and `0006` (6 assertions) passed an equivalent transactional probe.
2. The Supabase adapter is not exercised by the JavaScript test suite; its correctness is delegated to the RPC and pgTAP coverage (verified on Supabase Cloud via MCP on 2026-12-18: 0001–0005 = 71 assertions passed; 0006 = 6-case probe passed).
3. The notification outbox has no external delivery worker; delivery is simulated in-process.
4. `appointment_events` is readable by administrators only; patients and doctors do not receive a timeline in Supabase mode.
5. Guest booking is intentionally unsupported in Supabase mode.
6. `.github/` is included in the repository with `.github/workflows/ci.yml`, which runs typecheck, tests, and build on push and pull requests to `master` (a deploy job is gated by `vars.VERCEL_ENABLED == 'true'`). Running the local `npm run verify` gate is still recommended before pushing.

---

## 11. Release Sign-Off

| Gate | Command | Result |
|------|---------|--------|
| TypeScript | `npm run typecheck` | Passed |
| Unit, contract, and integration | `npm run test:run` | 35 files / 336 tests passed |
| Coverage | `npm run test:coverage` | Gates passed; 78.68% lines overall |
| Production build | `npm run build` | Passed |
| Environment check | `npm run env:check` | Passed in static mode |
| Database suite | `npm run test:db` / MCP | CI: not automated; Node runner pending `DATABASE_URL`/`DIRECT_URL`; cloud migrations 0001–0011 applied 2026-12-18; pgTAP 0001–0005 passed via MCP (71 assertions) + 0006 probe passed |
| Clean public checkout | `npm ci && npm run build && npm run test:run` | Passed |
| Repository hygiene | `git ls-files` contains no internal files | Verified |

---

## 12. Reproducibility

```bash
npm ci
touch .env.local
# Set AUTH_SECRET
npm run verify
```

Database suite (Supabase Cloud only; no Docker/local stack). `db:link` and `db:push` use pinned `npx --yes supabase@3.7.0`; `test:db` uses the pure-Node `pg` runner, preferring `DIRECT_URL` and falling back to `DATABASE_URL` (migrations applied; pgTAP extension available, auto-created by the runner if absent):

```bash
npm run db:link
npm run db:push
npm run db:seed
npm run test:db
```

### Pre-release database gate (#20)

`scripts/automation/verify.sh` now runs `npm run test:db` (the pure-Node pgTAP
runner against Supabase Cloud) whenever `DIRECT_URL` or `DATABASE_URL` is set
in the environment or in `.env.local`. Runs without a connection string print
an explicit skip line, so the step cannot fail silently when credentials are
configured; any failing pgTAP assertion fails the gate and blocks release.
