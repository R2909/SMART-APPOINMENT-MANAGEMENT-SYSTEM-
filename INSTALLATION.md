# Installation & Running Guide — Smart Appointments

> Step-by-step installation for the static demo and the Supabase production mode.
> Arabic is used for explanation; commands and identifiers stay in English.

---

## 1. Prerequisites

| Tool | Version | Notes |
|---|---|---|
| Node.js | **>= 22.20.0** | required by the OpenSpec CLI; Next.js works on 18.18+ |
| npm | >= 10 | ships with Node 22 |
| Git | any recent | clone the repository |
| Supabase CLI | latest (optional) | only for the Supabase mode |
| Docker | optional | required by `supabase start` |

Check:

```bash
node -v
npm -v
git --version
```

---

## 2. Quick start — static demo (no Supabase needed)

The static mode is the default. It seeds an in-memory store and requires no
database.

```bash
git clone <repository-url>
cd SMART-APPOINMENT-MANAGEMENT-SYSTEM-
npm ci
cp .env.example .env.local
```

Generate a session secret and put it in `.env.local`:

```bash
openssl rand -base64 32
```

```dotenv
AUTH_SECRET=<paste-the-generated-value>
DATA_SOURCE=static
```

Start the app:

```bash
npm run dev
```

Open <http://localhost:3000>.

### 2.1 Demo accounts

| Role | Email | Password |
|---|---|---|
| Patient | `patient@demo.com` | `patient123` |
| Doctor | `doctor@demo.com` | `doctor123` |
| Admin | `admin@demo.com` | `admin123` |

In development, the header exposes a role switcher and the login page offers a
guest option. Both exist only in the static demo.

### 2.2 Static mode limitations

- Data is stored in process memory and resets when the server restarts.
- Email and SMS are mocked and written to the admin outbox.
- AI uses the deterministic mock unless `OPENAI_API_KEY` or `GEMINI_API_KEY`
  is set.
- Do not present static mode as production persistence.

---

## 3. Environment variables

Copy `.env.example` to `.env.local`; never commit `.env.local`.

| Variable | Scope | Required | Purpose |
|---|---|---|---|
| `DATA_SOURCE` | server | yes | `static` or `supabase` |
| `AUTH_SECRET` | server | production | signs the static session cookie |
| `NEXT_PUBLIC_APP_URL` | public | yes | canonical app URL |
| `CLINIC_TIMEZONE` | server | no | default `Asia/Riyadh` |
| `SECONDARY_TIMEZONE` | server | no | default `Europe/Istanbul` |
| `CANCELLATION_CUTOFF_HOURS` | server | no | default `24` |
| `LEAD_TIME_HOURS` | server | no | default `2` |
| `NEXT_PUBLIC_SUPABASE_URL` | public | Supabase mode | project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | Supabase mode | anon/publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | server only | Supabase mode | notification outbox + seeding; bypasses RLS; never expose |
| `SUPABASE_PROJECT_ID` | CLI | Supabase mode | project ref |
| `DATABASE_URL` | CLI | Supabase mode | pooled Postgres URL |
| `DIRECT_URL` | CLI | Supabase mode | direct Postgres URL |
| `OPENAI_API_KEY` / `OPENAI_MODEL` | server | no | optional AI provider |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | server | no | optional AI provider |

Supabase mode consistency:

- `clinic_settings` in the database owns `timezone`, `cancellation_cutoff_hours`,
  and `lead_time_hours`.
- Keep `CLINIC_TIMEZONE`, `CANCELLATION_CUTOFF_HOURS`, and `LEAD_TIME_HOURS` in
  `.env.local` aligned with `clinic_settings`; the static adapter reads env,
  while the Supabase RPCs read `clinic_settings`.

Security rules:

- `SUPABASE_SERVICE_ROLE_KEY` must never be prefixed with `NEXT_PUBLIC_`.
- The anon key is safe in the browser only because RLS protects the data.
- Rotate any key that was ever committed or shared.

---

## 4. Supabase mode (production)

### 4.1 Create the project

1. Create a project at <https://supabase.com/dashboard>.
2. Copy the project URL, anon/publishable key, and service-role key.
3. Copy the project ref from the dashboard URL:
   `https://supabase.com/dashboard/project/<PROJECT_REF>`.

Add to `.env.local`:

```dotenv
DATA_SOURCE=supabase
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
SUPABASE_PROJECT_ID=<project-ref>
DATABASE_URL=postgresql://postgres:<password>@db.<project-ref>.supabase.co:5432/postgres
DIRECT_URL=postgresql://postgres:<password>@db.<project-ref>.supabase.co:5432/postgres
```

### 4.2 Install the CLI and link the project

The Supabase CLI is used through `npx`; it does not need a global install.

```bash
npx supabase login
npx supabase link --project-ref "$SUPABASE_PROJECT_ID"
```

