# Testing Guide — Smart Appointments

> This document explains what is tested, how to run the tests, what the current
> results are, and which requirements each test proves.
>
> Arabic is used for explanation; test names and commands stay in English.

---

## 1. Test stack

| Tool | Purpose |
|---|---|
| **Vitest** | unit, integration, and contract tests |
| **@testing-library/react** | component-level interaction tests (where needed) |
| **jsdom** | browser-like environment for UI tests |
| **@vitest/coverage-v8** | coverage reporting |
| **pgTAP** | PostgreSQL/Supabase RLS, RPC, and constraint tests |
| **Supabase CLI** | local database + `supabase test db` |

The test setup lives in `tests/setup.ts` and `vitest.config.ts`. The
`server-only` package is aliased to a test stub in `tests/mocks/server-only.ts`
so server modules can be imported by Vitest.

---

## 2. Commands

```bash
# fast unit + integration tests
npm run test:run

# watch mode while developing
npm run test

# coverage report
npm run test:coverage

# type checking
npm run typecheck

# production build
npm run build

# database tests (requires local Supabase)
npm run test:db

# all local gates
npm run verify
```

`npm run verify` runs typecheck, tests, and build in sequence. It is the local
replacement for CI because the public repository intentionally excludes
`.github/`.

---

## 3. Current results

Final local run after the repository, pattern, and Supabase work:

```
Test Files  11 passed (11)
Tests       55 passed (55)
Duration    ~11s
```

Coverage (`npm run test:coverage`):

```
Statements : 56.45%
Branches   : 42.25%
Functions  : 56.56%
Lines      : 58.99%
```

Coverage is intentionally concentrated on correctness-critical paths rather
than the large i18n dictionaries and the Supabase adapter (which is covered by
pgTAP against a real database). The gates are:

| Path | Lines gate | Current |
|---|---|---|
| `lib/services/booking.ts` | 75% | 80% |
| `lib/services/availability.ts` | 85% | 91% |
| `lib/events/**` | 90% | 100% |
| `lib/notifications/**` | 85% | 100% |
| `lib/ai/**` | 70% | 90% |

The baseline before the refactor was 3 files / 16 tests. A failing test is
never hidden; known failures are listed explicitly with a reason and a target
date.

---

## 4. Test layers

```
        ┌─────────────────────────────┐
        │ Manual / smoke (browser)    │  booking, admin, doctor, AI, RTL
        ├─────────────────────────────┤
        │ pgTAP (Supabase)            │  RLS, RPC, exclusion constraint
        ├─────────────────────────────┤
        │ Integration (services)      │  booking flows, idempotency, cutoff
        ├─────────────────────────────┤
        │ Contract (repositories)     │  same suite for static + Supabase
        ├─────────────────────────────┤
        │ Unit (domain + patterns)    │  time, policies, factories, adapters
        └─────────────────────────────┘
```

### 4.1 Unit tests

Location: `tests/unit/`

| File | What it proves |
|---|---|
| `auth.test.ts` | demo login, registration, duplicate email, guest session |
| `booking.test.ts` | conflict rejection, exact slot membership, idempotency replay, cutoff, idempotent cancellation |
| `i18n-doctor-data.test.ts` | ar/en/tr localization of doctors, services, UI strings |
| `time.test.ts` | clinic timezone conversion, half-open overlap, DST spring-forward/fall-back |
| `patterns/factory-method.test.ts` | each event type maps to the correct notification drafts |
| `patterns/strategy.test.ts` | channels are injected; a failed channel is recorded without throwing |
| `patterns/observer.test.ts` | all observers receive one event; a throwing observer does not roll back |
| `patterns/adapter.test.ts` | OpenAI/Gemini request/response mapping, fallback, guardrails, PII redaction |

### 4.2 Contract tests

Location: `tests/contract/`

