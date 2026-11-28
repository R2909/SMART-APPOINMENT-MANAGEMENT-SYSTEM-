-- =============================================================================
-- 0002 — Tables
--
-- Design notes
--  * `profiles` is 1:1 with auth.users (created by the handle_new_user trigger).
--  * Catalog ids are text and match lib/data/seed.ts (dep1.., d1.., s1..) so the
--    Supabase adapter can reuse the same fixtures/contract tests.
--  * Arabic is the primary copy; `*_en` columns are optional translations.
--  * Every absolute time is timestamptz (see docs/PLAN-AR.md §8.3).
--  * No hard deletes for appointments: cancel + retain for audit.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  role          public.app_role not null default 'patient',
  display_name  text not null,
  email         text,
  phone         text,
  is_guest      boolean not null default false,
  created_at    timestamptz not null default now()
);

comment on table public.profiles is
  'Application profile mirror of auth.users. `role` is never client-writable.';

-- ---------------------------------------------------------------------------
-- departments
-- ---------------------------------------------------------------------------
create table public.departments (
  id          text primary key,
  name        text not null,
  name_en     text,
  description text not null default '',
  description_en text,
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- doctors
-- ---------------------------------------------------------------------------
create table public.doctors (
  id               text primary key,
  profile_id       uuid unique references public.profiles (id) on delete set null,
  department_id    text not null references public.departments (id) on delete restrict,
  name             text not null,
  name_en          text,
  title            text not null default '',
  title_en         text,
  bio              text not null default '',
  bio_en           text,
  image            text,
  languages        text[] not null default '{}',
  session_types    public.session_type[] not null default '{in_person,online}',
  gender           text not null default 'female' check (gender in ('female', 'male')),
  years_experience integer not null default 0 check (years_experience >= 0),
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

comment on column public.doctors.profile_id is
  'Optional link to the doctor auth account (profiles.id). Not exposed to anon.';

-- ---------------------------------------------------------------------------
-- services
-- ---------------------------------------------------------------------------
create table public.services (
  id            text primary key,
  name          text not null,
  name_en       text,
  description   text not null default '',
  description_en text,
  duration_min  integer not null check (duration_min > 0),
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- doctor_services (many-to-many)
-- ---------------------------------------------------------------------------
create table public.doctor_services (
  doctor_id  text not null references public.doctors (id) on delete cascade,
  service_id text not null references public.services (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (doctor_id, service_id)
);

-- ---------------------------------------------------------------------------
-- availability_rules (weekly recurring, local clinic time)
-- ---------------------------------------------------------------------------
create table public.availability_rules (
  id             uuid primary key default gen_random_uuid(),
  doctor_id      text not null references public.doctors (id) on delete cascade,
  weekday        smallint not null check (weekday between 0 and 6), -- 0 = Sunday
  start_time     time not null,
  end_time       time not null,
  slot_minutes   integer not null default 30 check (slot_minutes > 0),
  buffer_minutes integer not null default 0 check (buffer_minutes >= 0),
  is_active      boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint availability_rules_valid_range check (start_time < end_time),
  constraint availability_rules_unique
    unique (doctor_id, weekday, start_time, end_time)
);

-- ---------------------------------------------------------------------------
-- availability_exceptions (holidays / blocked windows / extra windows)
-- ---------------------------------------------------------------------------
create table public.availability_exceptions (
  id          uuid primary key default gen_random_uuid(),
  doctor_id   text not null references public.doctors (id) on delete cascade,
  date        date not null,
  kind        text not null default 'block' check (kind in ('block', 'extra')),
  start_time  time,
  end_time    time,
  is_closed   boolean not null default false,
  reason      text,
  note        text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint availability_exceptions_valid_range
    check (start_time is null or end_time is null or start_time < end_time)
);

-- ---------------------------------------------------------------------------
-- appointments
-- ---------------------------------------------------------------------------
create table public.appointments (
  id                   uuid primary key default gen_random_uuid(),
  patient_id           uuid not null references public.profiles (id) on delete restrict,
  doctor_id            text not null references public.doctors (id) on delete restrict,
  service_id           text not null references public.services (id) on delete restrict,
  patient_name         text not null,
  patient_email        text not null default '',
  patient_phone        text not null default '',
  start_at             timestamptz not null,
  end_at               timestamptz not null,
  status               public.appointment_status not null default 'pending',
  session_type         public.session_type not null default 'in_person',
  gender_preference    public.gender_preference not null default 'any',
  reason               text,
  idempotency_key      text,
  request_fingerprint  text,
  version              integer not null default 1 check (version >= 1),
  cancelled_by         uuid references public.profiles (id) on delete set null,
  cancellation_reason  text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

comment on table public.appointments is
  'Bookings. Writes are RPC-only (book/reschedule/cancel/approve/...).';

-- ---------------------------------------------------------------------------
-- appointment_events (append-only audit)
-- ---------------------------------------------------------------------------
create table public.appointment_events (
  id             uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  event_type     public.event_type not null,
  actor_id       uuid references public.profiles (id) on delete set null,
  actor_name     text,
  summary        text,
  payload        jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now()
);

comment on table public.appointment_events is
  'Append-only audit trail. Only private.record_event() (SECURITY DEFINER) writes here.';

-- ---------------------------------------------------------------------------
-- notifications (outbox)
-- ---------------------------------------------------------------------------
create table public.notifications (
  id             uuid primary key default gen_random_uuid(),
  appointment_id uuid references public.appointments (id) on delete cascade,
  patient_id     uuid references public.profiles (id) on delete set null,
  channel        public.notification_channel not null default 'email',
  recipient      text not null,
  template       text not null,
  status         public.notification_status not null default 'sent',
  error          text,
  payload        jsonb not null default '{}'::jsonb,
  attempts       integer not null default 0 check (attempts >= 0),
  created_at     timestamptz not null default now()
);

comment on table public.notifications is
  'Outbox records. A delivery worker is intentionally out of scope for this change.';

-- ---------------------------------------------------------------------------
-- clinic_settings (single row)
-- ---------------------------------------------------------------------------
create table public.clinic_settings (
  id                      integer primary key default 1 check (id = 1),
  timezone                text not null default 'Asia/Riyadh',
  secondary_timezone      text not null default 'Europe/Istanbul',
  locale                  text not null default 'ar',
  cancellation_cutoff_hours integer not null default 24 check (cancellation_cutoff_hours >= 0),
  lead_time_hours         integer not null default 2 check (lead_time_hours >= 0),
  updated_at              timestamptz not null default now()
);

insert into public.clinic_settings (id) values (1) on conflict (id) do nothing;
