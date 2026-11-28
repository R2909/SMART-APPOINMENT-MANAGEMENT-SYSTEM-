-- =============================================================================
-- 0004_schedule.test.sql — replace_doctor_schedule authorization + atomicity
-- Run with: supabase test db
-- =============================================================================
begin;

select plan(16);

-- ---------------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------------
insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
values
  (
    '55555555-5555-5555-5555-555555555555',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'doctor.one@test.local', '',
    now(), '{}'::jsonb, '{"display_name":"د. سارة العتيبي"}'::jsonb, now(), now()
  ),
  (
    '66666666-6666-6666-6666-666666666666',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'doctor.two@test.local', '',
    now(), '{}'::jsonb, '{"display_name":"د. آرجون ميهتا"}'::jsonb, now(), now()
  ),
  (
    '44444444-4444-4444-4444-444444444444',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'admin@test.local', '',
    now(), '{}'::jsonb, '{"display_name":"أحمد المدير"}'::jsonb, now(), now()
  ),
  (
    '11111111-1111-1111-1111-111111111111',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'patient.a@test.local', '',
    now(), '{}'::jsonb, '{"display_name":"مريض أ"}'::jsonb, now(), now()
  );

update public.profiles set role = 'doctor' where id = '55555555-5555-5555-5555-555555555555';
update public.profiles set role = 'doctor' where id = '66666666-6666-6666-6666-666666666666';
update public.profiles set role = 'admin'  where id = '44444444-4444-4444-4444-444444444444';

update public.doctors set profile_id = '55555555-5555-5555-5555-555555555555' where id = 'd1';
update public.doctors set profile_id = '66666666-6666-6666-6666-666666666666' where id = 'd2';

-- ===========================================================================
-- Doctor replaces their own schedule
-- ===========================================================================
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"55555555-5555-5555-5555-555555555555","role":"authenticated"}',
  true
);

select lives_ok(
  $sql$
    select public.replace_doctor_schedule(
      'd1',
      '[
        {"weekday":0,"start_time":"08:00","end_time":"12:00","slot_minutes":30,"buffer_minutes":10},
        {"weekday":1,"start_time":"08:00","end_time":"12:00","slot_minutes":45,"buffer_minutes":5}
      ]'::jsonb,
      null
    )
  $sql$,
  'a doctor can replace their own weekly schedule'
);

reset role;

select is(
  (select count(*)::int from public.availability_rules where doctor_id = 'd1'),
  2,
  'the schedule now contains exactly the new rules'
);

select is(
  (
    select count(*)::int
    from public.availability_rules
    where doctor_id = 'd1'
      and start_time = time '09:00'
      and end_time = time '17:00'
  ),
  0,
  'the seeded 09:00-17:00 rules were removed'
);

select is(
  (
    select count(*)::int
    from public.availability_rules
    where doctor_id = 'd1'
      and start_time = time '08:00'
      and end_time = time '12:00'
      and slot_minutes = 45
      and buffer_minutes = 5
  ),
  1,
  'new rule values were stored'
);

-- ===========================================================================
-- Another doctor cannot replace d1's schedule
-- ===========================================================================
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"66666666-6666-6666-6666-666666666666","role":"authenticated"}',
  true
);

select throws_ok(
  $sql$
    select public.replace_doctor_schedule(
      'd1',
      '[{"weekday":0,"start_time":"09:00","end_time":"10:00","slot_minutes":30,"buffer_minutes":0}]'::jsonb,
      null
    )
  $sql$,
  'P0001',
  'FORBIDDEN',
  'a doctor cannot replace another doctor schedule'
);

-- ===========================================================================
-- Admin can replace any doctor schedule
-- ===========================================================================
select set_config(
  'request.jwt.claims',
  '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}',
  true
);

select lives_ok(
  $sql$
    select public.replace_doctor_schedule(
      'd2',
      '[{"weekday":2,"start_time":"13:00","end_time":"17:00","slot_minutes":60,"buffer_minutes":0}]'::jsonb,
      null
    )
  $sql$,
  'an admin can replace any doctor schedule'
);

