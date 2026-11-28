# Installation and Deployment Report — Smart Appointment Management System

**Document type:** Formal installation and deployment report  
**Project:** Sakina — Smart Appointment Management System  
**Stack:** Next.js 15, React 19, TypeScript, Supabase, Vercel  
**Default Mode:** Static in-memory demo  
**Production Mode:** Supabase with RLS, RPCs, and Supabase Auth

---

## 1. Purpose and Scope

This document specifies the complete procedure for installing, configuring, validating, and deploying the application in two supported modes:

1. **Static mode** — no database required; suitable for local demonstration, evaluation, and automated tests.
2. **Supabase mode** — PostgreSQL persistence, Row Level Security, transactional booking RPCs, and Supabase Auth; suitable for production.

The document also defines the environment variables, security rules, troubleshooting procedures, and repository hygiene requirements.

---

## 2. Prerequisites

| Tool | Minimum Version | Notes |
|------|-----------------|-------|
| Node.js | 22.20.0 | Required by the toolchain |
| npm | 10 | Included with Node.js 22 |
| Git | Recent version | Repository checkout |
| Supabase CLI | Latest (optional) | Required only for Supabase mode |
| Docker | Optional | Required by `supabase start` |
| Vercel account | Optional | Required for managed deployment |

Verification:

```bash
node -v
npm -v
git --version
```

---

## 3. Static Mode Installation

Static mode is the default and requires no database.

### 3.1 Installation Steps

```bash
git clone <repository-url>
cd SMART-APPOINMENT-MANAGEMENT-SYSTEM-
npm ci
cp .env.example .env.local
```

Generate a session secret and place it in `.env.local`:

```bash
openssl rand -base64 32
```

```dotenv
AUTH_SECRET=<generated-value>
DATA_SOURCE=static
```

Start the development server:

```bash
npm run dev
```

Open `http://localhost:3000`.

### 3.2 Demo Accounts

| Role | Email | Password |
|------|-------|----------|
| Patient | `patient@demo.com` | `patient123` |
| Doctor | `doctor@demo.com` | `doctor123` |
| Admin | `admin@demo.com` | `admin123` |

In development, the header exposes a role switcher and the login page offers guest access. Both are static-demo features.

### 3.3 Static Mode Limitations

- Data is stored in process memory and resets on restart.
- Data is not shared across serverless instances.
- Email and SMS delivery are simulated and written to the admin outbox.
- AI uses deterministic mock responses unless a provider key is configured.
- Static mode is not a production persistence mechanism.

---

## 4. Environment Variables

| Variable | Scope | Required | Description |
|----------|-------|----------|-------------|
| `DATA_SOURCE` | server | Yes | `static` or `supabase` |
| `AUTH_SECRET` | server | Production static | Signs the demo session cookie; at least 32 random characters |
| `NEXT_PUBLIC_APP_URL` | public | Yes | Canonical application URL |
| `CLINIC_TIMEZONE` | server | No | Default `Asia/Riyadh` |
| `SECONDARY_TIMEZONE` | server | No | Default `Europe/Istanbul` |
| `CANCELLATION_CUTOFF_HOURS` | server | No | Default `24` |
| `LEAD_TIME_HOURS` | server | No | Default `2` |
| `NEXT_PUBLIC_SUPABASE_URL` | public | Supabase mode | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | Supabase mode | Public key; RLS protects data |
| `SUPABASE_SERVICE_ROLE_KEY` | server only | Supabase mode | Bypasses RLS; used by the notification outbox and seed scripts |
| `SUPABASE_PROJECT_ID` | CLI | Supabase mode | Project reference |
| `DATABASE_URL` / `DIRECT_URL` | CLI | Supabase mode | PostgreSQL connection strings |
| `OPENAI_API_KEY` / `OPENAI_MODEL` | server | No | Optional AI provider |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | server | No | Optional AI provider |

### 4.1 Configuration Consistency

In Supabase mode, `clinic_settings` in the database is the authority for `timezone`, `cancellation_cutoff_hours`, and `lead_time_hours`. Keep `CLINIC_TIMEZONE`, `CANCELLATION_CUTOFF_HOURS`, and `LEAD_TIME_HOURS` aligned with the database values. The static adapter reads environment variables; the Supabase RPCs read `clinic_settings`.

---

## 5. Supabase Mode Installation

### 5.1 Create the Project

1. Create a project at `https://supabase.com/dashboard`.
2. Copy the project URL, the anon/publishable key, and the service-role key.
3. Copy the project reference from the dashboard URL:
   `https://supabase.com/dashboard/project/<PROJECT_REF>`.

Add the following to `.env.local`:

```dotenv
DATA_SOURCE=supabase
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
SUPABASE_PROJECT_ID=<project-ref>
DATABASE_URL=postgresql://postgres:<password>@db.<project-ref>.supabase.co:5432/postgres
DIRECT_URL=postgresql://postgres:<password>@db.<project-ref>.supabase.co:5432/postgres
```

### 5.2 Link the Project

```bash
npx supabase login
npx supabase link --project-ref "$SUPABASE_PROJECT_ID"
```

### 5.3 Environment Loading with `dotenv-cli`

Next.js loads `.env.local` automatically for `next dev`, `next build`, and `next start`. Standalone Node scripts and the Supabase CLI do not. The project includes `dotenv-cli` in `devDependencies` so all scripts read the same file.

Available scripts:

