-- =============================================================================
-- 0007 — Atomic schedule replacement RPC
--
-- Replaces a doctor's weekly availability rules (and optionally their
-- exceptions) in a single transaction. Either the whole payload is valid and
-- applied, or nothing changes (validation happens before any DELETE).
--
-- Authorization: admin, or the doctor whose profile owns p_doctor_id.
-- Writes bypass RLS through SECURITY DEFINER; clients never touch the tables.
--
-- Called by the Supabase adapter as:
--   rpc('replace_doctor_schedule', {
--     p_doctor_id: string,
--     p_rules: ScheduleRuleInput[],
--     p_exceptions: ScheduleExceptionInput[] | null,
--   })
--
-- p_rules:      [{ weekday, start_time, end_time, slot_minutes, buffer_minutes }]
-- p_exceptions: [{ date, kind?, start_time?, end_time?, is_closed?, reason?, note? }] | null
-- =============================================================================

create or replace function public.replace_doctor_schedule(
  p_doctor_id text,
  p_rules jsonb,
  p_exceptions jsonb default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor        uuid := (select auth.uid());
  v_item         jsonb;
  v_weekday      smallint;
  v_start        time;
  v_end          time;
  v_slot         integer;
  v_buffer       integer;
  v_key          text;
  v_seen         text[] := '{}';
  v_date         date;
  v_kind         text;
  v_closed_text  text;
  v_is_closed    boolean;
  v_reason       text;
  v_note         text;
begin
  if v_actor is null then
    raise exception 'UNAUTHENTICATED' using errcode = 'P0001';
  end if;

  if not exists (select 1 from public.doctors d where d.id = p_doctor_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  if not (private.is_admin() or private.is_doctor_of(p_doctor_id, v_actor)) then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  if p_rules is null or jsonb_typeof(p_rules) <> 'array' then
    raise exception 'INVALID_SCHEDULE' using errcode = 'P0001',
      detail = 'p_rules must be a JSON array';
  end if;

  if p_exceptions is not null and jsonb_typeof(p_exceptions) <> 'array' then
    raise exception 'INVALID_SCHEDULE' using errcode = 'P0001',
      detail = 'p_exceptions must be null or a JSON array';
  end if;

  -- -------------------------------------------------------------------------
  -- Validate every rule before mutating anything.
  -- -------------------------------------------------------------------------
  begin
    for v_item in select value from jsonb_array_elements(p_rules)
    loop
      if jsonb_typeof(v_item) <> 'object' then
        raise exception 'INVALID_SCHEDULE' using errcode = 'P0001',
          detail = 'each rule must be a JSON object';
      end if;

      if (v_item ->> 'weekday') is null
         or (v_item ->> 'start_time') is null
         or (v_item ->> 'end_time') is null then
        raise exception 'INVALID_SCHEDULE' using errcode = 'P0001',
          detail = 'each rule requires weekday, start_time and end_time';
      end if;

      v_weekday := (v_item ->> 'weekday')::smallint;
      v_start := (v_item ->> 'start_time')::time;
      v_end := (v_item ->> 'end_time')::time;
      v_slot := coalesce((v_item ->> 'slot_minutes')::integer, 30);
      v_buffer := coalesce((v_item ->> 'buffer_minutes')::integer, 0);

      if v_weekday < 0 or v_weekday > 6 then
        raise exception 'INVALID_SCHEDULE' using errcode = 'P0001',
          detail = 'weekday must be between 0 (Sunday) and 6 (Saturday)';
      end if;

      if v_start >= v_end then
        raise exception 'INVALID_SCHEDULE' using errcode = 'P0001',
          detail = 'start_time must be before end_time';
      end if;

      if v_slot <= 0 then
        raise exception 'INVALID_SCHEDULE' using errcode = 'P0001',
          detail = 'slot_minutes must be greater than zero';
      end if;

      if v_buffer < 0 then
        raise exception 'INVALID_SCHEDULE' using errcode = 'P0001',
          detail = 'buffer_minutes must be zero or greater';
      end if;

      v_key := v_weekday::text || '|' || v_start::text || '|' || v_end::text;
      if v_key = any (v_seen) then
        raise exception 'INVALID_SCHEDULE' using errcode = 'P0001',
          detail = 'duplicate weekday/start_time/end_time rule';
      end if;
      v_seen := array_append(v_seen, v_key);
    end loop;
  exception
    when others then
      raise exception 'INVALID_SCHEDULE' using errcode = 'P0001', detail = sqlerrm;
  end;

  -- -------------------------------------------------------------------------
  -- Validate every exception before mutating anything.
  -- -------------------------------------------------------------------------
  if p_exceptions is not null then
    v_seen := '{}';

    begin
      for v_item in select value from jsonb_array_elements(p_exceptions)
      loop
        if jsonb_typeof(v_item) <> 'object' then
          raise exception 'INVALID_SCHEDULE' using errcode = 'P0001',
            detail = 'each exception must be a JSON object';
        end if;

        if (v_item ->> 'date') is null then
          raise exception 'INVALID_SCHEDULE' using errcode = 'P0001',
            detail = 'each exception requires a date';
        end if;

        v_date := (v_item ->> 'date')::date;
        v_kind := coalesce(nullif(btrim(v_item ->> 'kind'), ''), 'block');

        if v_kind not in ('block', 'extra') then
          raise exception 'INVALID_SCHEDULE' using errcode = 'P0001',
            detail = 'kind must be block or extra';
        end if;

        v_start := nullif(btrim(coalesce(v_item ->> 'start_time', '')), '')::time;
        v_end := nullif(btrim(coalesce(v_item ->> 'end_time', '')), '')::time;

        if (v_start is null) <> (v_end is null) then
          raise exception 'INVALID_SCHEDULE' using errcode = 'P0001',
            detail = 'start_time and end_time must be provided together';
        end if;

        if v_start is not null and v_start >= v_end then
          raise exception 'INVALID_SCHEDULE' using errcode = 'P0001',
            detail = 'start_time must be before end_time';
        end if;

        v_closed_text := v_item ->> 'is_closed';
        if v_closed_text is null then
          v_is_closed := false;
        elsif v_closed_text in ('true', 't', '1') then
          v_is_closed := true;
        elsif v_closed_text in ('false', 'f', '0') then
          v_is_closed := false;
        else
          raise exception 'INVALID_SCHEDULE' using errcode = 'P0001',
            detail = 'is_closed must be a boolean';
        end if;

        v_reason := nullif(btrim(coalesce(v_item ->> 'reason', '')), '');
        v_note := nullif(btrim(coalesce(v_item ->> 'note', '')), '');

        v_key := v_date::text || '|' || v_kind || '|' ||
          coalesce(v_start::text, '') || '|' || coalesce(v_end::text, '');
        if v_key = any (v_seen) then
          raise exception 'INVALID_SCHEDULE' using errcode = 'P0001',
            detail = 'duplicate exception row';
        end if;
        v_seen := array_append(v_seen, v_key);
      end loop;
    exception
      when others then
        raise exception 'INVALID_SCHEDULE' using errcode = 'P0001', detail = sqlerrm;
    end;
  end if;

  -- -------------------------------------------------------------------------
  -- Apply: delete then insert, in this statement's transaction.
  -- -------------------------------------------------------------------------
  delete from public.availability_rules where doctor_id = p_doctor_id;

  insert into public.availability_rules (
    doctor_id, weekday, start_time, end_time, slot_minutes, buffer_minutes, is_active
  )
  select
    p_doctor_id,
    (r.value ->> 'weekday')::smallint,
    (r.value ->> 'start_time')::time,
    (r.value ->> 'end_time')::time,
    coalesce((r.value ->> 'slot_minutes')::integer, 30),
    coalesce((r.value ->> 'buffer_minutes')::integer, 0),
    true
  from jsonb_array_elements(p_rules) as r(value);

  if p_exceptions is not null then
    delete from public.availability_exceptions where doctor_id = p_doctor_id;

    insert into public.availability_exceptions (
      doctor_id, date, kind, start_time, end_time, is_closed, reason, note
    )
    select
      p_doctor_id,
      (e.value ->> 'date')::date,
      coalesce(nullif(btrim(e.value ->> 'kind'), ''), 'block'),
      nullif(btrim(coalesce(e.value ->> 'start_time', '')), '')::time,
      nullif(btrim(coalesce(e.value ->> 'end_time', '')), '')::time,
      case
        when (e.value ->> 'is_closed') in ('true', 't', '1') then true
        else false
      end,
      nullif(btrim(coalesce(e.value ->> 'reason', '')), ''),
      nullif(btrim(coalesce(e.value ->> 'note', '')), '')
    from jsonb_array_elements(p_exceptions) as e(value);
  end if;
end;
$$;

comment on function public.replace_doctor_schedule(text, jsonb, jsonb) is
  'Atomically replaces a doctor''s availability rules and (optionally) exceptions. Admin or the owning doctor only.';

revoke all on function public.replace_doctor_schedule(text, jsonb, jsonb) from public;
revoke all on function public.replace_doctor_schedule(text, jsonb, jsonb) from anon;
grant execute on function public.replace_doctor_schedule(text, jsonb, jsonb) to authenticated;
grant execute on function public.replace_doctor_schedule(text, jsonb, jsonb) to service_role;
