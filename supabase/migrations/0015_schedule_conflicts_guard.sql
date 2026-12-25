-- =============================================================================
-- 0015 — Schedule conflict guard index (issue #14)
--
-- The SCHEDULE_CONFLICTS guard itself lives in the shared service layer
-- (`findScheduleConflicts` in lib/services/schedule.ts), which both static and
-- Supabase adapters call before `replaceSchedule`; the UI already renders the
-- SCHEDULE_CONFLICTS error with the conflicting appointment ids. This additive
-- migration adds the index that backs the future-active-appointments lookup
-- per doctor (`AppointmentRepository.listActiveByDoctor`).
--
-- Rollback:
--   drop index if exists public.appointments_doctor_future_active_idx;
-- =============================================================================

create index if not exists appointments_doctor_future_active_idx
  on public.appointments (doctor_id, start_at)
  where status <> 'cancelled';
