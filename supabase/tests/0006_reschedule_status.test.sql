-- =============================================================================
-- 0006_reschedule_status.test.sql — issue #19
--
-- Proves the 0011_reschedule_preserve_confirmed contract for
-- public.reschedule_appointment(uuid, timestamptz):
--   * admin rescheduling a confirmed appointment keeps it confirmed,
--   * the owning doctor rescheduling a confirmed appointment keeps it confirmed,
--   * a patient rescheduling a confirmed appointment returns it to pending,
--   * admin rescheduling a pending appointment keeps it pending,
--   * the owning doctor rescheduling a pending appointment keeps it pending,
--   * a non-owner doctor cannot reschedule someone else's appointment (FORBIDDEN).
--
-- Run with: supabase test db      (or: npm run test:db)
-- =============================================================================
begin;

select plan(6);

-- ---------------------------------------------------------------------------
-- Fixtures: patient, admin, owning doctor (d1), non-owner doctor (d2).
-- handle_new_user() creates the profiles with role 'patient'.
-- ---------------------------------------------------------------------------
insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
values
  (
    '11111111-1111-1111-1111-111111111111',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'patient.reschedule@test.local', '',
    now(), '{}'::jsonb, '{"display_name":"مريض أ"}'::jsonb, now(), now()
  ),
  (
    '44444444-4444-4444-4444-444444444444',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'admin.reschedule@test.local', '',
    now(), '{}'::jsonb, '{"display_name":"أحمد المدير"}'::jsonb, now(), now()
  ),
  (
    '55555555-5555-5555-5555-555555555555',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'doctor.owner.reschedule@test.local', '',
    now(), '{}'::jsonb, '{"display_name":"د. سارة العتيبي"}'::jsonb, now(), now()
  ),
  (
    '66666666-6666-6666-6666-666666666666',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'doctor.other.reschedule@test.local', '',
    now(), '{}'::jsonb, '{"display_name":"د. آرجون ميهتا"}'::jsonb, now(), now()
  );

update public.profiles set role = 'admin'  where id = '44444444-4444-4444-4444-444444444444';
update public.profiles set role = 'doctor' where id = '55555555-5555-5555-5555-555555555555';
update public.profiles set role = 'doctor' where id = '66666666-6666-6666-6666-666666666666';

update public.doctors set profile_id = '55555555-5555-5555-5555-555555555555' where id = 'd1';
update public.doctors set profile_id = '66666666-6666-6666-6666-666666666666' where id = 'd2';

-- Two bookable d1/s1 workdays: Sun–Thu, 10:00 Asia/Riyadh at least 72h away
-- (beyond the 24h patient cutoff and the 2h lead time). All slots below sit on
-- d1's seeded 09:00–17:00 rule and the 60-minute grid (50-min service + 10-min
-- buffer), so 09:00, 10:00, ..., 16:00 are all valid aligned starts.
select set_config(
  'test.work_date',
  (
    select (min(d)::date)::text
    from generate_series(
      (current_date + 1)::timestamp,
      (current_date + 28)::timestamp,
      interval '1 day'
    ) d
    where extract(dow from d) between 0 and 4
      and (((d::date) + time '10:00') at time zone 'Asia/Riyadh') > now() + interval '72 hours'
  ),
  true
);

select set_config(
  'test.work_date2',
  (
    select (min(d)::date)::text
    from generate_series(
      (current_date + 1)::timestamp,
      (current_date + 60)::timestamp,
      interval '1 day'
    ) d
    where extract(dow from d) between 0 and 4
      and (d::date) > current_setting('test.work_date')::date
      and (((d::date) + time '10:00') at time zone 'Asia/Riyadh') > now() + interval '72 hours'
  ),
  true
);

