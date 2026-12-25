-- =============================================================================
-- 0012 — Login rate limiting (issue #15)
--
-- Fixed-window login/registration limiter keyed by
-- `sha256(lower(email) + ':' + sha256(ip + AUTH_SECRET))`. The application
-- computes the opaque key; Postgres only stores counters.
--
--   * 5 failures inside 15 minutes → locked for 15 minutes from the 5th failure.
--   * A successful login clears the row.
--   * Rows untouched for 24h are removed by `cleanup_login_attempts()`.
--
-- Access model:
--   * RLS enabled; no grants to anon/authenticated.
--   * Server code reaches the table through the service-role admin client
--     (`lib/supabase/admin.ts`), which bypasses RLS as usual.
--
-- IDEMPOTENT: safe to re-run.
--
-- Rollback:
--   drop function if exists public.cleanup_login_attempts(timestamptz);
--   drop table if exists public.login_attempts;
-- =============================================================================

create table if not exists public.login_attempts (
  key            text primary key,
  failure_count  integer not null default 0 check (failure_count >= 0),
  window_start   timestamptz not null default now(),
  locked_until   timestamptz,
  updated_at     timestamptz not null default now()
);

comment on table public.login_attempts is
  'Opaque-keyed login/registration failure counters (fixed 15-minute window, 5 attempts). Never stores raw emails or IPs.';
comment on column public.login_attempts.key is
  'sha256(lower(email) || ":" || sha256(ip || AUTH_SECRET)); computed in lib/auth/rate-limit.ts.';

create index if not exists login_attempts_updated_at_idx
  on public.login_attempts (updated_at);

alter table public.login_attempts enable row level security;

revoke all on table public.login_attempts from public, anon, authenticated;
grant select, insert, update, delete on table public.login_attempts to service_role;

create or replace function public.cleanup_login_attempts(
  p_before timestamptz default now() - interval '24 hours'
)
returns integer
language sql
security definer
set search_path = ''
as $$
  with deleted as (
    delete from public.login_attempts
    where updated_at < p_before
    returning 1
  )
  select count(*)::integer from deleted;
$$;

revoke all on function public.cleanup_login_attempts(timestamptz) from public;
grant execute on function public.cleanup_login_attempts(timestamptz) to service_role;
