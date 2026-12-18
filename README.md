# Sakina — Smart Appointment Management System

A mental-health hospital appointment platform built with **Next.js 15 App Router**, **React 19**, **TypeScript (strict)**, **Supabase Cloud** (PostgreSQL, Row Level Security, Auth), and **Vercel**. The application ships with an in-memory static mode for local demos and tests, and a production Supabase mode with transactional booking RPCs and database-level access control.

> Academic/portfolio project. Static mode stores data in process memory and resets on restart; Supabase mode persists data in PostgreSQL and enforces access control at the database layer.

---

## Quick Start

```bash
npm ci
touch .env.local
# Fill in the required variables (see Environment Variables)
npm run dev
```

Open `http://localhost:3000`.

- **Static mode (default, `DATA_SOURCE=static`)** — no database required; uses local in-memory sample data for demos and tests. No account credentials are published in this repository. Set a long random `AUTH_SECRET` in `.env.local` (for example with `openssl rand -base64 32`).
- **Supabase mode (`DATA_SOURCE=supabase`)** — production setup backed by Supabase Cloud. See [Supabase Cloud Database](#supabase-cloud-database) and [`INSTALLATION.md`](./INSTALLATION.md).

---

## Operating Modes

| Mode | Data Store | Authentication | Intended Use |
|------|------------|----------------|--------------|
| `DATA_SOURCE=static` | In-memory sample data | Static session cookie + guest | Local demo and tests |
| `DATA_SOURCE=supabase` | PostgreSQL + RLS | Supabase Auth | Production |

The active adapter is selected in `lib/container.ts`; services and design patterns are identical in both modes.

---

## Routes

| Route | Description |
|-------|-------------|
| `/` | Landing page |
| `/doctors` | Doctor catalog with filters |
| `/doctors/[id]` | Doctor profile and next available times |
| `/book` | Four-step booking wizard |
| `/appointments` | Patient appointments (upcoming/past) |
| `/appointments/[id]` | Appointment details, cancellation, rescheduling |
| `/account` | Patient account dashboard and appointment summary |
| `/assistant` | Guidance-only AI assistant |
| `/login` / `/register` | Login, registration, guest entry (static mode) |
| `/doctor` | Doctor dashboard (today) |
| `/doctor/appointments` | All doctor appointments |
| `/doctor/schedule` | Weekly availability and exceptions |
| `/admin` | Admin dashboard and pending requests |
| `/admin/appointments` | All appointments, approve/reject/cancel |
| `/admin/doctors` | Activate/deactivate doctors |
| `/admin/services` | Activate/deactivate services |
| `/admin/outbox` | Notification outbox (simulated delivery) |
| `/admin/users` | Users |
| `/admin/reports` | Admin CSV exports (appointments, outbox) by clinic-date range |
| `/api/admin/reports/[report]` | Admin-only CSV route (`appointments` or `outbox`, `from`/`to` clinic dates) |
| `/api/cron/expire-pending` | Cron route that expires stale pending holds (requires `CRON_SECRET`) |

---

## Features

- Arabic RTL default with English and Turkish interfaces and persisted language selection; self-hosted IBM Plex fonts and AA contrast.
- Booking and approval lifecycle (`pending` → `confirmed`), with reschedule, cancellation, completion, and no-show transitions.
- Cancellation allowed until **24 hours** before the appointment (configurable); administrator cancellation remains permitted.
- Double-booking prevention with half-open intervals, a per-doctor write lock, and idempotency keys.
- Supabase mode adds an exclusion constraint, transactional RPCs, and Row Level Security.
- In-person and online sessions; optional practitioner gender preference.
- Primary clinic timezone `Asia/Riyadh` with a secondary `Europe/Istanbul` display.
- Gemini-only AI assistant (default model `gemini-3.1-flash-lite`, configurable via `GEMINI_MODEL`) with guardrails: emergency escalation, diagnosis refusal, PII redaction (including truncated phone prefixes), signed HMAC question-budget cookie (`AUTH_SECRET`), conversation limits, catalog-grounded prompts, output verification, and a deterministic unavailable fallback when no key is configured. Guardrail safety replies do not consume the question budget.
- Simulated email/SMS notifications and an admin outbox.
- Admin bulk approve/reject of pending appointments with per-item outcomes (partial success; one failed item does not abort the batch).
- Admin CSV reports for appointments and the notification outbox: UTF-8 with BOM, CSV formula-injection guard, inclusive clinic-date range (`from`/`to`), admin-only.
- Unit, contract, integration, and pgTAP test suites.

---

## Architecture and Design Patterns

```
View          app/**/page.tsx + components/**
Controller    app/_actions/*.ts        (Zod validation + session + ActionResult)
Service       lib/services/**          (business rules and policies)
Domain        lib/domain/**
Ports         lib/repositories/ports.ts
Adapters      lib/repositories/static/**  |  lib/repositories/supabase/**
Composition   lib/container.ts
```

- Layered architecture with MVC mapping; every mutation follows **Action → Service → Repository**.
- Repository ports/adapters isolate persistence; the repository adapter owns the final booking race decision.
- Components never import services, repositories, the container, or the Supabase admin client.
- `lib/domain/**` contains no React, Next.js, or Supabase imports.
- Eight GoF patterns: **Factory Method** (`lib/notifications/**`), **Strategy** (`lib/notifications/channel.ts`, `channels/**`, `dispatcher.ts`), **Observer** (`lib/events/**`), **Adapter** (`lib/ai/provider.ts`, `adapters/**`, `service.ts`), **Facade** (`lib/facades/booking-flow.facade.ts` — service-layer entry point for the booking wizard and doctor booking page), **Template Method** (`lib/reports/report-template.ts`, `appointments-report.ts`, `outbox-report.ts`, `registry.ts`), **Singleton** (`lib/runtime/app-runtime.ts`, delegated from `lib/container.ts`), **Command** (`lib/commands/command.ts`, `lib/commands/appointment-commands.ts`; bulk review action and `components/admin/bulk-pending-actions.tsx`).
- `lib/config/env.ts` validates configuration at startup.

Full documentation: [`DESIGN-PATTERNS.md`](./DESIGN-PATTERNS.md).

---

## Environment Variables

Configure these variables in `.env.local` (git-ignored). Never commit real values.

| Variable | Scope | Description |
|----------|-------|-------------|
| `DATA_SOURCE` | server | `static` or `supabase` (default `static`) |
| `ALLOW_STATIC_DEMO` | server | Optional unsafe override that permits static mode in production for throwaway demos; data is not durable |
| `AUTH_SECRET` | server | Signs the static session cookie and AI question-budget cookie; required in production static mode; at least 32 random characters |
| `NEXT_PUBLIC_APP_URL` | public | Canonical application URL |
| `NEXT_PUBLIC_SUPABASE_URL` | public | Supabase Cloud project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | public | Canonical public key; protected by RLS |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | Legacy alias for the publishable key (accepted when the publishable key is unset) |
| `SUPABASE_SERVICE_ROLE_KEY` | server only | Bypasses RLS; required in Supabase mode; never expose to the browser |
| `SUPABASE_PROJECT_ID` | CLI | Supabase project reference used by `db:link` |
| `DATABASE_URL` / `DIRECT_URL` | server/CLI | Optional PostgreSQL connection strings for the `test:db` Node pgTAP runner (`DIRECT_URL` preferred, `DATABASE_URL` fallback) |
| `CRON_SECRET` | server | Shared secret for `GET /api/cron/expire-pending`; Vercel Cron sends `Authorization: Bearer`. Unset returns `503 cron_not_configured` |
| `CLINIC_TIMEZONE` | server | Default `Asia/Riyadh` |
| `SECONDARY_TIMEZONE` | server | Default `Europe/Istanbul` |
| `CANCELLATION_CUTOFF_HOURS` | server | Default `24` |
| `LEAD_TIME_HOURS` | server | Default `2` |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | server | Optional Gemini AI provider (Gemini only; default model `gemini-3.1-flash-lite`); without a key the assistant returns a deterministic unavailable reply |

Supabase is **Supabase Cloud only** — there is no Docker or local Supabase stack. The publishable key (or legacy anon alias) is public by design because RLS protects the data; the service-role key is server-only.

---

## Supabase Cloud Database

All database commands target a hosted Supabase Cloud project; no Docker or local Supabase stack is used.

- Migrations `0001`–`0011` (9 migration files) were applied to Supabase Cloud via Supabase MCP on 2026-12-18.
- The project has 11 public tables with RLS enabled and a seeded catalog (6 doctors, 8 services, 5 departments, 30 availability rules, 1 clinic setting).
- pgTAP suites cover 6 files / 77 assertions. On 2026-12-18, `0001`–`0005` (71 assertions) passed via Supabase MCP and `0006` (6 cases) passed an equivalent transactional probe.
- `npm run test:db` runs `scripts/run-db-tests.mjs`, a pure-Node `pg` runner (not the Supabase CLI container runner). It prefers `DIRECT_URL` (direct port-5432 session connection) and falls back to `DATABASE_URL`, warning if the chosen URL looks like a pooler. It validates each SQL test file (`BEGIN`, trailing `ROLLBACK;`, rejects `COMMIT`/`ROLLBACK TO` outside comments), enforces a TAP `1..N` plan with matching `ok` count and zero failures, and uses default timeouts of 60s statement / 15s lock / 90s query (env-overridable).
- The Node runner requires migrations to be applied and the pgTAP extension to exist (migration `0001` installs it; the runner auto-creates it if absent). `DIRECT_URL` and `DATABASE_URL` are optional and empty by default, so the Node runner is not yet used against cloud. CI does not run the database suite automatically.

Cloud commands:

```bash
npx --yes supabase@3.7.0 login   # once
npm run db:link                  # link project via SUPABASE_PROJECT_ID
npm run db:push                  # push migrations (remote --yes)
npm run db:seed                  # seed Supabase Cloud
npm run test:db                  # Node pgTAP runner (DIRECT_URL/DATABASE_URL)
```

`db:link` and `db:push` use pinned `npx --yes supabase@3.7.0`.

---

## Deployment

The application is deployed on **Vercel** (project `smart-appoinment-management-system`, production alias `https://smart-sakina.vercel.app`).

- Set the required environment variables in **Vercel → Project Settings → Environment Variables**: `DATA_SOURCE=supabase`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, and optionally `GEMINI_API_KEY`/`GEMINI_MODEL` and clinic settings. Keep `SUPABASE_SERVICE_ROLE_KEY` server-only.
- `vercel.json` schedules a **daily** cron at **00:00 UTC** (`0 0 * * *`) for `/api/cron/expire-pending`. This is Hobby-plan compatible; stale pending holds may persist up to ~24 hours until a sub-daily schedule is available. Vercel sends `Authorization: Bearer $CRON_SECRET` when `CRON_SECRET` is set on the project and in `.env.local`.
- `.github/workflows/ci.yml` runs typecheck, tests, and build on push and pull requests to `master`. An optional deploy job is gated by `vars.VERCEL_ENABLED == 'true'` and the `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` GitHub Actions secrets (production deploy on push to `master`, preview deploy on same-repository PRs).
- SEO basics: Arabic default `lang`/`dir` with localized metadata, canonical and Open Graph/Twitter tags, `sitemap.xml` and `robots.txt`, `noindex` on private routes, JSON-LD structured data, and no fabricated ratings.

See [`INSTALLATION.md`](./INSTALLATION.md) for the full procedure.

---

## Testing

```bash
npm run verify       # typecheck + tests + build
npm run test:run     # Vitest single run
npm run test:coverage
npm run test:db      # Node pgTAP runner against Supabase Cloud
```

- **Application suite:** 35 test files / 336 tests (unit, contract, integration), all passing.
- **Coverage totals:** statements 76.66%, branches 68.3%, functions 73.79%, lines 78.68% (critical-path gates enforced).
- **Database suite:** 6 pgTAP files / 77 assertions; cloud verification on 2026-12-18 via Supabase MCP (`0001`–`0005` = 71 assertions, `0006` = 6-case transactional probe).

See [`TESTING.md`](./TESTING.md) for inventory and traceability.

---

## Commands

```bash
npm run dev              # Development server
npm run build            # Production build
npm run start            # Start the production build
npm run typecheck        # TypeScript
npm run test             # Vitest watch mode
npm run test:run         # Vitest single run
npm run test:coverage    # Coverage with critical-path gates
npm run verify           # typecheck + tests + build
npm run env:check        # Validate environment keys (prints names/status only)
npm run db:link          # Link the cloud project (pinned supabase@3.7.0; uses SUPABASE_PROJECT_ID)
npm run db:push          # Push migrations to the linked cloud project (pinned supabase@3.7.0, --remote --yes)
npm run db:seed          # Seed Supabase Cloud
npm run test:db          # pgTAP tests via pure-Node pg runner against Supabase Cloud (DIRECT_URL preferred)
```

---

## Documentation

- [`INSTALLATION.md`](./INSTALLATION.md) — Installation and deployment guide.
- [`TESTING.md`](./TESTING.md) — Testing report and requirement traceability.
- [`DESIGN-PATTERNS.md`](./DESIGN-PATTERNS.md) — Software design and design pattern report.
- Assignment homework reports: [`homework/ASSIGNMENT-1-EN.md`](./homework/ASSIGNMENT-1-EN.md), [`homework/ASSIGNMENT-1-TR.md`](./homework/ASSIGNMENT-1-TR.md), [`homework/ASSIGNMENT-2-EN.md`](./homework/ASSIGNMENT-2-EN.md), [`homework/ASSIGNMENT-2-TR.md`](./homework/ASSIGNMENT-2-TR.md).

---

## Public Repository Policy

This repository is public and contains **application code, tests, and public documentation only**. The following remain local and are git-ignored:

- `.env`, `.env.*`
- `.agents/`, `.opencode/`, `.codegraph/`, `openspec/`, `opencode.json`
- `info/` (source requirements)
- `docs/` (internal documentation)
- `PIPELINE.md`
- `.supabase/`, `supabase/.temp/`, `supabase/.branches/`
- `.automation/`, `node_modules/`, `.next/`, `coverage/`

`.github/workflows/ci.yml` is tracked and runs typecheck, tests, and build on push and pull requests to `master`; its deploy job is gated by `vars.VERCEL_ENABLED == 'true'`.

Do not commit production keys, personal data, exported requirement documents, or internal planning notes.

---

## Known Limitations

- Static mode loses data on restart and is not shared across serverless instances; it is not durable production storage.
- Email and SMS delivery are simulated (admin outbox only; no external worker).
- Gemini is the only AI provider; without `GEMINI_API_KEY`, the assistant returns a deterministic unavailable reply that points to `/book` and `/appointments`. Without `AUTH_SECRET`, the signed question-budget cookie is not trusted and limits fall back to conversation history only.
- pgTAP database tests run via the pure-Node `pg` runner (`npm run test:db`) against Supabase Cloud, preferring `DIRECT_URL` and falling back to `DATABASE_URL`, after migrations are applied; no Docker or local Supabase stack is used, and CI does not run them automatically.
- Pending-hold expiry cron runs daily at 00:00 UTC (`vercel.json`, Hobby-compatible); stale pending holds may persist up to ~24 hours until a sub-daily schedule is available. `CRON_SECRET` must be set in Vercel and `.env.local` to activate it.
- CI runs `npm run typecheck`, `npm run test:run`, and `npm run build` via `.github/workflows/ci.yml` on push/PR to `master`; running `npm run verify` locally before pushing is still recommended.
