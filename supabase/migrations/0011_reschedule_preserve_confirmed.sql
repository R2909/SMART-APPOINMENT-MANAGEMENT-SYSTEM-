-- =============================================================================
-- 0011 — Reschedule preserves `confirmed` for admin / owning doctor (issue #19)
--
-- PROBLEM: public.reschedule_appointment (0004, redefined in 0010 §7c) forces
-- `status = 'pending'` for every actor. An admin or the appointment's own
-- doctor rescheduling an already-confirmed booking therefore demotes it to
-- `pending`, hiding it from completion until someone approves it again.
--
-- FIX (additive only — no table, column, constraint or trigger is touched):
--   The status written by reschedule_appointment becomes:
--     * 'confirmed' when the appointment is currently `confirmed` AND the
--       actor is an admin or the doctor that owns the appointment;
--     * 'pending' otherwise (patient reschedule of a confirmed booking, any
--       reschedule of a pending booking).
--   This mirrors rescheduleStatus() in lib/services/booking.ts so the static
--   adapter and the Supabase RPC agree.
--
-- Everything else from the 0010 body is kept intact: authz (patient / owning
-- doctor / admin), transition guard (`pending`/`confirmed` only), patient
-- cancellation cutoff, service lookup, stale-hold sweep on the target range,
-- slot validation with blocks_slot(), SLOT_TAKEN mapping, exclusion-violation
-- handling, appointment.rescheduled audit event, version/updated_at bump and
-- `expires_at = null` (appointments_set_pending_expiry trigger clears it for a
-- confirmed row and mints a fresh hold for a pending row).
--
-- IDEMPOTENT: `create or replace function`; safe to re-run.
--
-- ROLLBACK (manual; restores the 0010 §7c definition, no data impact):
--   begin;
--     -- re-run the `create or replace function public.reschedule_appointment`
--     -- block from supabase/migrations/0010_pending_expiry.sql §7c
--     -- (lines 632-756), then:
--     revoke all on function public.reschedule_appointment(uuid, timestamptz) from public;
--     grant execute on function public.reschedule_appointment(uuid, timestamptz) to authenticated;
--   commit;
-- =============================================================================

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
  v_new_status  public.appointment_status;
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

  -- 0011 (#19): admin / owning-doctor reschedules keep a confirmed booking
  -- confirmed; every other case (patient moving a confirmed booking, any
  -- reschedule of a pending booking) lands in pending again.
  if v_appointment.status = 'confirmed'
     and (private.is_admin() or private.is_doctor_of(v_appointment.doctor_id, v_actor))
  then
    v_new_status := 'confirmed'::public.appointment_status;
  else
    v_new_status := 'pending'::public.appointment_status;
  end if;

  begin
    -- expires_at is nulled on purpose so appointments_set_pending_expiry
    -- (private.set_pending_expiry) maintains the deadline for the new status:
    -- cleared for confirmed, minted fresh for pending (even when the row was
    -- already pending / already stale).
    update public.appointments
       set start_at = v_start,
           end_at = v_end,
           status = v_new_status,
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

comment on function public.reschedule_appointment(uuid, timestamptz) is
  'Moves a pending/confirmed appointment to a new slot. Admin or the owning doctor keeps a confirmed booking confirmed; patient reschedules and pending moves return to pending.';
