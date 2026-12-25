-- =============================================================================
-- 0013 — Doctor self-service profile update (issue #12 / D8)
--
-- Why an RPC instead of a bare RLS policy: `public.doctors` is admin-writable
-- only (`doctors_admin_write`, 0005_rls.sql). A doctor editing their own
-- profile must change a whitelist of display columns and never `is_active`,
-- `department_id`, `profile_id`, `gender`, `image`, or `years_experience`.
-- The SECURITY DEFINER function below enforces ownership through
-- `private.is_doctor_of()` and validates the editable fields before writing.
--
-- Phone is not on `doctors`; it lives on `profiles.phone`, which is already
-- self-writable (`profiles_update_self`, 0005_rls.sql:73-78).
--
-- IDEMPOTENT: `create or replace function`; safe to re-run.
--
-- Rollback:
--   drop function if exists public.update_doctor_profile(
--     text, text, text, text, text[], public.session_type[]
--   );
-- =============================================================================

create or replace function public.update_doctor_profile(
  p_doctor_id text,
  p_name text,
  p_title text,
  p_bio text,
  p_languages text[],
  p_session_types public.session_type[]
)
returns setof public.doctors
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_doctor public.doctors;
begin
  if auth.uid() is null then
    raise exception 'UNAUTHENTICATED' using errcode = 'P0001';
  end if;

  if not private.is_doctor_of(p_doctor_id, auth.uid()) then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  if p_name is null or length(btrim(p_name)) < 2 or length(btrim(p_name)) > 80 then
    raise exception 'INVALID_INPUT' using errcode = 'P0001', detail = 'name';
  end if;
  if p_title is null or length(btrim(p_title)) < 1 or length(btrim(p_title)) > 120 then
    raise exception 'INVALID_INPUT' using errcode = 'P0001', detail = 'title';
  end if;
  if p_bio is null or length(btrim(p_bio)) > 600 then
    raise exception 'INVALID_INPUT' using errcode = 'P0001', detail = 'bio';
  end if;
  if p_languages is null or cardinality(p_languages) < 1 or cardinality(p_languages) > 10 then
    raise exception 'INVALID_INPUT' using errcode = 'P0001', detail = 'languages';
  end if;
  if p_session_types is null or cardinality(p_session_types) < 1 then
    raise exception 'INVALID_INPUT' using errcode = 'P0001', detail = 'session_types';
  end if;

  update public.doctors
     set name = btrim(p_name),
         title = btrim(p_title),
         bio = btrim(p_bio),
         languages = p_languages,
         session_types = p_session_types,
         updated_at = now()
   where id = p_doctor_id
  returning * into v_doctor;

  if v_doctor.id is null then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  return next v_doctor;
  return;
end;
$$;

revoke all on function public.update_doctor_profile(
  text, text, text, text, text[], public.session_type[]
) from public;

grant execute on function public.update_doctor_profile(
  text, text, text, text, text[], public.session_type[]
) to authenticated;
