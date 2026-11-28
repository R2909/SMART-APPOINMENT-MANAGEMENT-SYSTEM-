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
- AI assistant with guardrails: emergency escalation, diagnosis refusal, and PII redaction.
- OpenAI and Gemini providers with a deterministic mock fallback.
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
npm run db:start         # Start local Supabase
npm run db:stop          # Stop local Supabase
npm run db:push          # Apply migrations
npm run db:reset         # Rebuild local database
npm run db:seed          # Seed Supabase
npm run test:db          # pgTAP database tests
```

---

## 8. Environment Variables

| Variable | Scope | Description |
|----------|-------|-------------|
| `DATA_SOURCE` | server | `static` or `supabase` |
| `AUTH_SECRET` | server | Static session signing secret; required in production static mode |
| `NEXT_PUBLIC_APP_URL` | public | Canonical application URL |
| `NEXT_PUBLIC_SUPABASE_URL` | public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | Public key; protected by RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | server only | Bypasses RLS; required in Supabase mode |
| `SUPABASE_PROJECT_ID` | CLI | Supabase project reference |
| `DATABASE_URL` / `DIRECT_URL` | CLI | PostgreSQL connection strings |
| `CLINIC_TIMEZONE` | server | Default `Asia/Riyadh` |
| `SECONDARY_TIMEZONE` | server | Default `Europe/Istanbul` |
| `CANCELLATION_CUTOFF_HOURS` | server | Default `24` |
| `LEAD_TIME_HOURS` | server | Default `2` |
| `OPENAI_API_KEY` / `OPENAI_MODEL` | server | Optional AI provider |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | server | Optional AI provider |

---

## 9. Documentation

- [`INSTALLATION.md`](./INSTALLATION.md) — Installation and deployment report.
- [`TESTING.md`](./TESTING.md) — Testing report and requirement traceability.
- [`DESIGN-PATTERNS.md`](./DESIGN-PATTERNS.md) — Software design and pattern report.

---

## 10. Public Repository Policy

This repository is public and contains **application code, tests, configuration templates, and public documentation only**. The following remain local and are ignored:

- `.env`, `.env.*`
- `.agents/`, `.opencode/`, `.codegraph/`, `.github/`, `openspec/`, `opencode.json`
- `info/` (source requirements)
- `docs/` (internal documentation)
- `PIPELINE.md`
- `.supabase/`, `supabase/.temp/`, `supabase/.branches/`

Do not commit production keys, personal data, exported requirement documents, or internal planning notes.

---

## 11. Known Limitations

- Static mode loses data on restart and is not shared across serverless instances.
- Email and SMS delivery are simulated.
- Without AI provider keys, the assistant uses deterministic mock responses.
- pgTAP database tests require a local Supabase instance.
- `.github/` is intentionally excluded from the public repository; use `npm run verify` locally or Vercel Git integration.