-- ---------------------------------------------------------------------------
-- Appointments (written as the owner: clients have no direct INSERT grant).
-- Day 1: 09:00, 11:00, 13:00, 15:00 — each reschedules to the next free hour.
-- Day 2: 09:00, 11:00 — reschedule targets are 10:00 and 12:00.
-- ---------------------------------------------------------------------------
insert into public.appointments (
  id, patient_id, doctor_id, service_id, patient_name,
  start_at, end_at, status
)
values
  -- e1: confirmed, admin will move 09:00 -> 10:00 on day 1.
  (
    'eeeeeeee-0000-0000-0000-000000000001',
    '11111111-1111-1111-1111-111111111111', 'd1', 's1', 'مريض أ',
    (((current_setting('test.work_date')::date) + time '09:00') at time zone 'Asia/Riyadh'),
    (((current_setting('test.work_date')::date) + time '09:50') at time zone 'Asia/Riyadh'),
    'confirmed'
  ),
  -- e2: confirmed, owning doctor will move 11:00 -> 12:00 on day 1.
  (
    'eeeeeeee-0000-0000-0000-000000000002',
    '11111111-1111-1111-1111-111111111111', 'd1', 's1', 'مريض أ',
    (((current_setting('test.work_date')::date) + time '11:00') at time zone 'Asia/Riyadh'),
    (((current_setting('test.work_date')::date) + time '11:50') at time zone 'Asia/Riyadh'),
    'confirmed'
  ),
  -- e3: confirmed, patient will move 13:00 -> 14:00 on day 1.
  (
    'eeeeeeee-0000-0000-0000-000000000003',
    '11111111-1111-1111-1111-111111111111', 'd1', 's1', 'مريض أ',
    (((current_setting('test.work_date')::date) + time '13:00') at time zone 'Asia/Riyadh'),
    (((current_setting('test.work_date')::date) + time '13:50') at time zone 'Asia/Riyadh'),
    'confirmed'
  ),
  -- e4: pending, admin will move 15:00 -> 16:00 on day 1.
  (
    'eeeeeeee-0000-0000-0000-000000000004',
    '11111111-1111-1111-1111-111111111111', 'd1', 's1', 'مريض أ',
    (((current_setting('test.work_date')::date) + time '15:00') at time zone 'Asia/Riyadh'),
    (((current_setting('test.work_date')::date) + time '15:50') at time zone 'Asia/Riyadh'),
    'pending'
  ),
  -- e5: pending, owning doctor will move 09:00 -> 10:00 on day 2.
  (
    'eeeeeeee-0000-0000-0000-000000000005',
    '11111111-1111-1111-1111-111111111111', 'd1', 's1', 'مريض أ',
    (((current_setting('test.work_date2')::date) + time '09:00') at time zone 'Asia/Riyadh'),
    (((current_setting('test.work_date2')::date) + time '09:50') at time zone 'Asia/Riyadh'),
    'pending'
  ),
  -- e6: confirmed, non-owner doctor (d2) will attempt 11:00 -> 12:00 on day 2.
  (
    'eeeeeeee-0000-0000-0000-000000000006',
    '11111111-1111-1111-1111-111111111111', 'd1', 's1', 'مريض أ',
    (((current_setting('test.work_date2')::date) + time '11:00') at time zone 'Asia/Riyadh'),
    (((current_setting('test.work_date2')::date) + time '11:50') at time zone 'Asia/Riyadh'),
    'confirmed'
  );

-- ===========================================================================
-- Admin reschedules a confirmed appointment -> stays confirmed
-- ===========================================================================
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}',
  true
);

select is(
  (
    select status::text
    from public.reschedule_appointment(
      'eeeeeeee-0000-0000-0000-000000000001',
      (((current_setting('test.work_date')::date) + time '10:00') at time zone 'Asia/Riyadh')
    )
  ),
  'confirmed',
  'an admin rescheduling a confirmed appointment keeps it confirmed'
);

-- ===========================================================================
-- Owning doctor reschedules a confirmed appointment -> stays confirmed
-- ===========================================================================
select set_config(
  'request.jwt.claims',
  '{"sub":"55555555-5555-5555-5555-555555555555","role":"authenticated"}',
  true
);

select is(
  (
    select status::text
    from public.reschedule_appointment(
      'eeeeeeee-0000-0000-0000-000000000002',
      (((current_setting('test.work_date')::date) + time '12:00') at time zone 'Asia/Riyadh')
    )
  ),
  'confirmed',
  'the owning doctor rescheduling a confirmed appointment keeps it confirmed'
);

-- ===========================================================================
-- Patient reschedules a confirmed appointment -> back to pending
-- ===========================================================================
select set_config(
  'request.jwt.claims',
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}',
  true
);

select is(
  (
    select status::text
    from public.reschedule_appointment(
      'eeeeeeee-0000-0000-0000-000000000003',
      (((current_setting('test.work_date')::date) + time '14:00') at time zone 'Asia/Riyadh')
    )
  ),
  'pending',
  'a patient rescheduling a confirmed appointment returns it to pending'
);

-- ===========================================================================
-- Admin reschedules a pending appointment -> stays pending
-- ===========================================================================
select set_config(
  'request.jwt.claims',
  '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}',
  true
);

select is(
  (
    select status::text
    from public.reschedule_appointment(
      'eeeeeeee-0000-0000-0000-000000000004',
      (((current_setting('test.work_date')::date) + time '16:00') at time zone 'Asia/Riyadh')
    )
  ),
  'pending',
  'an admin rescheduling a pending appointment keeps it pending'
);

-- ===========================================================================
-- Owning doctor reschedules a pending appointment -> stays pending
-- ===========================================================================
select set_config(
  'request.jwt.claims',
  '{"sub":"55555555-5555-5555-5555-555555555555","role":"authenticated"}',
  true
);

select is(
  (
    select status::text
    from public.reschedule_appointment(
      'eeeeeeee-0000-0000-0000-000000000005',
      (((current_setting('test.work_date2')::date) + time '10:00') at time zone 'Asia/Riyadh')
    )
  ),
  'pending',
  'the owning doctor rescheduling a pending appointment keeps it pending'
);

-- ===========================================================================
-- Non-owner doctor cannot reschedule d1's appointment
-- ===========================================================================
select set_config(
  'request.jwt.claims',
  '{"sub":"66666666-6666-6666-6666-666666666666","role":"authenticated"}',
  true
);

select throws_ok(
  $sql$
    select *
    from public.reschedule_appointment(
      'eeeeeeee-0000-0000-0000-000000000006',
      (((current_setting('test.work_date2')::date) + time '12:00') at time zone 'Asia/Riyadh')
    )
  $sql$,
  'P0001',
  'FORBIDDEN',
  'a doctor who does not own the appointment cannot reschedule it'
);

reset role;

select * from finish();
rollback;
