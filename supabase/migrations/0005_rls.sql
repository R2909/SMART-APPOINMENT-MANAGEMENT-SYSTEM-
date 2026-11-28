-- =============================================================================
-- 0005 — Row Level Security and grants
--
-- Model: deny by default. Every table has RLS enabled; client roles receive
-- only the minimum table/column privileges, and permissive policies are
-- scoped `to anon` / `to authenticated` (never `to public`).
--
-- Write paths:
--   * appointments / appointment_events: RPCs only (no client DML grants).
--   * profiles: self-service display_name + phone only; role change blocked.
--   * catalog: public read, admin write.
--   * availability: public read, doctor-own (or admin) write.
-- =============================================================================

alter table public.profiles              enable row level security;
alter table public.departments           enable row level security;
alter table public.doctors               enable row level security;
alter table public.services              enable row level security;
alter table public.doctor_services       enable row level security;
alter table public.availability_rules    enable row level security;
alter table public.availability_exceptions enable row level security;
alter table public.appointments          enable row level security;
alter table public.appointment_events    enable row level security;
alter table public.notifications         enable row level security;
alter table public.clinic_settings       enable row level security;

grant usage on schema public to anon, authenticated;
grant usage on schema private to authenticated;

-- service_role is server-only (seeds, scripts, admin jobs). It bypasses RLS,
-- but table/function ACLs are still enforced. Grant explicitly so behaviour
-- does not depend on platform default privileges.
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- ---------------------------------------------------------------------------
-- profiles — role is never client-writable.
-- Belt and braces: column grants + trigger.
-- ---------------------------------------------------------------------------
revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;
grant update (display_name, phone) on table public.profiles to authenticated;

create or replace function private.prevent_role_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Service-role / migration paths may legitimately change a role (e.g. the
  -- demo seed promoting a user to doctor/admin). Client roles may not.
  if new.role is distinct from old.role
     and current_user not in ('postgres', 'service_role', 'supabase_admin', 'supabase_auth_admin') then
    raise exception 'ROLE_CHANGE_FORBIDDEN' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_prevent_role_change on public.profiles;

create trigger profiles_prevent_role_change
  before update on public.profiles
  for each row execute function private.prevent_role_change();

create policy profiles_select_own_or_admin
  on public.profiles
  for select
  to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));

create policy profiles_update_self
  on public.profiles
  for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- departments — public active read, admin write.
-- ---------------------------------------------------------------------------
revoke all on table public.departments from anon, authenticated;
grant select on table public.departments to anon, authenticated;
grant insert, update, delete on table public.departments to authenticated;

create policy departments_anon_read
  on public.departments for select to anon
  using (is_active);

create policy departments_auth_read
  on public.departments for select to authenticated
  using (is_active or (select private.is_admin()));

create policy departments_admin_write
  on public.departments for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- doctors — public read of public columns only (profile_id is internal).
-- anon gets column-level SELECT without profile_id; staff get the table.
-- ---------------------------------------------------------------------------
revoke all on table public.doctors from anon, authenticated;
grant select (
  id, department_id, name, name_en, title, title_en, bio, bio_en, image,
  languages, session_types, gender, years_experience, is_active,
  created_at, updated_at
) on table public.doctors to anon;
grant select on table public.doctors to authenticated;
grant insert, update, delete on table public.doctors to authenticated;

create policy doctors_anon_read
  on public.doctors for select to anon
  using (is_active);

create policy doctors_auth_read
  on public.doctors for select to authenticated
  using (is_active or (select private.is_admin()));

create policy doctors_admin_write
  on public.doctors for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- services
-- ---------------------------------------------------------------------------
revoke all on table public.services from anon, authenticated;
grant select on table public.services to anon, authenticated;
grant insert, update, delete on table public.services to authenticated;

create policy services_anon_read
  on public.services for select to anon
  using (is_active);

create policy services_auth_read
  on public.services for select to authenticated
  using (is_active or (select private.is_admin()));

create policy services_admin_write
  on public.services for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- doctor_services — all links are public (needed to render service menus).
