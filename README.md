# Sakina — Smart Appointment Management System

A mental-health hospital appointment platform built with **Next.js 15 App Router**, **React 19**, and **TypeScript**. The application ships with a deterministic static demo mode and a production Supabase mode with Row Level Security, transactional booking RPCs, and Supabase Auth.

> This is an academic/portfolio project. Static mode stores data in memory and resets on restart. Supabase mode persists data in PostgreSQL and enforces access control at the database layer.

---

## 1. Quick Start (Static Mode)

```bash
npm ci
cp .env.example .env.local
# Set a long random AUTH_SECRET in .env.local
npm run dev
```

Open `http://localhost:3000`.

### Demo Accounts

| Role | Email | Password |
|------|-------|----------|
| Patient | `patient@demo.com` | `patient123` |
| Doctor | `doctor@demo.com` | `doctor123` |
| Admin | `admin@demo.com` | `admin123` |

- Static mode supports registration, login, and guest booking.
- The development role switcher appears only in static development mode.
- Supabase mode uses Supabase Auth; guest login and the role switcher are disabled.

---

## 2. Operating Modes

| Mode | Data Store | Authentication | Intended Use |
|------|------------|----------------|--------------|
| `DATA_SOURCE=static` | In-memory seed | Demo JWT + guest | Local demo and tests |
| `DATA_SOURCE=supabase` | PostgreSQL + RLS | Supabase Auth | Production |

The active adapter is selected in `lib/container.ts`. Services and design patterns are identical in both modes.

---

## 3. Application Routes

| Route | Description |
|-------|-------------|
| `/` | Landing page |
| `/doctors` | Doctor catalog with filters |
| `/doctors/[id]` | Doctor profile and next available times |
| `/book` | Four-step booking wizard |
| `/appointments` | Patient appointments (upcoming/past) |
| `/appointments/[id]` | Appointment details, cancellation, rescheduling |
| `/login` / `/register` | Login, registration, guest entry (static) |
| `/doctor` | Doctor dashboard (today) |
| `/doctor/appointments` | All doctor appointments |
| `/doctor/schedule` | Weekly availability and exceptions |
| `/admin` | Admin dashboard and pending requests |
| `/admin/appointments` | All appointments, approve/reject/cancel |
| `/admin/doctors` | Activate/deactivate doctors |
| `/admin/services` | Activate/deactivate services |
| `/admin/outbox` | Notification outbox (simulated delivery) |
| `/admin/users` | Users |
| `/assistant` | Guidance-only AI assistant |

---

## 4. Architecture

```
View          app/**/page.tsx + components/**
Controller    app/_actions/*.ts        (Zod validation + session + ActionResult)
Service       lib/services/**          (business rules and policies)
Domain        lib/domain/**
Ports         lib/repositories/ports.ts
Adapters      lib/repositories/static/**  |  lib/repositories/supabase/**
Composition   lib/container.ts
```

- Every mutation follows **Action → Service → Repository**.
- Components never import services, repositories, the container, or the Supabase admin client.
- `lib/domain/**` contains no React, Next.js, or Supabase imports.
- The repository adapter owns the final booking race decision.
- `lib/config/env.ts` validates configuration at startup.

---

## 5. Design Patterns and Locations

| Pattern | Category | Location |
|---------|----------|----------|
| **Factory Method** | Creational | `lib/notifications/factory.ts`, `lib/notifications/factories/*`, `lib/notifications/registry.ts` |
| **Strategy** | Behavioral | `lib/notifications/channel.ts`, `lib/notifications/channels/*`, `lib/notifications/dispatcher.ts` |
| **Observer** | Behavioral | `lib/events/bus.ts`, `lib/events/observer.ts`, `lib/events/observers/*` |
| **Adapter** | Structural | `lib/ai/provider.ts`, `lib/ai/adapters/*`, `lib/ai/service.ts` |

The supporting architectural patterns are **Layered Architecture / MVC** and **Repository**. Full documentation: [`DESIGN-PATTERNS.md`](./DESIGN-PATTERNS.md).

---

## 6. Features

- Arabic RTL, English LTR, and Turkish LTR interfaces with persisted language selection.
- Clinical Calm visual language, self-hosted IBM Plex Sans/Arabic fonts, AA contrast.
- Booking requires admin approval: `pending` → `confirmed`.
- Cancellation is allowed until **24 hours** before the appointment.
- Double-booking prevention uses half-open intervals, a per-doctor write lock, and idempotency keys.
- Supabase mode adds an exclusion constraint, transactional RPCs, and RLS.
- In-person and online sessions; optional practitioner gender preference.
- Primary clinic timezone `Asia/Riyadh` with a secondary `Europe/Istanbul` display.
- AI assistant with guardrails: emergency escalation, diagnosis refusal, and PII redaction (including truncated phone prefixes in history and current message).
- Gemini-only AI provider adapter with signed HMAC question-budget cookie (`AUTH_SECRET`), conversation limits, catalog-grounded prompts, output verification (rejects unsafe booking and mixed refusal+diagnosis claims), and a deterministic unavailable fallback when no key is configured. Guardrail safety replies do not consume the question budget.
- Simulated email/SMS notifications and an admin outbox.
- Unit, contract, integration, and pgTAP test suites.

---

## 7. Commands