reset role;

select is(
  (select count(*)::int from public.availability_rules where doctor_id = 'd2'),
  1,
  'd2 has exactly the one new rule'
);

select is(
  (
    select count(*)::int
    from public.availability_rules
    where doctor_id = 'd2'
      and start_time = time '10:00'
      and end_time = time '18:00'
  ),
  0,
  'd2 old rules were removed'
);

-- ===========================================================================
-- Exceptions: replaced only when provided
-- ===========================================================================
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"55555555-5555-5555-5555-555555555555","role":"authenticated"}',
  true
);

select lives_ok(
  $sql$
    select public.replace_doctor_schedule(
      'd1',
      '[{"weekday":0,"start_time":"08:00","end_time":"12:00","slot_minutes":30,"buffer_minutes":10}]'::jsonb,
      '[
        {"date":"2026-12-24","kind":"block","is_closed":true,"reason":"إجازة","note":"عطلة"},
        {"date":"2026-12-25","kind":"block","start_time":"09:00","end_time":"11:00","is_closed":false,"note":"اجتماع"}
      ]'::jsonb
    )
  $sql$,
  'a doctor can replace rules and exceptions together'
);

reset role;

select is(
  (select count(*)::int from public.availability_exceptions where doctor_id = 'd1'),
  2,
  'both exceptions were inserted'
);

set local role authenticated;

select lives_ok(
  $sql$
    select public.replace_doctor_schedule(
      'd1',
      '[{"weekday":0,"start_time":"08:00","end_time":"12:00","slot_minutes":30,"buffer_minutes":10}]'::jsonb,
      '[{"date":"2026-12-24","kind":"block","is_closed":true,"reason":"إجازة"}]'::jsonb
    )
  $sql$,
  'a second call can replace the exception set'
);

reset role;

select is(
  (select count(*)::int from public.availability_exceptions where doctor_id = 'd1'),
  1,
  'old exceptions were removed by the replacement'
);

-- Passing null must leave existing exceptions untouched.
set local role authenticated;

select public.replace_doctor_schedule(
  'd1',
  '[{"weekday":0,"start_time":"08:00","end_time":"12:00","slot_minutes":30,"buffer_minutes":10}]'::jsonb,
  null
);

reset role;

select is(
  (select count(*)::int from public.availability_exceptions where doctor_id = 'd1'),
  1,
  'null p_exceptions leaves the exception set untouched'
);

-- ===========================================================================
-- Malformed input and non-owner access
-- ===========================================================================
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"55555555-5555-5555-5555-555555555555","role":"authenticated"}',
  true
);

select throws_ok(
  $sql$
    select public.replace_doctor_schedule(
      'd1',
      '[{"weekday":9,"start_time":"09:00","end_time":"10:00","slot_minutes":30,"buffer_minutes":0}]'::jsonb,
      null
    )
  $sql$,
  'P0001',
  'INVALID_SCHEDULE',
  'weekday outside 0..6 is rejected'
);

select throws_ok(
  $sql$
    select public.replace_doctor_schedule(
      'd1',
      '[{"weekday":0,"start_time":"12:00","end_time":"11:00","slot_minutes":30,"buffer_minutes":0}]'::jsonb,
      null
    )
  $sql$,
  'P0001',
  'INVALID_SCHEDULE',
  'start_time after end_time is rejected'
);

select set_config(
  'request.jwt.claims',
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}',
  true
);

select throws_ok(
  $sql$
    select public.replace_doctor_schedule(
      'd1',
      '[{"weekday":0,"start_time":"09:00","end_time":"10:00","slot_minutes":30,"buffer_minutes":0}]'::jsonb,
      null
    )
  $sql$,
  'P0001',
  'FORBIDDEN',
  'a patient cannot replace a doctor schedule'
);

reset role;

select * from finish();
rollback;
