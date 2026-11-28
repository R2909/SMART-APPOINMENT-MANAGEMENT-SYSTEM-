-- =============================================================================
-- 0003 — Constraints, indexes and updated_at triggers
-- =============================================================================

-- ---------------------------------------------------------------------------
-- The core invariant: one doctor cannot have two active appointments whose
-- [start_at, end_at) ranges intersect. Cancelled rows release their slot;
-- completed / no_show rows keep occupying it (docs/PLAN-AR.md §M12).
-- '[)' makes adjacent ranges legal, e.g. [10:00,10:50) and [10:50,11:40).
-- ---------------------------------------------------------------------------
alter table public.appointments
  add constraint appointments_no_overlap
  exclude using gist (
    doctor_id with =,
    tstzrange(start_at, end_at, '[)') with &&
  )
  where (status <> 'cancelled');

alter table public.appointments
  add constraint appointments_valid_range check (end_at > start_at);

-- Idempotency is scoped per patient: same key = replay, different payload = reject.
create unique index appointments_idempotency_unique
  on public.appointments (patient_id, idempotency_key)
  where idempotency_key is not null;

-- ---------------------------------------------------------------------------
-- Query indexes (RLS predicates + schedule lookups)
-- ---------------------------------------------------------------------------
create index appointments_doctor_start_idx
  on public.appointments (doctor_id, start_at);

create index appointments_patient_start_idx
  on public.appointments (patient_id, start_at);

create index appointments_status_idx
  on public.appointments (status);

create index appointments_service_idx
  on public.appointments (service_id);

create index appointment_events_appointment_idx
  on public.appointment_events (appointment_id);

create index appointment_events_created_idx
  on public.appointment_events (created_at desc);

create index notifications_appointment_idx
  on public.notifications (appointment_id);

create index notifications_patient_idx
  on public.notifications (patient_id, created_at desc);

create index profiles_role_idx
  on public.profiles (role);

create index availability_rules_doctor_weekday_idx
  on public.availability_rules (doctor_id, weekday);

create index availability_exceptions_doctor_date_idx
  on public.availability_exceptions (doctor_id, date);

create index doctors_department_idx
  on public.doctors (department_id);

create index doctors_profile_idx
  on public.doctors (profile_id);

-- ---------------------------------------------------------------------------
-- updated_at maintenance
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger departments_set_updated_at
  before update on public.departments
  for each row execute function public.set_updated_at();

create trigger doctors_set_updated_at
  before update on public.doctors
  for each row execute function public.set_updated_at();

create trigger services_set_updated_at
  before update on public.services
  for each row execute function public.set_updated_at();

create trigger availability_rules_set_updated_at
  before update on public.availability_rules
  for each row execute function public.set_updated_at();

create trigger availability_exceptions_set_updated_at
  before update on public.availability_exceptions
  for each row execute function public.set_updated_at();

create trigger appointments_set_updated_at
  before update on public.appointments
  for each row execute function public.set_updated_at();

create trigger clinic_settings_set_updated_at
  before update on public.clinic_settings
  for each row execute function public.set_updated_at();