```bash
npm run dev              # Development server
npm run build            # Production build
npm run start            # Start the production build
npm run typecheck        # TypeScript
npm run test             # Vitest watch mode
npm run test:run         # Vitest single run
npm run test:coverage    # Coverage with critical-path gates
npm run verify           # typecheck + tests + build
npm run env:check        # Validate environment keys
npm run db:link          # Link the cloud project (pinned npx supabase@3.7.0; uses SUPABASE_PROJECT_ID)
npm run db:push          # Push migrations to the linked cloud project (pinned supabase@3.7.0, --remote --yes)
npm run db:seed          # Seed Supabase Cloud
npm run test:db          # pgTAP tests via pure-Node pg runner against Supabase Cloud (DIRECT_URL preferred)
```

Supabase workflows are **cloud-only**. `db:link` and `db:push` use pinned
`npx --yes supabase@3.7.0` against a hosted project (`npx --yes supabase@3.7.0 login` once, then
`npm run db:link`). `test:db` is not the Supabase CLI container runner: it runs
`scripts/run-db-tests.mjs` with node-postgres (`pg`), preferring `DIRECT_URL` (direct 5432
session connection) and falling back to `DATABASE_URL`, warning if the chosen URL looks like a
pooler (port 6543 or pooler host). Before connecting it validates each SQL test file (`BEGIN`
and trailing `ROLLBACK;`, rejecting `COMMIT`/`ROLLBACK TO` outside comments); TAP output
requires a `1..N` plan, matching `ok` count, zero failures, and non-empty TAP lines; timeouts
default to statement 60s / lock 15s / query 90s (env-overridable). It requires migrations to be
applied and the pgTAP extension (migration `0001` installs it or the runner auto-creates it).
No Docker or local Supabase stack is required. Both connection strings are currently empty, so
`npm run test:db` (Node runner) has not been used against cloud yet; the same database was verified
on 2026-12-18 via Supabase MCP: migrations `0001`–`0011` applied, pgTAP `0001`–`0005` (71 assertions)
passed, and `0006` (6 cases) passed an equivalent transactional probe. CI does not run the database
suite automatically.

---

## 8. Environment Variables

| Variable | Scope | Description |
|----------|-------|-------------|
| `DATA_SOURCE` | server | `static` or `supabase` |
| `AUTH_SECRET` | server | Static session signing secret; required in production static mode |
| `NEXT_PUBLIC_APP_URL` | public | Canonical application URL |
| `NEXT_PUBLIC_SUPABASE_URL` | public | Supabase Cloud project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | public | Canonical public key; protected by RLS |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | Legacy alias for the publishable key (accepted when the publishable key is unset) |
| `SUPABASE_SERVICE_ROLE_KEY` | server only | Bypasses RLS; required in Supabase mode; never expose to the browser |
| `SUPABASE_PROJECT_ID` | CLI | Supabase project reference used by `db:link` |
| `DATABASE_URL` / `DIRECT_URL` | server/CLI | PostgreSQL connection strings used by the `test:db` pgTAP runner (`DIRECT_URL` preferred, `DATABASE_URL` fallback) |
| `CLINIC_TIMEZONE` | server | Default `Asia/Riyadh` |
| `SECONDARY_TIMEZONE` | server | Default `Europe/Istanbul` |
| `CANCELLATION_CUTOFF_HOURS` | server | Default `24` |
| `LEAD_TIME_HOURS` | server | Default `2` |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | server | Optional Gemini AI provider |

---

## 9. Documentation

- [`INSTALLATION.md`](./INSTALLATION.md) — Installation and deployment report.
- [`TESTING.md`](./TESTING.md) — Testing report and requirement traceability.
- [`DESIGN-PATTERNS.md`](./DESIGN-PATTERNS.md) — Software design and pattern report.

---

## 10. Public Repository Policy

This repository is public and contains **application code, tests, configuration templates, and public documentation only**. The following remain local and are ignored:

- `.env`, `.env.*`
- `.agents/`, `.opencode/`, `.codegraph/`, `openspec/`, `opencode.json`
- `info/` (source requirements)
- `docs/` (internal documentation)
- `PIPELINE.md`
- `.supabase/`, `supabase/.temp/`, `supabase/.branches/`

`.github/workflows/ci.yml` is tracked and runs typecheck, tests, and build on push and pull requests to `master`; its deploy job is gated by `vars.VERCEL_ENABLED == 'true'`.

Do not commit production keys, personal data, exported requirement documents, or internal planning notes.

---

## 11. Known Limitations

- Static mode loses data on restart and is not shared across serverless instances.
- Email and SMS delivery are simulated.
- Gemini is the only AI provider; without `GEMINI_API_KEY`, the assistant returns a deterministic unavailable reply that points to `/book` and `/appointments`. Without `AUTH_SECRET`, the signed question-budget cookie is not trusted and limits fall back to conversation history only.
- pgTAP database tests run via the pure-Node `pg` runner (`npm run test:db`) against Supabase Cloud, preferring `DIRECT_URL` and falling back to `DATABASE_URL`, after migrations are applied; no Docker or local Supabase stack is used, and CI does not run them automatically.
- Pending-hold expiry cron runs daily at 00:00 UTC (`vercel.json`, Hobby-compatible); stale pending holds may persist up to ~24h until a sub-daily schedule is enabled. `CRON_SECRET` must be set in Vercel and `.env.local` to activate it.
- CI runs `npm run typecheck`, `npm run test:run`, and `npm run build` via `.github/workflows/ci.yml` on push/PR to `master`; running `npm run verify` locally before pushing is still recommended.
