-- =============================================================================
-- supabase/seed.sql — seed hook kept for Supabase CLI metadata
--
-- Supabase Cloud only: this project does not use Docker or a local Supabase
-- stack. Migrations seed the catalog (0006); keep this file non-destructive so
-- `supabase db push` and seed runs end in the same catalog state.
--
-- Demo AUTH USERS are intentionally NOT created here: passwords must never
-- live in SQL. Run `npm run db:seed` (scripts/seed-supabase.mjs) to create
-- patient@demo.com / doctor@demo.com / admin@demo.com and link d1.
-- =============================================================================

-- Re-assert the single settings row (no-op if 0006 already inserted it).
insert into public.clinic_settings (
  id, timezone, secondary_timezone, locale,
  cancellation_cutoff_hours, lead_time_hours
)
values (1, 'Asia/Riyadh', 'Europe/Istanbul', 'ar', 24, 2)
on conflict (id) do nothing;
