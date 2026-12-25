-- =============================================================================
-- 0014 — Durable notification outbox worker (issue #16)
--
-- Adds the pending/sending/suppressed states, retry scheduling columns, a
-- reminder dedupe key, and the patient reminder opt-out flag.
--
-- Note: `alter type ... add value if not exists` requires PostgreSQL 12+.
-- This file does not reference the new enum literals in constraints/indexes,
-- so it is safe inside a single migration transaction on Supabase (PG15).
--
-- Rollback (no destructive cleanup of existing rows):
--   drop index if exists public.notifications_dedupe_key_uidx;
--   drop index if exists public.notifications_worker_due_idx;
--   drop index if exists public.notifications_worker_locked_idx;
--   alter table public.profiles drop column if exists reminder_opt_out;
--   alter table public.notifications
--     drop column if exists dedupe_key,
--     drop column if exists updated_at,
--     drop column if exists attempts_remaining,
--     drop column if exists locked_at,
--     drop column if exists next_attempt_at;
--   -- enum values pending/sending/suppressed cannot be removed without
--   -- recreating the type; they are harmless if left in place.
-- =============================================================================

alter type public.notification_status add value if not exists 'pending';
alter type public.notification_status add value if not exists 'sending';
alter type public.notification_status add value if not exists 'suppressed';

alter table public.notifications
  add column if not exists next_attempt_at timestamptz,
  add column if not exists locked_at timestamptz,
  add column if not exists attempts_remaining integer not null default 5
    check (attempts_remaining >= 0),
  add column if not exists dedupe_key text,
  add column if not exists updated_at timestamptz not null default now();

comment on column public.notifications.attempts_remaining is
  'Retry budget left before the row becomes terminal failed (default 5).';
comment on column public.notifications.dedupe_key is
  'Unique key for reminder windows, e.g. reminder24:<appointment_id>.';
comment on column public.notifications.next_attempt_at is
  'Earliest time a pending row may be claimed by the worker.';
comment on column public.notifications.locked_at is
  'Set while status=sending; rows locked longer than the TTL are reclaimable.';

create unique index if not exists notifications_dedupe_key_uidx
  on public.notifications (dedupe_key)
  where dedupe_key is not null;

create index if not exists notifications_worker_due_idx
  on public.notifications (status, next_attempt_at, created_at);

create index if not exists notifications_worker_locked_idx
  on public.notifications (status, locked_at);

-- Reminder opt-out (profiles is self-writable for display_name/phone only;
-- extend the column grant to the new boolean flag).
alter table public.profiles
  add column if not exists reminder_opt_out boolean not null default false;

grant update (reminder_opt_out) on table public.profiles to authenticated;
