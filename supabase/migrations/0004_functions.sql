-- =============================================================================
-- 0004 — SECURITY DEFINER functions (the single write path)
--
-- Conventions
--  * Every SECURITY DEFINER function sets `search_path = ''` and fully
--    qualifies every object (no unqualified table/function references).
--  * Stable error contract: exceptions use SQLSTATE 'P0001' with a stable
--    machine code as the message (SLOT_TAKEN, FORBIDDEN, CUTOFF_PASSED, ...).
--    The application maps these codes to Arabic user-facing copy.
--  * Clients never INSERT/UPDATE appointments directly; they call these RPCs.
--  * `private.*` helpers are only granted to `authenticated` where RLS needs
--    them; audit write helpers are never granted to a client role.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Role helpers
-- ---------------------------------------------------------------------------
create or replace function private.current_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = (select auth.uid());
$$;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.role = 'admin' from public.profiles p where p.id = (select auth.uid())),
    false
  );
$$;

create or replace function private.is_doctor_of(p_doctor_id text, p_actor uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.doctors d
    where d.id = p_doctor_id
      and d.profile_id = p_actor
  );
$$;

-- ---------------------------------------------------------------------------
-- private.is_bookable_slot
--
-- True only when [p_start_at, p_start_at + services.duration_min) is a real
-- slot for this doctor/service according to:
--   * active doctor + active service + doctor_services link,
--   * clinic_settings.lead_time_hours / future start,
--   * an active availability_rules row for the local weekday,
--   * the slot grid (duration + buffer) anchored at the rule start,
--   * block/holiday availability_exceptions,
--   * no overlapping non-cancelled appointment (excluding p_ignore_appointment_id).
-- ---------------------------------------------------------------------------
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

  if exists (
    select 1
    from public.appointments a
    where a.doctor_id = p_doctor_id
      and a.status <> 'cancelled'
      and (p_ignore_appointment_id is null or a.id <> p_ignore_appointment_id)
      and a.start_at < p_start_at + make_interval(mins => v_duration)
      and a.end_at > p_start_at
  ) then
    return false;
  end if;

  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- private.record_event — append-only audit writer
-- Not granted to any client role; only SECURITY DEFINER RPCs call it.
-- ---------------------------------------------------------------------------
create or replace function private.record_event(
  p_appointment_id uuid,
  p_event_type public.event_type,
  p_actor_id uuid,
  p_summary text default null,
  p_payload jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event_id uuid;
  v_actor_name text;
begin
  select p.display_name
    into v_actor_name
    from public.profiles p
   where p.id = p_actor_id;

  insert into public.appointment_events (
    appointment_id,
    event_type,
    actor_id,
    actor_name,
    summary,
    payload
  )
  values (
    p_appointment_id,
    p_event_type,
    p_actor_id,
    v_actor_name,
    p_summary,
    coalesce(p_payload, '{}'::jsonb)
  )
  returning id into v_event_id;

  return v_event_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- public.book_appointment
--
-- The only way to create an appointment. Derives end_at from
-- services.duration_min and never accepts status/end_at/patient_id from
-- the client. Idempotency:
--   * same (patient_id, idempotency_key) + same fingerprint -> replay row
--     (including an already-cancelled row),
--   * same key + different fingerprint -> IDEMPOTENCY_KEY_REUSED,
--   * concurrent unique_violation is caught and resolved inside the txn.
-- ---------------------------------------------------------------------------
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

  if not private.is_bookable_slot(p_doctor_id, p_service_id, v_start, null) then
    if exists (
      select 1
      from public.appointments a
      where a.doctor_id = p_doctor_id
        and a.status <> 'cancelled'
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
      'status', v_appointment.status
    )
  );

  return v_appointment;
end;
$$;

-- ---------------------------------------------------------------------------
-- public.reschedule_appointment
-- Ownership: the patient, the appointment's doctor, or an admin.
-- Patients are subject to cancellation_cutoff_hours.
-- ---------------------------------------------------------------------------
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
        and a.status <> 'cancelled'
        and a.start_at < v_end
        and a.end_at > v_start
    ) then
      raise exception 'SLOT_TAKEN' using errcode = 'P0001';
    end if;
    raise exception 'OUTSIDE_AVAILABILITY' using errcode = 'P0001';
  end if;

  begin
    update public.appointments
       set start_at = v_start,
           end_at = v_end,
           status = 'pending',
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
      'version', v_appointment.version
    )
  );

  return v_appointment;
