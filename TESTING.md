# Testing Report — Smart Appointment Management System

**Document type:** Formal test report  
**Project:** Sakina — Smart Appointment Management System  
**Stack:** Next.js 15, React 19, TypeScript, Supabase, Vitest, pgTAP  
**Status:** Passed (application suite); database suite prepared and pending execution in a Docker-enabled environment

---

## 1. Executive Summary

The application test suite comprises **11 test files and 55 test cases**, all passing. The suite covers domain time rules, booking invariants, authentication, internationalization, the four GoF patterns, repository contracts, and the end-to-end booking lifecycle. Type checking and the production build also pass.

A clean staged-tree checkout was verified with `npm ci`, `npm run build`, and `npm run test:run`; all succeeded without a local `.env.local`.

The Supabase database suite contains **4 pgTAP files with 54 assertions**. It was not executed in the sandbox because Docker and the Supabase CLI are unavailable; the SQL was parsed and executed against a PostgreSQL engine by the database workstream.

---

## 2. Scope and Objectives

The testing effort verifies:

1. Booking correctness: conflict prevention, slot membership, idempotency, cancellation cutoff, and status transitions.
2. Authorization: patient, doctor, and administrator boundaries.
3. Availability: clinic timezone handling, half-open intervals, blocked ranges, and booked slots.
4. Design pattern behavior: notification creation, channel delivery, event publication, and AI provider adaptation.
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
        │ pgTAP (Supabase)            │  RLS, RPC, exclusion constraint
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
| pgTAP | PostgreSQL/Supabase test harness |
| Supabase CLI | Local database and `supabase test db` |

Test configuration: `vitest.config.ts`  
Setup: `tests/setup.ts`  
Server-only mock: `tests/mocks/server-only.ts`

---

## 5. Test Inventory

### 5.1 Unit Tests

| File | Coverage Focus |
|------|----------------|
| `tests/unit/auth.test.ts` | Demo login, registration, duplicate email, guest session |
| `tests/unit/booking.test.ts` | Conflict rejection, exact slot membership, idempotent replay, cutoff, idempotent cancellation |
| `tests/unit/i18n-doctor-data.test.ts` | Arabic, English, and Turkish localization of doctors, services, and UI strings |
| `tests/unit/time.test.ts` | Clinic timezone conversion, half-open overlap, month boundaries, weekday calculation |
| `tests/unit/ai-service.test.ts` | Guardrail short-circuiting, mock provider fallback, localization |
| `tests/unit/patterns/factory-method.test.ts` | Event-to-notification-draft mapping per event type |
| `tests/unit/patterns/strategy.test.ts` | Injected channels, failure isolation, missing-channel handling |
| `tests/unit/patterns/observer.test.ts` | Multi-subscriber delivery, failure isolation, unsubscribe |
| `tests/unit/patterns/adapter.test.ts` | OpenAI/Gemini request-response mapping, mock provider, emergency/diagnosis guardrails, PII redaction |

### 5.2 Contract Tests

| File | Coverage Focus |
|------|----------------|
| `tests/contract/appointment-repository.test.ts` | Atomic create, overlap conflict, adjacent ranges, idempotency replay and reuse, reschedule conflict, cancellation release |

### 5.3 Integration Tests

| File | Coverage Focus |
|------|----------------|
| `tests/integration/booking-service.test.ts` | Full booking lifecycle, audit and notification side effects, approval, rejection, cancellation, rescheduling, completion, no-show, forbidden actions, invalid transitions |

### 5.4 Database Tests (pgTAP)

| File | Assertions | Coverage Focus |
|------|------------|----------------|
| `supabase/tests/0001_rls.test.sql` | 14 | Patient/doctor/admin row isolation, role protection, direct DML denial, public catalog reads |
| `supabase/tests/0002_booking.test.sql` | 12 | Booking RPC, overlap rejection, adjacent slot, idempotency, cancellation release, cutoff |
| `supabase/tests/0003_events.test.sql` | 12 | Append-only audit, one event per mutation, privacy of busy ranges |
| `supabase/tests/0004_schedule.test.sql` | 16 | Atomic schedule replacement, ownership checks, admin override, full replacement semantics |

---

## 6. Results Summary

### 6.1 Application Suite

```
Test Files  11 passed (11)
Tests       55 passed (55)
Duration    ~11s
```

### 6.2 Static Quality Gates

| Gate | Command | Result |
|------|---------|--------|
| TypeScript | `npm run typecheck` | Passed (exit 0) |
| Unit + integration tests | `npm run test:run` | 11 files / 55 tests passed |
| Coverage | `npm run test:coverage` | Thresholds passed |
| Production build | `npm run build` | Passed; all routes compiled |
| Environment validation | `npm run env:check` | Passed in static mode |
| Clean public checkout | `npm ci && npm run build && npm run test:run` | Passed |
| Database tests | `npm run test:db` | Not executed (no Docker/Supabase CLI in sandbox) |

### 6.3 Coverage

```
Statements : 56.45%
Branches   : 42.25%
Functions  : 56.56%
Lines      : 58.99%
```

Coverage is deliberately concentrated on correctness-critical code. Translation dictionaries, seed data, and the Supabase adapter are excluded from the unit coverage gate because they are either declarative or covered by database tests.

### 6.4 Critical-Path Coverage Gates

| Path | Gate | Actual |
|------|------|--------|
| `lib/services/booking.ts` | 75% lines | 80% |
| `lib/services/availability.ts` | 85% lines | 91% |
| `lib/events/**` | 90% lines | 100% |
| `lib/notifications/**` | 85% lines | 100% |
| `lib/ai/**` | 70% lines | 90% |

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

1. `npm run test:db` was not executed in the sandbox; it requires Docker and the Supabase CLI.
2. The Supabase adapter is not exercised by the JavaScript test suite; its correctness is delegated to the RPC and pgTAP coverage.
3. The notification outbox has no external delivery worker; delivery is simulated in-process.
4. `appointment_events` is readable by administrators only; patients and doctors do not receive a timeline in Supabase mode.
5. Guest booking is intentionally unsupported in Supabase mode.
6. `.github/` is excluded from the public repository, so continuous integration is replaced by the local `npm run verify` gate or Vercel Git integration.

---

## 11. Release Sign-Off

| Gate | Command | Result |
|------|---------|--------|
| TypeScript | `npm run typecheck` | Passed |
| Unit and integration | `npm run test:run` | 11 files / 55 tests passed |
| Coverage | `npm run test:coverage` | Gates passed; 58.99% lines overall |
| Production build | `npm run build` | Passed |
| Environment check | `npm run env:check` | Passed in static mode |
| Database suite | `npm run test:db` | Pending Docker-enabled environment |
| Clean public checkout | `npm ci && npm run build && npm run test:run` | Passed |
| Repository hygiene | `git ls-files` contains no internal files | Verified |

---

## 12. Reproducibility

```bash
npm ci
cp .env.example .env.local
# Set AUTH_SECRET
npm run verify
```

Database suite:

```bash
npm run db:start
npm run db:reset
npm run db:seed
npm run test:db
```
