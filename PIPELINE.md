# CI/CD Pipeline

## Stack

- **App:** Next.js 15 (App Router) + React 19 + TypeScript (strict)
- **Data / auth:** Supabase (Postgres + RLS)
- **Hosting:** Vercel (serverless)
- **Node:** 22.20+ (required by the OpenSpec CLI; Next.js works on 18.18+)
- **SDD:** OpenSpec 2.1.1 (`openspec/config.yaml`, `openspec/changes`, `openspec/specs`)
- **Code intelligence:** CodeGraph 1.6.4 (local index in `.codegraph/`, exposed over MCP)

All tooling is installed as project dependencies — there are no vendored
repositories. Run `npm install` and everything is local and reproducible.

## CI — `.github/workflows/ci.yml`

Runs on every push to `main` and on pull requests.

1. Checks out the repo.
2. Sets up Node 22 (with npm cache).
3. `npm ci` — installs dependencies from the lockfile.
4. `npm run typecheck` — `tsc --noEmit`.
5. `npm run openspec -- validate --all` — validates OpenSpec specs (no-op until the first change).
6. `npm run build` — builds the Next.js App Router app.

## Deploy — `.github/workflows/deploy.yml`

- Push to `main` → Vercel production deploy (`vercel deploy --prod`).
- PR against `main` → Vercel preview deploy.

Clients run the Vercel CLI via `npx` on Node 22; the project is linked through the
`VERCEL_ORG_ID` / `VERCEL_PROJECT_ID` secrets.

## GitHub repository secrets

Configure these under **Settings → Secrets and variables → Actions**:

| Secret | Purpose |
| --- | --- |
| `VERCEL_TOKEN` | Vercel API token used by the CLI |
| `VERCEL_ORG_ID` | Vercel team/org id (from `vercel link` / project settings) |
| `VERCEL_PROJECT_ID` | Vercel project id |

## Application environment variables

Copy `.env.example` to `.env.local` (local) or set them in the Vercel project
(production). See `.env.example` for the authoritative list:

| Variable | Scope | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | anon/publishable key; RLS protects data |
| `SUPABASE_SERVICE_ROLE_KEY` | server only | bypasses RLS; never expose to the browser |
| `SUPABASE_PROJECT_ID` | server/CLI | project ref for the Supabase CLI |
| `DATABASE_URL` / `DIRECT_URL` | server/CLI | direct Postgres URLs for migrations and seeds |
| `NEXT_PUBLIC_APP_URL` | public | canonical app URL (local: `http://localhost:3000`) |

The Supabase clients live in `lib/supabase/`:

- `client.ts` — browser client (public key).
- `server.ts` — server client for Server Components, Route Handlers, Server Actions.
- `admin.ts` — service-role client, guarded by `server-only` (never import from a client component).

## Local commands

```bash
npm run dev              # start the dev server on :3000
npm run typecheck        # tsc --noEmit
npm run build            # production build (also type-checks)
npm run openspec -- list # OpenSpec CLI (add --change / --store as needed)
npm run codegraph:index  # (re)build the CodeGraph index
```

## Note on MCP servers

`opencode.json` configures three MCP servers for local agent use:

- `supabase` — remote (`https://mcp.supabase.com/mcp`), needs OAuth sign-in once.
- `vercel` — remote (`https://mcp.vercel.com`), needs OAuth sign-in once.
- `codegraph` — local, launched from `node_modules/@colbymchenry/codegraph`.

Deployments themselves run through the Vercel pipeline above; the MCP servers are
for agents to inspect Supabase and manage the Vercel project interactively.