end;
$$;

-- ---------------------------------------------------------------------------
-- public.cancel_appointment
-- Idempotent: cancelling an already-cancelled row returns it unchanged.
-- ---------------------------------------------------------------------------
create or replace function public.cancel_appointment(
  p_appointment_id uuid,
  p_reason text default null
)
returns public.appointments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor       uuid := (select auth.uid());
  v_appointment public.appointments;
  v_cutoff      integer;
  v_reason      text;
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

  if v_appointment.status = 'cancelled' then
    return v_appointment;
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

  v_reason := nullif(btrim(coalesce(p_reason, '')), '');

  update public.appointments
     set status = 'cancelled',
         cancelled_by = v_actor,
         cancellation_reason = v_reason,
         version = version + 1,
         updated_at = now()
   where id = p_appointment_id
  returning * into v_appointment;

  perform private.record_event(
    v_appointment.id,
    'appointment.cancelled',
    v_actor,
    'تم إلغاء الموعد',
    jsonb_build_object(
      'reason', v_reason,
      'status', v_appointment.status,
      'version', v_appointment.version
    )
  );

  return v_appointment;
end;
$$;

-- ---------------------------------------------------------------------------
-- public.approve_appointment — admin only, pending -> confirmed
-- ---------------------------------------------------------------------------
create or replace function public.approve_appointment(p_appointment_id uuid)
returns public.appointments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor       uuid := (select auth.uid());
  v_appointment public.appointments;
begin
  if v_actor is null then
    raise exception 'UNAUTHENTICATED' using errcode = 'P0001';
  end if;
  if not private.is_admin() then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  select * into v_appointment
    from public.appointments
   where id = p_appointment_id
   for update;

  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_appointment.status <> 'pending' then
    raise exception 'INVALID_TRANSITION' using errcode = 'P0001';
  end if;

  update public.appointments
     set status = 'confirmed',
         version = version + 1,
         updated_at = now()
   where id = p_appointment_id
  returning * into v_appointment;

  perform private.record_event(
    v_appointment.id,
    'appointment.approved',
    v_actor,
    'تم تأكيد الموعد',
    jsonb_build_object('status', v_appointment.status, 'version', v_appointment.version)
  );

  return v_appointment;
end;
$$;

-- ---------------------------------------------------------------------------
-- public.reject_appointment — admin only, pending -> cancelled (rejected)
-- ---------------------------------------------------------------------------
create or replace function public.reject_appointment(
  p_appointment_id uuid,
  p_reason text default null
)
returns public.appointments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor       uuid := (select auth.uid());
  v_appointment public.appointments;
  v_reason      text;
begin
  if v_actor is null then
    raise exception 'UNAUTHENTICATED' using errcode = 'P0001';
  end if;
  if not private.is_admin() then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  select * into v_appointment
    from public.appointments
   where id = p_appointment_id
   for update;

  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_appointment.status <> 'pending' then
    raise exception 'INVALID_TRANSITION' using errcode = 'P0001';
  end if;

  v_reason := coalesce(nullif(btrim(coalesce(p_reason, '')), ''), 'رفض إداري');

  update public.appointments
     set status = 'cancelled',
         cancelled_by = v_actor,
         cancellation_reason = v_reason,
         version = version + 1,
         updated_at = now()
   where id = p_appointment_id
  returning * into v_appointment;

  perform private.record_event(
    v_appointment.id,
    'appointment.rejected',
    v_actor,
    'تم رفض الموعد',
    jsonb_build_object('reason', v_reason, 'status', v_appointment.status)
  );

  return v_appointment;
end;
$$;