### 4.3 Load keys with `dotenv-cli`

Next.js loads `.env.local` automatically for `next dev/build/start`, but
standalone Node scripts and the Supabase CLI do **not**. The project already
includes `dotenv-cli` in `devDependencies` (installed by `npm ci`) so every
script reads the same file.

`package.json` scripts:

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

Run:

```bash
npm run env:check
```

The script prints only the **names** of configured variables, never values.

### 4.4 Apply migrations and seed

For a hosted project:

```bash
npm run db:push
npm run db:seed
```

For a local Supabase stack:

```bash
npm run db:start
npm run db:reset
npm run db:seed
npm run test:db
```

`db:reset` recreates the local database, applies all migrations, and runs the
seed. It is destructive to local data only.

### 4.5 Authentication in Supabase mode

- Auth is handled by Supabase Auth (email + password).
- A database trigger creates a `profiles` row for each new user with the
  default role `patient`.
- Roles are read from `profiles.role`, never from `user_metadata`.
- The demo role switcher and guest login are **disabled** in Supabase mode.
- Demo accounts are created by the seed script with confirmed emails:
  `patient@demo.com`, `doctor@demo.com`, `admin@demo.com`.

### 4.6 Start the app

```bash
npm run dev
```

Check:

- A new registration creates a `profiles` row.
- A patient sees only their own appointments.
- A doctor sees only their own schedule/appointments.
- An admin can approve/reject and manage doctors/services.
- A second overlapping booking fails with a slot-taken message.
- Direct table writes from the client are denied by RLS.

---

## 5. Production build

```bash
npm run verify   # typecheck + tests + build
npm start
```

Open <http://localhost:3000>.

The build must succeed without a database because static mode is the default.
In Supabase mode, the build reads only public env vars; no secret is required at
build time.

---

## 6. Deploy to Vercel

1. Import the repository in Vercel.
2. Add the environment variables from section 3 in **Project Settings →
   Environment Variables**.
3. Set `DATA_SOURCE=supabase` for production.
4. Add the production URL to `NEXT_PUBLIC_APP_URL`.
5. Deploy.

Notes:

- `SUPABASE_SERVICE_ROLE_KEY` is server-only; never expose it to the client.
- Vercel serverless functions are stateless; static mode resets on cold start.
- The public repository intentionally excludes `.github/`, so Vercel Git
  integration (not GitHub Actions) is the recommended deployment path.
- If you restore `.github/workflows/deploy.yml`, add `VERCEL_TOKEN`,
  `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` as repository secrets.

---

## 7. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `AUTH_SECRET` missing | production static mode without a secret | set a long random `AUTH_SECRET` |
| `Missing NEXT_PUBLIC_SUPABASE_URL` | `DATA_SOURCE=supabase` without keys | add URL and anon key, or switch to `static` |
| `SLOT_TAKEN` on every booking | slot already booked or availability rules exhausted | choose another slot; check doctor schedule |
| RLS returns empty data | user has no profile or wrong role | run `db:seed`; verify `profiles.role` |
| `permission denied for table appointments` | direct client write attempted | use the booking RPC/action |
| `db:push` fails | project not linked or wrong ref | run `npx supabase link --project-ref <ref>` |
| `db:seed` fails on auth users | service-role key missing | set `SUPABASE_SERVICE_ROLE_KEY` |
| Tests fail on `server-only` | running outside Vitest | use `npm run test:run` |
| Build fails on fonts | obsolete | fonts are self-hosted in `app/fonts/`; no network is required |

---

## 8. Fresh-clone verification

The public repository must build from tracked files only:

```bash
git clone <repository-url> /tmp/smart-appointments-check
cd /tmp/smart-appointments-check
npm ci
cp .env.example .env.local
# set AUTH_SECRET
npm run build
```

Expected: the build succeeds and the app runs in static mode with no internal
agent files, specs, or secrets.

---

## 9. Repository hygiene

Tracked:

- `app/`, `components/`, `lib/`, `public/`, `tests/`
- `supabase/migrations/`, `supabase/tests/`, `scripts/`
- `package.json`, `package-lock.json`, `tsconfig.json`, `postcss.config.mjs`,
  `vitest.config.ts`, `components.json`
- `.env.example`, `.gitignore`, `README.md`
- `TESTING.md`, `INSTALLATION.md`, `DESIGN-PATTERNS.md`

Ignored (kept local):

- `.env`, `.env.*`
- `.agents/`, `.agent/`, `.opencode/`, `.codegraph/`, `openspec/`, `.github/`
- `info/`, `docs/`, `PIPELINE.md`, `opencode.json`
- `.supabase/`, `supabase/.temp/`, `supabase/.branches/`
- `node_modules/`, `.next/`, coverage, logs

Never commit real keys, exported PDFs, student information, or internal planning
notes.