-- ---------------------------------------------------------------------------
revoke all on table public.doctor_services from anon, authenticated;
grant select on table public.doctor_services to anon, authenticated;
grant insert, update, delete on table public.doctor_services to authenticated;

create policy doctor_services_anon_read
  on public.doctor_services for select to anon
  using (true);

create policy doctor_services_auth_read
  on public.doctor_services for select to authenticated
  using (true);

create policy doctor_services_admin_write
  on public.doctor_services for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- availability_rules — public read; doctor writes own schedule; admin all.
-- ---------------------------------------------------------------------------
revoke all on table public.availability_rules from anon, authenticated;
grant select on table public.availability_rules to anon, authenticated;
grant insert, update, delete on table public.availability_rules to authenticated;

create policy availability_rules_anon_read
  on public.availability_rules for select to anon
  using (is_active);

create policy availability_rules_auth_read
  on public.availability_rules for select to authenticated
  using (is_active or (select private.is_admin()));

create policy availability_rules_doctor_write
  on public.availability_rules for all to authenticated
  using (private.is_doctor_of(doctor_id, (select auth.uid())))
  with check (private.is_doctor_of(doctor_id, (select auth.uid())));

create policy availability_rules_admin_write
  on public.availability_rules for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- availability_exceptions
-- ---------------------------------------------------------------------------
revoke all on table public.availability_exceptions from anon, authenticated;
grant select on table public.availability_exceptions to anon, authenticated;
grant insert, update, delete on table public.availability_exceptions to authenticated;

create policy availability_exceptions_anon_read
  on public.availability_exceptions for select to anon
  using (true);

create policy availability_exceptions_auth_read
  on public.availability_exceptions for select to authenticated
  using (true);

create policy availability_exceptions_doctor_write
  on public.availability_exceptions for all to authenticated
  using (private.is_doctor_of(doctor_id, (select auth.uid())))
  with check (private.is_doctor_of(doctor_id, (select auth.uid())));

create policy availability_exceptions_admin_write
  on public.availability_exceptions for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- appointments — SELECT only; every write goes through an RPC.
-- ---------------------------------------------------------------------------
revoke all on table public.appointments from anon, authenticated;
grant select on table public.appointments to authenticated;

create policy appointments_patient_select
  on public.appointments for select to authenticated
  using (patient_id = (select auth.uid()));

create policy appointments_doctor_select
  on public.appointments for select to authenticated
  using (private.is_doctor_of(doctor_id, (select auth.uid())));

create policy appointments_admin_select
  on public.appointments for select to authenticated
  using ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- appointment_events — append-only; no client INSERT/UPDATE/DELETE.
-- ---------------------------------------------------------------------------
revoke all on table public.appointment_events from anon, authenticated;
grant select on table public.appointment_events to authenticated;

create policy appointment_events_admin_select
  on public.appointment_events for select to authenticated
  using ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- notifications — the patient sees their own outbox rows; admin sees all.
-- Inserts happen only through SECURITY DEFINER code (service role / worker).
-- ---------------------------------------------------------------------------
revoke all on table public.notifications from anon, authenticated;
grant select on table public.notifications to authenticated;

create policy notifications_patient_select
  on public.notifications for select to authenticated
  using (patient_id = (select auth.uid()));

create policy notifications_admin_select
  on public.notifications for select to authenticated
  using ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- clinic_settings — public read, admin update (single row).
-- ---------------------------------------------------------------------------
revoke all on table public.clinic_settings from anon, authenticated;
grant select on table public.clinic_settings to anon, authenticated;
grant update on table public.clinic_settings to authenticated;

create policy clinic_settings_anon_read
  on public.clinic_settings for select to anon
  using (true);

create policy clinic_settings_auth_read
  on public.clinic_settings for select to authenticated
  using (true);

create policy clinic_settings_admin_write
  on public.clinic_settings for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- RPC / helper grants used by RLS (defence in depth, repeated from 0004)
-- ---------------------------------------------------------------------------
grant execute on function private.current_role() to authenticated;
grant execute on function private.is_admin() to authenticated;
grant execute on function private.is_doctor_of(text, uuid) to authenticated;
grant execute on function public.busy_ranges(text, timestamptz, timestamptz) to anon, authenticated;