-- ---------------------------------------------------------------------------
-- public.complete_appointment — doctor (own) or admin, confirmed -> completed
-- ---------------------------------------------------------------------------
create or replace function public.complete_appointment(p_appointment_id uuid)
returns public.appointments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor       uuid := (select auth.uid());
  v_appointment public.appointments;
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
    private.is_admin()
    or private.is_doctor_of(v_appointment.doctor_id, v_actor)
  ) then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  if v_appointment.status <> 'confirmed' then
    raise exception 'INVALID_TRANSITION' using errcode = 'P0001';
  end if;

  update public.appointments
     set status = 'completed',
         version = version + 1,
         updated_at = now()
   where id = p_appointment_id
  returning * into v_appointment;

  perform private.record_event(
    v_appointment.id,
    'appointment.completed',
    v_actor,
    'تم إكمال الموعد',
    jsonb_build_object('status', v_appointment.status)
  );

  return v_appointment;
end;
$$;

-- ---------------------------------------------------------------------------
-- public.mark_no_show — doctor (own) or admin, confirmed -> no_show
-- ---------------------------------------------------------------------------
create or replace function public.mark_no_show(p_appointment_id uuid)
returns public.appointments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor       uuid := (select auth.uid());
  v_appointment public.appointments;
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
    private.is_admin()
    or private.is_doctor_of(v_appointment.doctor_id, v_actor)
  ) then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  if v_appointment.status <> 'confirmed' then
    raise exception 'INVALID_TRANSITION' using errcode = 'P0001';
  end if;

  update public.appointments
     set status = 'no_show',
         version = version + 1,
         updated_at = now()
   where id = p_appointment_id
  returning * into v_appointment;

  perform private.record_event(
    v_appointment.id,
    'appointment.no_show',
    v_actor,
    'تم تسجيل عدم الحضور',
    jsonb_build_object('status', v_appointment.status)
  );

  return v_appointment;
end;
$$;

-- ---------------------------------------------------------------------------
-- public.busy_ranges — privacy-preserving availability lookup.
-- Returns time ranges only: no patient, appointment or reason data.
-- ---------------------------------------------------------------------------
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
    and a.status <> 'cancelled'
    and a.start_at < p_to
    and a.end_at > p_from
  order by a.start_at;
$$;

-- ---------------------------------------------------------------------------
-- public.handle_new_user — auth.users -> profiles bridge
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_display_name text;
begin
  v_display_name := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'مستخدم'
  );

  insert into public.profiles (id, role, display_name, email, phone, is_guest)
  values (
    new.id,
    'patient',
    v_display_name,
    new.email,
    nullif(btrim(new.raw_user_meta_data ->> 'phone'), ''),
    case when new.raw_user_meta_data ->> 'is_guest' = 'true' then true else false end
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
revoke all on function private.current_role() from public;
revoke all on function private.is_admin() from public;
revoke all on function private.is_doctor_of(text, uuid) from public;
revoke all on function private.is_bookable_slot(text, text, timestamptz, uuid) from public;
revoke all on function private.record_event(uuid, public.event_type, uuid, text, jsonb) from public;

grant execute on function private.current_role() to authenticated;
grant execute on function private.is_admin() to authenticated;
grant execute on function private.is_doctor_of(text, uuid) to authenticated;

revoke all on function public.book_appointment(
  text, text, timestamptz, public.session_type, public.gender_preference, text, text, text
) from public;
grant execute on function public.book_appointment(
  text, text, timestamptz, public.session_type, public.gender_preference, text, text, text
) to authenticated;

revoke all on function public.reschedule_appointment(uuid, timestamptz) from public;
grant execute on function public.reschedule_appointment(uuid, timestamptz) to authenticated;

revoke all on function public.cancel_appointment(uuid, text) from public;
grant execute on function public.cancel_appointment(uuid, text) to authenticated;

revoke all on function public.approve_appointment(uuid) from public;
grant execute on function public.approve_appointment(uuid) to authenticated;

revoke all on function public.reject_appointment(uuid, text) from public;
grant execute on function public.reject_appointment(uuid, text) to authenticated;

revoke all on function public.complete_appointment(uuid) from public;
grant execute on function public.complete_appointment(uuid) to authenticated;

revoke all on function public.mark_no_show(uuid) from public;
grant execute on function public.mark_no_show(uuid) to authenticated;

revoke all on function public.busy_ranges(text, timestamptz, timestamptz) from public;
grant execute on function public.busy_ranges(text, timestamptz, timestamptz) to anon, authenticated;
