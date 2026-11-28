-- =============================================================================
-- 0001 — Extensions, schemas and enums
--
-- btree_gist is required by the appointments exclusion constraint:
--   exclude using gist (doctor_id with =, tstzrange(...) with &&)
-- pgcrypto provides gen_random_uuid() on PG < 13 (kept for portability).
-- pgTAP is only used by supabase/tests/*.test.sql; it is installed into the
-- `extensions` schema that Supabase provisions, and is a no-op on vanilla PG.
-- =============================================================================

create extension if not exists btree_gist;
create extension if not exists pgcrypto;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'extensions') then
    execute 'create extension if not exists pgtap with schema extensions';
    -- pgTAP lives in `extensions`; client roles must be able to call its
    -- assertions when tests switch role with `set local role`.
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute 'grant usage on schema extensions to anon, authenticated';
    end if;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- private schema: never exposed through the API, holds SECURITY DEFINER
-- helpers used by RLS policies and RPCs.
-- ---------------------------------------------------------------------------
create schema if not exists private;

-- New schemas grant nothing to PUBLIC by default; make that explicit.
revoke all on schema private from public;

-- ---------------------------------------------------------------------------
-- Enums (values mirror lib/domain/types.ts exactly)
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('patient', 'doctor', 'admin');

create type public.appointment_status as enum (
  'pending',
  'confirmed',
  'completed',
  'cancelled',
  'no_show'
);

create type public.session_type as enum ('in_person', 'online');

create type public.gender_preference as enum ('any', 'female', 'male');

create type public.notification_channel as enum ('email', 'sms', 'in_app');

create type public.notification_status as enum ('sent', 'failed');

create type public.event_type as enum (
  'appointment.created',
  'appointment.approved',
  'appointment.rejected',
  'appointment.rescheduled',
  'appointment.cancelled',
  'appointment.completed',
  'appointment.no_show'
);
