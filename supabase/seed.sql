-- =============================================================================
-- supabase/seed.sql — local-only seed hook
--
-- `supabase db reset` runs migrations first (0006 already seeds the catalog),
-- then this file. Keep it non-destructive so `reset` and a plain
-- `supabase db push` end in the same catalog state.
--
-- Demo AUTH USERS are intentionally NOT created here: passwords must never
-- live in SQL. Run `node scripts/seed-supabase.mjs` after `supabase start` to
-- create patient@demo.com / doctor@demo.com / admin@demo.com and link d1.
-- =============================================================================

-- Re-assert the single settings row (no-op if 0006 already inserted it).
insert into public.clinic_settings (
  id, timezone, secondary_timezone, locale,
  cancellation_cutoff_hours, lead_time_hours
)
values (1, 'Asia/Riyadh', 'Europe/Istanbul', 'ar', 24, 2)
on conflict (id) do nothing;
