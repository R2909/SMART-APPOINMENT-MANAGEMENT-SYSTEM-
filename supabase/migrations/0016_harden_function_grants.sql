-- =============================================================================
-- 0016 — Harden execute grants on 0012/0013 functions
--
-- Supabase's default privileges on `public` grant EXECUTE on newly created
-- functions to `anon` and `authenticated` explicitly. The `revoke ... from
-- public` in 0012/0013 did not remove those explicit grants, so:
--   * `cleanup_login_attempts(timestamptz)` (SECURITY DEFINER, deletes rows)
--     was callable by anon/authenticated with an arbitrary cutoff.
--   * `update_doctor_profile(...)` was callable by anon (it already rejects
--     with UNAUTHENTICATED, but should not be exposed at all).
--
-- This migration removes those grants; 0012/0013 themselves stay untouched.
--
-- Rollback (not recommended):
--   grant execute on function public.cleanup_login_attempts(timestamptz)
--     to anon, authenticated;
--   grant execute on function public.update_doctor_profile(
--     text, text, text, text, text[], public.session_type[]
--   ) to anon;
-- =============================================================================

revoke all on function public.cleanup_login_attempts(timestamptz)
  from public, anon, authenticated;
grant execute on function public.cleanup_login_attempts(timestamptz)
  to service_role;

revoke all on function public.update_doctor_profile(
  text, text, text, text, text[], public.session_type[]
) from public, anon;
grant execute on function public.update_doctor_profile(
  text, text, text, text, text[], public.session_type[]
) to authenticated, service_role;