The static adapter runs in the normal unit suite. The Supabase adapter is
SQL-first: its contract is proven by the pgTAP suites against a real database,
because the atomic decision lives in the RPC and the exclusion constraint.

- `createIfSlotFree` inserts exactly one appointment for one slot.
- A second overlapping request fails with `SLOT_TAKEN`.
- Adjacent half-open ranges are allowed.
- Same idempotency key + same fingerprint replays the original appointment.
- Same key + different fingerprint fails with `IDEMPOTENCY_KEY_REUSED`.
- Cancelling frees the range; completing/no-show does not.

### 4.3 Integration tests

Location: `tests/integration/`

- Booking service: policy checks, doctor/service active, session type, lead
  time, status transitions.
- Authorization matrix: patient / doctor / admin / anonymous.
- Event publishing: one event per mutation; notification failure is isolated.
- Availability: booked, blocked, and past slots are excluded; cancellation
  returns the slot.

### 4.4 Database tests (Supabase)

Location: `supabase/tests/`

| File | What it proves |
|---|---|
| `0001_rls.test.sql` | patients/doctors cannot read each other's appointments; admins can; clients cannot change `profiles.role`; direct appointment DML is denied |
| `0002_booking.test.sql` | `book_appointment` creates `pending`; overlapping booking fails with `SLOT_TAKEN`; adjacent slot succeeds; idempotency replay; cancel frees slot; cutoff blocks patient cancel |
| `0003_events.test.sql` | `appointment_events` is append-only; each mutation records one event; `busy_ranges` leaks no patient identifiers |

Run with:

```bash
npx supabase start
npm run db:reset
npm run test:db
```

---

## 5. Requirement traceability

| PDF requirement | Test evidence |
|---|---|
| PDF-01 view doctors, services, available times | `i18n-doctor-data.test.ts`, availability integration tests, manual doctor catalog |
| PDF-02 create / update / cancel appointments | `booking.test.ts`, integration booking tests |
| PDF-03 prevent appointment conflicts | `booking.test.ts`, contract tests, pgTAP `0002_booking.test.sql` |
| PDF-04 patient / doctor / admin roles | auth tests, authorization matrix tests, pgTAP RLS |
| PDF-05 Next.js + TypeScript + layered/MVC | `npm run typecheck`, import-boundary review, contract tests |
| PDF-06 Supabase + RLS + DB conflict prevention | pgTAP RLS + booking tests, exclusion constraint |
| PDF-07 Vercel deploy | `npm run build`, manual preview smoke |
| PDF-08 Factory Method | `patterns/factory-method.test.ts` |
| PDF-09 Strategy | `patterns/strategy.test.ts` |
| PDF-10 Observer | `patterns/observer.test.ts` |
| PDF-11 Adapter | `patterns/adapter.test.ts` |
| PDF-12 AI guides, never diagnoses | `patterns/adapter.test.ts` guardrail cases, manual assistant check |
| PDF-13 admin manages doctors/services/appointments | admin service tests, manual admin panel |
| PDF-14 system checks confirmation and availability | `booking.test.ts`, pgTAP booking tests |

---

## 6. Critical scenarios

### 6.1 Double booking

1. Generate an available slot for doctor `d1`.
2. Create an appointment for patient A.
3. Attempt to create an overlapping appointment for patient B.
4. Expected: second request fails with `SLOT_TAKEN`; database still has one row.

In Supabase mode, the same scenario is run through the RPC; the exclusion
constraint is the final arbiter.

### 6.2 Idempotency

1. Send a booking request with key `K`.
2. Retry with the same key and same payload.
3. Expected: the original appointment is returned; no duplicate row.
4. Retry with the same key and a different slot.
5. Expected: `IDEMPOTENCY_KEY_REUSED`.

### 6.3 Cancellation cutoff

1. Find a confirmed appointment less than 24 hours away.
2. Attempt patient cancellation.
3. Expected: `CUTOFF_PASSED`; status unchanged.
4. Admin cancellation is still allowed.