```json
{
  "scripts": {
    "env:check": "dotenv -e .env.local -- node scripts/check-env.mjs",
    "db:start": "npx supabase start",
    "db:stop": "npx supabase stop",
    "db:push": "dotenv -e .env.local -- npx supabase db push",
    "db:reset": "dotenv -e .env.local -- npx supabase db reset",
    "db:seed": "dotenv -e .env.local -- node scripts/seed-supabase.mjs",
    "test:db": "dotenv -e .env.local -- npx supabase test db"
  }
}
```

Validate the configuration:

```bash
npm run env:check
```

The script prints only variable names and availability status; it never prints values.

### 5.4 Apply Migrations and Seed Data

Hosted project:

```bash
npm run db:push
npm run db:seed
```

Local Supabase stack:

```bash
npm run db:start
npm run db:reset
npm run db:seed
npm run test:db
```

`db:reset` is destructive to local data only.

### 5.5 Authentication Behavior

- Authentication is handled by Supabase Auth (email and password).
- A database trigger creates a `profiles` row for every new user with the default role `patient`.
- Roles are read from `profiles.role`, never from user-editable metadata.
- Guest login and the development role switcher are disabled in Supabase mode.
- The seed script creates confirmed demo accounts for patient, doctor, and administrator roles.

### 5.6 Post-Installation Verification

- A new registration creates a `profiles` row.
- A patient sees only their own appointments.
- A doctor sees only their own schedule and appointments.
- An administrator can approve, reject, and manage doctors and services.
- A second overlapping booking fails with a slot-taken response.
- Direct client writes to protected tables are denied by RLS.

---

## 6. Production Build

```bash
npm run verify
npm start
```

`npm run verify` executes type checking, the test suite, and the production build. The build succeeds without a database because static mode is the default and secrets are validated at runtime.

---

## 7. Vercel Deployment

1. Import the repository into Vercel.
2. Add the required environment variables under **Project Settings → Environment Variables**.
3. Set `DATA_SOURCE=supabase` for production.
4. Set `NEXT_PUBLIC_APP_URL` to the production URL.
5. Deploy.

Operational notes:

- `SUPABASE_SERVICE_ROLE_KEY` is server-only and must never be exposed to the browser.
- Vercel functions are stateless; static mode resets on cold start.
- The public repository excludes `.github/`; Vercel Git integration is the recommended deployment path.
- If GitHub Actions are restored, add `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` as repository secrets.

---

## 8. Troubleshooting

| Symptom | Cause | Resolution |
|---------|-------|------------|
| `AUTH_SECRET` missing or rejected | Production static mode without a valid secret | Set a random value of at least 32 characters |
| Missing Supabase URL or key | `DATA_SOURCE=supabase` without configuration | Add the URL and anon key, or switch to `static` |
| Missing service-role key | Supabase mode requires privileged outbox/seeding access | Set `SUPABASE_SERVICE_ROLE_KEY` |
| `SLOT_TAKEN` on booking | Slot already booked or availability exhausted | Select another slot or review the doctor schedule |
| Empty RLS result | Missing profile or incorrect role | Run `db:seed`; verify `profiles.role` |
| `permission denied for table appointments` | Direct client write attempted | Use the booking action or RPC |
| `db:push` fails | Project not linked or wrong reference | Run `npx supabase link --project-ref <ref>` |
| `db:seed` fails on auth users | Missing service-role key | Set `SUPABASE_SERVICE_ROLE_KEY` |
| Tests fail on `server-only` | Tests executed outside Vitest | Use `npm run test:run` |
| Build cannot fetch fonts | Obsolete | Fonts are self-hosted in `app/fonts/` |

---

## 9. Security Requirements

- Never commit `.env`, `.env.local`, or any real key.
- Never expose `SUPABASE_SERVICE_ROLE_KEY` to the browser or prefix it with `NEXT_PUBLIC_`.
- The anon key is public by design only because RLS protects the data.
- Rotate any key that has been committed or shared.
- Do not publish requirement documents containing personal or academic identifiers.
- Keep internal agent, specification, and planning files outside the public repository.

---

## 10. Fresh-Clone Verification

The public repository must build from tracked files only:

```bash
git clone <repository-url> /tmp/smart-appointments-check
cd /tmp/smart-appointments-check
npm ci
npm run build
npm run test:run
```

Expected result: the build succeeds and all tests pass in static mode without private files or secrets.

---

## 11. Repository Hygiene

### 11.1 Tracked Content

- `app/`, `components/`, `lib/`, `public/`, `tests/`
- `app/fonts/` (self-hosted IBM Plex fonts and OFL license)
- `supabase/migrations/`, `supabase/tests/`, `supabase/config.toml`, `supabase/seed.sql`
- `scripts/`
- `package.json`, `package-lock.json`, `tsconfig.json`, `postcss.config.mjs`, `vitest.config.ts`, `components.json`, `middleware.ts`
- `.env.example`, `.gitignore`, `README.md`
- `TESTING.md`, `INSTALLATION.md`, `DESIGN-PATTERNS.md`

### 11.2 Ignored Content

- `.env`, `.env.*`
- `.agents/`, `.agent/`, `.opencode/`, `.codegraph/`, `openspec/`, `.github/`
- `info/`, `docs/`, `PIPELINE.md`, `opencode.json`
- `.supabase/`, `supabase/.temp/`, `supabase/.branches/`
- `node_modules/`, `.next/`, coverage output, logs

---

## 12. Installation Sign-Off

| Item | Status |
|------|--------|
| Static mode documented | Complete |
| Supabase mode documented | Complete |
| Environment loading with `dotenv-cli` | Complete |
| Migration and seed procedure | Complete |
| Authentication behavior | Complete |
| Vercel deployment procedure | Complete |
| Troubleshooting guide | Complete |
| Fresh-clone verification | Passed |
| Repository hygiene | Verified |
