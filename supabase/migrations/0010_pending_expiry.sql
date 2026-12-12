-- =============================================================================
-- 0010 — Pending appointment expiry (issue #38)
--
-- PROBLEM: a booking is created `pending` (0004_functions.sql book_appointment),
-- the overlap check and the `appointments_no_overlap` exclusion constraint both
-- treat every status except `cancelled` as occupying the slot, and nothing ever
-- leaves `pending` on its own. A clinic that forgets the admin approval queue
-- therefore loses those slots permanently and shows ghost rows all day.
--
-- DESIGN (additive only — no column, table or constraint is dropped)
--   * `appointments.expires_at`  — deadline of the pending hold.
--   * `appointments.expired_at`  — when the sweeper actually killed the hold.
--   * `clinic_settings.pending_expiry_hours` — clinic-tunable TTL (default 48h).
--   * A BEFORE INSERT/UPDATE trigger mints `expires_at` whenever a row enters
--     `pending` and clears it on any transition out of `pending`, so
--     book / reschedule / approve / reject / cancel / complete / no_show all
--     maintain it without touching their bodies.
--   * The sweeper moves stale holds to `cancelled` (+ `expired_at`,
--     cancellation_reason = 'EXPIRED', audit event). Because the existing
--     exclusion constraint predicate is already `status <> 'cancelled'`, a
--     swept row releases its slot with NO structural DDL. We deliberately do
--     not add a new enum value: `appointment_status` mirrors
--     lib/domain/types.ts and cannot be extended from SQL alone.
--   * Read paths (`is_bookable_slot`, `book_appointment`, `reschedule_appointment`,
--     `busy_ranges`) stop counting a stale hold as blocking, and book/reschedule
--     opportunistically sweep the conflicting rows inside their own transaction
--     so an unswept hold can never produce a spurious SLOT_TAKEN.
--   * `public.expire_stale_appointments(int)` is the cron/worker entry point and
--     is granted to `service_role` only.
--
-- DOWN PATH (manual, see docs/ERD.md §Rollback — data-destructive, needs approval)
--   begin;
--     drop trigger if exists appointments_set_pending_expiry on public.appointments;
--     drop function private.set_pending_expiry();
--     drop function public.expire_stale_appointments(integer);
--     drop function private.expire_stale_pending(text, timestamptz, timestamptz, integer, uuid);
--     -- restore the 0004 bodies of private.is_bookable_slot(),
--     -- public.book_appointment(...), public.reschedule_appointment(uuid,timestamptz),
--     -- public.busy_ranges(text,timestamptz,timestamptz)  (re-run those
--     -- CREATE OR REPLACE blocks from 0004_functions.sql);
--     drop function private.blocks_slot(public.appointment_status, timestamptz);
--     drop index if exists public.appointments_pending_expiry_idx;
--     alter table public.clinic_settings drop constraint if exists clinic_settings_pending_expiry_hours_check;
--     alter table public.clinic_settings drop column if exists pending_expiry_hours;
--     alter table public.appointments drop column if exists expired_at;  -- loses sweep history
--     alter table public.appointments drop column if exists expires_at;  -- loses hold deadlines
--   commit;
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Clinic-tunable TTL for a pending hold.
-- ---------------------------------------------------------------------------
alter table public.clinic_settings
  add column if not exists pending_expiry_hours integer not null default 48;

alter table public.clinic_settings
  drop constraint if exists clinic_settings_pending_expiry_hours_check;

alter table public.clinic_settings
  add constraint clinic_settings_pending_expiry_hours_check
  check (pending_expiry_hours between 1 and 720);

comment on column public.clinic_settings.pending_expiry_hours is
  'Hours a booking may stay `pending` before the sweeper cancels it (1..720).';


-- ---------------------------------------------------------------------------
-- 2. Expiry metadata on appointments.
-- ---------------------------------------------------------------------------
alter table public.appointments
  add column if not exists expires_at timestamptz;

alter table public.appointments
  add column if not exists expired_at timestamptz;

comment on column public.appointments.expires_at is
  'Deadline of a `pending` hold. Minted on entry into pending, cleared on any other status. NULL means no hold (confirmed/completed/cancelled/no_show).';
comment on column public.appointments.expired_at is
  'When the expiry sweeper cancelled this hold. NULL = never swept. Acts as the idempotency guard for private.expire_stale_pending().';

-- Backfill: existing pending rows get the standard TTL measured from created_at,
-- so old ghosts become immediately sweepable instead of surviving forever.
update public.appointments a
   set expires_at = least(
         a.created_at + make_interval(
           hours => coalesce(
             (select cs.pending_expiry_hours from public.clinic_settings cs where cs.id = 1),
             48
           )
         ),
         a.start_at
       )
 where a.status = 'pending'
   and a.expires_at is null;

-- Additive invariant: a hold never outlives the appointment it protects.
-- Holds for every existing writer (the trigger mints least(now()+ttl, start_at)
-- and the backfill above does the same).
alter table public.appointments
  drop constraint if exists appointments_expires_at_within_slot;

alter table public.appointments
  add constraint appointments_expires_at_within_slot
  check (expires_at is null or expires_at <= start_at);


-- ---------------------------------------------------------------------------
-- 3. Deadline maintenance (single choke point).
--    BEFORE INSERT OR UPDATE OF status, start_at — so every code path
--    (RPCs, seeds, service_role scripts, tests) gets the behaviour for free.
-- ---------------------------------------------------------------------------
create or replace function private.set_pending_expiry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hours integer;
begin
  -- Only `pending` rows own a hold; everything else must not carry one.
  if new.status <> 'pending' then
    new.expires_at := null;
    return new;
  end if;

  -- Keep an explicitly supplied deadline (tests, admin override, data fixes);
  -- mint one when the row enters pending without one.
  if new.expires_at is null
     or not (tg_op = 'INSERT' or old.status = 'pending') then
    select coalesce(cs.pending_expiry_hours, 48)
      into v_hours
      from public.clinic_settings cs
     where cs.id = 1;
    v_hours := coalesce(v_hours, 48);

    new.expires_at := now() + make_interval(hours => v_hours);
  end if;

  -- A hold never outlives the appointment it protects (also re-clamps the
  -- deadline when a pending row is moved earlier than its current expiry).
  new.expires_at := least(new.expires_at, new.start_at);

  return new;
end;
$$;

revoke all on function private.set_pending_expiry() from public;

drop trigger if exists appointments_set_pending_expiry on public.appointments;

create trigger appointments_set_pending_expiry
  before insert or update of status, start_at on public.appointments
  for each row execute function private.set_pending_expiry();


-- ---------------------------------------------------------------------------
-- 4. One predicate, one meaning: does this row still block its slot?
--    `stable` (now() is stable) so it is legal in read paths and RLS helpers.
-- ---------------------------------------------------------------------------
create or replace function private.blocks_slot(
  p_status public.appointment_status,
  p_expires_at timestamptz
)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_status <> 'cancelled'
     and not (
           p_status = 'pending'
       and p_expires_at is not null
       and p_expires_at <= now()
     );
$$;

revoke all on function private.blocks_slot(public.appointment_status, timestamptz) from public;

comment on function private.blocks_slot(public.appointment_status, timestamptz) is
  'True when the row still occupies its [start_at,end_at) range. Cancelled rows and stale pending holds do not.';


-- ---------------------------------------------------------------------------
-- 5. Sweeper worker. Idempotent: a row leaves the candidate set the moment it
--    is cancelled / gets expired_at, and FOR UPDATE SKIP LOCKED lets several
--    workers run concurrently without contending.
--    p_doctor_id / p_from / p_to narrow the sweep so booking paths can expire
--    only the rows that actually conflict with the slot they are validating.
-- ---------------------------------------------------------------------------
create or replace function private.expire_stale_pending(
  p_doctor_id text default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 500,
  p_ignore_appointment_id uuid default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row record;
  v_count integer := 0;
begin
  for v_row in
    select a.id, a.expires_at
      from public.appointments a
     where a.status = 'pending'
       and a.expired_at is null
       and a.expires_at is not null
       and a.expires_at <= now()
       and (p_doctor_id is null or a.doctor_id = p_doctor_id)
       and (p_ignore_appointment_id is null or a.id <> p_ignore_appointment_id)
       and (p_from is null or a.end_at > p_from)
       and (p_to is null or a.start_at < p_to)
     order by a.expires_at
     limit greatest(coalesce(p_limit, 500), 1)
     for update skip locked
  loop
    update public.appointments
       set status = 'cancelled',
           expired_at = now(),
           cancellation_reason = coalesce(cancellation_reason, 'EXPIRED'),
           version = version + 1
     where id = v_row.id;

    perform private.record_event(
      v_row.id,
      'appointment.cancelled',
      null,
      'انتهت مهلة تأكيد الموعد — تم إلغاؤه تلقائياً',
      jsonb_build_object(
        'reason', 'EXPIRED',
        'expires_at', v_row.expires_at,
        'expired_at', now(),
        'swept_by', 'pending_expiry_sweeper'
      )
    );

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

revoke all on function private.expire_stale_pending(text, timestamptz, timestamptz, integer, uuid) from public;

comment on function private.expire_stale_pending(text, timestamptz, timestamptz, integer, uuid) is
  'Cancels pending appointments whose expires_at has passed. Returns the number of rows swept. Not exposed to client roles.';

-- Cron / worker entry point. service_role only.
create or replace function public.expire_stale_appointments(p_limit integer default 500)
returns integer
language sql
security definer
set search_path = ''
as $$
  select private.expire_stale_pending(null, null, null, p_limit, null);
$$;

revoke all on function public.expire_stale_appointments(integer) from public;
revoke all on function public.expire_stale_appointments(integer) from anon;
revoke all on function public.expire_stale_appointments(integer) from authenticated;
grant execute on function public.expire_stale_appointments(integer) to service_role;

comment on function public.expire_stale_appointments(integer) is
  'Sweeps stale pending bookings (status -> cancelled, expired_at set). service_role only. Safe to call repeatedly; returns rows swept.';


-- ---------------------------------------------------------------------------
-- 6. Index for the sweeper. Equivalent to (status, expires_at) but smaller:
--    `status = 'pending'` is constant inside the partial index.
--    NOTE: on a large production table create this CONCURRENTLY outside the
--    migration transaction (see docs/ERD.md).
-- ---------------------------------------------------------------------------
create index if not exists appointments_pending_expiry_idx
  on public.appointments (expires_at)
  where status = 'pending';


-- ---------------------------------------------------------------------------
-- 7. Read paths: a stale hold must not block, and booking a slot must be able
--    to expire the conflicting holds before it validates/inserts.
-- ---------------------------------------------------------------------------

-- 7a. private.is_bookable_slot — same body as 0004 plus blocks_slot().
create or replace function private.is_bookable_slot(
  p_doctor_id text,
  p_service_id text,
  p_start_at timestamptz,
  p_ignore_appointment_id uuid default null
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_duration      integer;
  v_timezone      text;
  v_lead_hours    integer;
  v_local         timestamp;
  v_local_date    date;
  v_local_time    time;
  v_weekday       integer;
  v_step          integer;
  v_aligned       boolean := false;
  v_rule          record;
begin
  select s.duration_min
    into v_duration
    from public.services s
    join public.doctors d
      on d.id = p_doctor_id
     and d.is_active
    join public.doctor_services ds
      on ds.doctor_id = d.id
     and ds.service_id = s.id
   where s.id = p_service_id
     and s.is_active;

  if v_duration is null then
    return false;
  end if;

  select coalesce(cs.timezone, 'Asia/Riyadh'),
         coalesce(cs.lead_time_hours, 2)
    into v_timezone, v_lead_hours
    from public.clinic_settings cs
   where cs.id = 1;

  v_timezone := coalesce(v_timezone, 'Asia/Riyadh');
  v_lead_hours := coalesce(v_lead_hours, 2);

  if p_start_at <= now() then
    return false;
  end if;

  if p_start_at < now() + make_interval(hours => v_lead_hours) then
    return false;
  end if;

  v_local := p_start_at at time zone v_timezone;
  v_local_date := v_local::date;
  v_local_time := v_local::time;
  v_weekday := extract(dow from v_local)::integer;

  for v_rule in
    select r.start_time, r.end_time, r.slot_minutes, r.buffer_minutes
    from public.availability_rules r
    where r.doctor_id = p_doctor_id
      and r.weekday = v_weekday
      and r.is_active
  loop
    if v_local_time >= v_rule.start_time
       and (v_local_time + make_interval(mins => v_duration)) <= v_rule.end_time then
      v_step := greatest(v_duration + v_rule.buffer_minutes, v_duration + 1);
      if ((extract(epoch from (v_local_time - v_rule.start_time)) / 60)::integer % v_step) = 0 then
        v_aligned := true;
      end if;
    end if;
  end loop;

  if not v_aligned then
    return false;
  end if;

  -- Holiday / blocked window. `extra` windows do not block; they are additive
  -- metadata for the UI and mirror lib/services/availability.ts.
  if exists (
    select 1
    from public.availability_exceptions e
    where e.doctor_id = p_doctor_id
      and e.date = v_local_date
      and coalesce(e.kind, 'block') = 'block'
      and (
        e.is_closed
        or (
          e.start_time is not null
          and e.end_time is not null
          and v_local_time < e.end_time
          and (v_local_time + make_interval(mins => v_duration)) > e.start_time
        )
      )
  ) then
    return false;
  end if;

  -- 0010: stale pending holds no longer block the range.
  if exists (
    select 1
    from public.appointments a
    where a.doctor_id = p_doctor_id
      and private.blocks_slot(a.status, a.expires_at)
      and (p_ignore_appointment_id is null or a.id <> p_ignore_appointment_id)
      and a.start_at < p_start_at + make_interval(mins => v_duration)
      and a.end_at > p_start_at
  ) then
    return false;
  end if;

  return true;
end;
$$;

revoke all on function private.is_bookable_slot(text, text, timestamptz, uuid) from public;


-- 7b. public.book_appointment — 0004 body + opportunistic sweep of the
--     conflicting holds + blocks_slot() in the SLOT_TAKEN diagnostic.
create or replace function public.book_appointment(
  p_doctor_id text,
  p_service_id text,
  p_start_at timestamptz,
  p_session_type public.session_type,
  p_gender_preference public.gender_preference,
  p_reason text default null,
  p_idempotency_key text default null,
  p_request_fingerprint text default null
)
returns public.appointments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor       uuid := (select auth.uid());
  v_profile     public.profiles;
  v_doctor      public.doctors;
  v_service     public.services;
  v_start       timestamptz := p_start_at;
  v_end         timestamptz;
  v_duration    integer;
  v_key         text := nullif(btrim(coalesce(p_idempotency_key, '')), '');
  v_fingerprint text := nullif(btrim(coalesce(p_request_fingerprint, '')), '');
  v_existing    public.appointments;
  v_appointment public.appointments;
begin
  if v_actor is null then
    raise exception 'UNAUTHENTICATED' using errcode = 'P0001';
  end if;

  select * into v_profile from public.profiles where id = v_actor;
  if not found then
    raise exception 'PROFILE_NOT_FOUND' using errcode = 'P0001';
  end if;

  if v_profile.role not in ('patient', 'admin') then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  select * into v_doctor from public.doctors where id = p_doctor_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if not v_doctor.is_active then
    raise exception 'DOCTOR_INACTIVE' using errcode = 'P0001';
  end if;

  select * into v_service from public.services where id = p_service_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if not v_service.is_active then
    raise exception 'SERVICE_NOT_OFFERED' using errcode = 'P0001';
  end if;

  if not exists (
    select 1
    from public.doctor_services ds
    where ds.doctor_id = p_doctor_id
      and ds.service_id = p_service_id
  ) then
    raise exception 'SERVICE_NOT_OFFERED' using errcode = 'P0001';
  end if;

  if not (p_session_type = any (v_doctor.session_types)) then
    raise exception 'SERVICE_NOT_OFFERED' using errcode = 'P0001';
  end if;

  v_duration := v_service.duration_min;
  v_end := v_start + make_interval(mins => v_duration);

  if v_fingerprint is null then
    v_fingerprint := p_doctor_id || ':' || p_service_id || ':' ||
      to_char(v_start at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
  end if;

  -- Idempotent replay (including a previously cancelled row).
  if v_key is not null then
    select * into v_existing
      from public.appointments
     where patient_id = v_actor
       and idempotency_key = v_key;

    if found then
      if v_existing.request_fingerprint is distinct from v_fingerprint then
        raise exception 'IDEMPOTENCY_KEY_REUSED' using errcode = 'P0001';
      end if;
      return v_existing;
    end if;
  end if;

  if v_start <= now() then
    raise exception 'OUTSIDE_AVAILABILITY' using errcode = 'P0001';
  end if;

  -- 0010: release stale holds on this doctor/range first, so a booking that
  -- arrives before the cron sweep still succeeds instead of reporting
  -- SLOT_TAKEN (or hitting the exclusion constraint).
  perform private.expire_stale_pending(
    p_doctor_id => p_doctor_id,
    p_from => v_start,
    p_to => v_end,
    p_limit => 20
  );

  if not private.is_bookable_slot(p_doctor_id, p_service_id, v_start, null) then
    if exists (
      select 1
      from public.appointments a
      where a.doctor_id = p_doctor_id
        and private.blocks_slot(a.status, a.expires_at)
        and a.start_at < v_end
        and a.end_at > v_start
    ) then
      raise exception 'SLOT_TAKEN' using errcode = 'P0001';
    end if;
    raise exception 'OUTSIDE_AVAILABILITY' using errcode = 'P0001';
  end if;

  begin
    insert into public.appointments (
      patient_id,
      doctor_id,
      service_id,
      patient_name,
      patient_email,
      patient_phone,
      start_at,
      end_at,
      status,
      session_type,
      gender_preference,
      reason,
      idempotency_key,
      request_fingerprint,
      version
    )
    values (
      v_actor,
      p_doctor_id,
      p_service_id,
      v_profile.display_name,
      coalesce(v_profile.email, ''),
      coalesce(v_profile.phone, ''),
      v_start,
      v_end,
      'pending',
      p_session_type,
      p_gender_preference,
      nullif(btrim(coalesce(p_reason, '')), ''),
      v_key,
      v_fingerprint,
      1
    )
    returning * into v_appointment;
  exception
    when exclusion_violation then
      -- A concurrent request won the race for this range. If it was the same
      -- idempotent request, replay it instead of reporting a conflict.
      if v_key is not null then
        select * into v_existing
          from public.appointments
         where patient_id = v_actor
           and idempotency_key = v_key;

        if found then
          if v_existing.request_fingerprint is not distinct from v_fingerprint then
            return v_existing;
          end if;
          raise exception 'IDEMPOTENCY_KEY_REUSED' using errcode = 'P0001';
        end if;
      end if;
      raise exception 'SLOT_TAKEN' using errcode = 'P0001';
    when unique_violation then
      -- Same idempotency key raced us: replay if the payload matches.
      select * into v_existing
        from public.appointments
       where patient_id = v_actor
         and idempotency_key = v_key;

      if found and v_existing.request_fingerprint is not distinct from v_fingerprint then
        return v_existing;
      end if;
      raise exception 'IDEMPOTENCY_KEY_REUSED' using errcode = 'P0001';
  end;

  perform private.record_event(
    v_appointment.id,
    'appointment.created',
    v_actor,
    'تم إنشاء الموعد',
    jsonb_build_object(
      'doctor_id', v_appointment.doctor_id,
      'service_id', v_appointment.service_id,
      'start_at', v_appointment.start_at,
      'end_at', v_appointment.end_at,
      'status', v_appointment.status,
      'expires_at', v_appointment.expires_at
    )
  );

  return v_appointment;
end;
$$;

revoke all on function public.book_appointment(
  text, text, timestamptz, public.session_type, public.gender_preference, text, text, text
) from public;
grant execute on function public.book_appointment(
  text, text, timestamptz, public.session_type, public.gender_preference, text, text, text
) to authenticated;


-- 7c. public.reschedule_appointment — 0004 body + sweep of the target range
--     (ignoring the row being moved) + blocks_slot() in the diagnostic.
create or replace function public.reschedule_appointment(
  p_appointment_id uuid,
  p_start_at timestamptz
)
returns public.appointments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor       uuid := (select auth.uid());
  v_appointment public.appointments;
  v_service     public.services;
  v_start       timestamptz := p_start_at;
  v_end         timestamptz;
  v_cutoff      integer;
begin
  if v_actor is null then
    raise exception 'UNAUTHENTICATED' using errcode = 'P0001';
  end if;

  select * into v_appointment
    from public.appointments
   where id = p_appointment_id
   for update;

  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  if not (
    v_appointment.patient_id = v_actor
    or private.is_doctor_of(v_appointment.doctor_id, v_actor)
    or private.is_admin()
  ) then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  if v_appointment.status not in ('pending', 'confirmed') then
    raise exception 'INVALID_TRANSITION' using errcode = 'P0001';
  end if;

  select coalesce(cs.cancellation_cutoff_hours, 24)
    into v_cutoff
    from public.clinic_settings cs
   where cs.id = 1;
  v_cutoff := coalesce(v_cutoff, 24);

  if v_appointment.patient_id = v_actor
     and private.current_role() = 'patient'
     and v_appointment.start_at < now() + make_interval(hours => v_cutoff) then
    raise exception 'CUTOFF_PASSED' using errcode = 'P0001';
  end if;

  select * into v_service from public.services where id = v_appointment.service_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  v_end := v_start + make_interval(mins => v_service.duration_min);

  -- 0010: release stale holds on the target range (never the row being moved).
  perform private.expire_stale_pending(
    p_doctor_id => v_appointment.doctor_id,
    p_from => v_start,
    p_to => v_end,
    p_limit => 20,
    p_ignore_appointment_id => v_appointment.id
  );

  if not private.is_bookable_slot(
    v_appointment.doctor_id,
    v_appointment.service_id,
    v_start,
    v_appointment.id
  ) then
    if exists (
      select 1
      from public.appointments a
      where a.id <> v_appointment.id
        and a.doctor_id = v_appointment.doctor_id
        and private.blocks_slot(a.status, a.expires_at)
        and a.start_at < v_end
        and a.end_at > v_start
    ) then
      raise exception 'SLOT_TAKEN' using errcode = 'P0001';
    end if;
    raise exception 'OUTSIDE_AVAILABILITY' using errcode = 'P0001';
  end if;

  begin
    -- expires_at is nulled on purpose so appointments_set_pending_expiry
    -- (private.set_pending_expiry) mints a FRESH hold for the new slot, even
    -- when the row was already pending / already stale.
    update public.appointments
       set start_at = v_start,
           end_at = v_end,
           status = 'pending',
           expires_at = null,
           version = version + 1,
           updated_at = now()
     where id = p_appointment_id
    returning * into v_appointment;
  exception
    when exclusion_violation then
      raise exception 'SLOT_TAKEN' using errcode = 'P0001';
  end;

  perform private.record_event(
    v_appointment.id,
    'appointment.rescheduled',
    v_actor,
    'تمت إعادة جدولة الموعد',
    jsonb_build_object(
      'start_at', v_appointment.start_at,
      'end_at', v_appointment.end_at,
      'status', v_appointment.status,
      'version', v_appointment.version,
      'expires_at', v_appointment.expires_at
    )
  );

  return v_appointment;
end;
$$;

revoke all on function public.reschedule_appointment(uuid, timestamptz) from public;
grant execute on function public.reschedule_appointment(uuid, timestamptz) to authenticated;


-- 7d. public.busy_ranges — an unswept stale hold must not look busy in the UI.
create or replace function public.busy_ranges(
  p_doctor_id text,
  p_from timestamptz,
  p_to timestamptz
)
returns table (start_at timestamptz, end_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select a.start_at, a.end_at
  from public.appointments a
  where a.doctor_id = p_doctor_id
    and private.blocks_slot(a.status, a.expires_at)
    and a.start_at < p_to
    and a.end_at > p_from
  order by a.start_at;
$$;

revoke all on function public.busy_ranges(text, timestamptz, timestamptz) from public;
grant execute on function public.busy_ranges(text, timestamptz, timestamptz) to anon, authenticated;


-- =============================================================================
-- SCAFFOLD ONLY — NOT APPLIED, NEEDS HUMAN APPROVAL
--
-- The alternative design keeps stale rows `pending` (so the admin queue can
-- still see/approve them) and teaches the exclusion constraint about expiry.
-- That is impossible with `expires_at <= now()` (not immutable, illegal in an
-- index predicate), so it requires a boolean `held` flag plus dropping and
-- recreating `appointments_no_overlap` — a non-atomic window in which the
-- one-doctor-one-slot invariant is unenforced, plus a full index rebuild.
-- Left as a comment on purpose: 0010 ships the additive path instead.
--
--   alter table public.appointments add column held boolean not null default true;
--   update public.appointments set held = false where status = 'cancelled';
--   alter table public.appointments drop constraint appointments_no_overlap;
--   alter table public.appointments
--     add constraint appointments_no_overlap
--     exclude using gist (
--       doctor_id with =,
--       tstzrange(start_at, end_at, '[)') with &&
--     )
--     where (status <> 'cancelled' and held);
-- =============================================================================