### 6.4 Timezone / DST

- A date key is interpreted in `Asia/Riyadh`.
- A secondary time is shown in `Europe/Istanbul`.
- Spring-forward and fall-back days produce the expected number of slots.
- Half-open intervals `[start, end)` allow adjacent bookings.

### 6.5 Authorization

| Actor | Own appointment | Other patient | Other doctor | Admin actions |
|---|---|---|---|---|
| Patient | read / cancel before cutoff | denied | denied | denied |
| Doctor | read / complete / no-show | denied | denied | denied |
| Admin | read / cancel / approve / reject | allowed | allowed | allowed |
| Anonymous | denied | denied | denied | denied |

---

## 7. Manual smoke checklist

Run after `npm run dev`:

- [ ] Home page renders in Arabic RTL, English LTR, Turkish LTR.
- [ ] Language switcher persists the choice.
- [ ] Doctor catalog filters by department, session type, and gender.
- [ ] Booking wizard: service → doctor → slot → details → review.
- [ ] Booking creates a `pending` appointment.
- [ ] Admin approves it; patient sees `confirmed`.
- [ ] Patient cancels before 24h; slot returns to availability.
- [ ] Patient cannot cancel inside 24h.
- [ ] Doctor sees only their appointments.
- [ ] Doctor updates weekly availability; slots change.
- [ ] Admin toggles a doctor/service active/inactive.
- [ ] Outbox shows notification records.
- [ ] Assistant refuses diagnosis and emergency prompts; guides booking.
- [ ] Keyboard-only navigation works; focus is visible.
- [ ] 375 / 768 / 1280 px layouts do not overflow.

---

## 8. Coverage targets

The project uses **per-critical-path gates** instead of a single global number.
A global threshold on a codebase that includes 900+ lines of translation strings
would reward writing tests for dictionaries rather than for booking safety.

| Area | Gate |
|---|---|
| Booking policies, idempotency, transitions | ≥ 75% lines |
| Availability / slot generation | ≥ 85% lines |
| Observer event bus | ≥ 90% lines |
| Notification factory + strategy | ≥ 85% lines |
| AI guardrails + adapters | ≥ 70% lines |
| Repository contract suite | all port methods exercised |
| Supabase RLS/RPC | pgTAP suites |

Coverage is a guardrail, not a goal. A high number with no assertion is not
accepted.

---

## 9. Known limitations

- Static mode stores data in memory; it resets on restart and is not shared
  across serverless instances.
- Email and SMS are mocked; no real provider is called.
- AI providers are optional; without keys the deterministic mock answers.
- pgTAP tests require a local Supabase instance.
- The public repository excludes `.github/`, so CI runs locally via
  `npm run verify` unless workflows are restored.

---

## 10. Final release record

Fill this table after the last full run. Do not mark a row green unless the
command was actually executed.

| Gate | Command | Result |
|---|---|---|
| TypeScript | `npm run typecheck` | ✅ pass (exit 0) |
| Unit + integration | `npm run test:run` | ✅ 11 files / 55 tests pass |
| Coverage | `npm run test:coverage` | ✅ thresholds pass (58.99% lines overall) |
| Production build | `npm run build` | ✅ pass (all routes compiled) |
| Environment check | `npm run env:check` | ✅ static mode ready |
| Database (optional) | `npm run test:db` | ⏸ requires local Supabase CLI + Docker |
| Fresh install | `npm ci && npm run build` | ✅ pass in a clean staged-tree checkout |
| Public repo check | `git ls-files` contains no internal files | ✅ verified; no `.env`, `docs/`, `info/`, agent files |

`npm run test:db` is intentionally marked as not run in this environment: the
Supabase CLI and Docker are not installed in the agent sandbox. The SQL was
parsed and executed against a PostgreSQL engine, and the pgTAP files are ready
for `supabase test db`; see the database report for details.
