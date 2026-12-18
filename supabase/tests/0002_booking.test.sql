-- =============================================================================
-- 0002_booking.test.sql — book / replay / conflict / cancel / cutoff
-- Run with: supabase test db
-- =============================================================================
begin;

select plan(12);

-- ---------------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------------
insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
values
  (
    '11111111-1111-1111-1111-111111111111',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'patient.a@test.local', '',
    now(), '{}'::jsonb, '{"display_name":"مريض أ","phone":"0550000001"}'::jsonb, now(), now()
  ),
  (
    '22222222-2222-2222-2222-222222222222',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'patient.b@test.local', '',
    now(), '{}'::jsonb, '{"display_name":"مريض ب"}'::jsonb, now(), now()
  ),
  (
    '44444444-4444-4444-4444-444444444444',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'admin@test.local', '',
    now(), '{}'::jsonb, '{"display_name":"أحمد المدير"}'::jsonb, now(), now()
  );

-- A bookable d1/s1 slot: 10:00 Asia/Riyadh, on the next Sun–Thu day that is
-- at least 72h away (so the 24h patient cancellation cutoff does not apply).
select set_config(
  'test.slot_start',
  (
    select (((min(d)::date) + time '10:00') at time zone 'Asia/Riyadh')::text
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

-- ===========================================================================
-- Patient A books
-- ===========================================================================
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}',
  true
);

select set_config(
  'test.booked_id',
  (
    select id::text
    from public.book_appointment(
      'd1', 's1', current_setting('test.slot_start')::timestamptz,
      'in_person', 'any', 'قلق متكرر', 'key-1', 'fp-1'
    )
  ),
  true
);

select is(
  (select status::text from public.appointments
    where id = current_setting('test.booked_id')::uuid),
  'pending',
  'book_appointment creates a pending appointment'
);

select is(
  (select (extract(epoch from (end_at - start_at)) / 60)::numeric from public.appointments
    where id = current_setting('test.booked_id')::uuid),
  50::numeric,
  'end_at is derived from services.duration_min'
);

select is(
  (
    select id
    from public.book_appointment(
      'd1', 's1', current_setting('test.slot_start')::timestamptz,
      'in_person', 'any', 'قلق متكرر', 'key-1', 'fp-1'
    )
  ),
  current_setting('test.booked_id')::uuid,
  'idempotent replay returns the original appointment'
);

select throws_ok(
  $sql$
    select *
    from public.book_appointment(
      'd1', 's1', current_setting('test.slot_start')::timestamptz,
      'in_person', 'any', 'سبب مختلف', 'key-1', 'fp-different'
    )
  $sql$,
  'P0001',
  'IDEMPOTENCY_KEY_REUSED',
  'reusing a key with a different fingerprint is rejected'
);

-- A different patient competing for the same slot.
select set_config(
  'request.jwt.claims',
  '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}',
  true
);

select throws_ok(
  $sql$
    select *
    from public.book_appointment(
      'd1', 's1', current_setting('test.slot_start')::timestamptz,
      'in_person', 'any', null, null, null
    )
  $sql$,
  'P0001',
  'SLOT_TAKEN',
  'an overlapping booking is rejected'
);

-- ===========================================================================
-- Cancel frees the slot
-- ===========================================================================
select set_config(
  'request.jwt.claims',
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}',
  true
);

select is(
  (
    select status::text
    from public.cancel_appointment(current_setting('test.booked_id')::uuid, 'ظرف طارئ')
  ),
  'cancelled',
  'patient can cancel a future appointment'
);

select set_config(
  'test.booked2_id',
  (
    select id::text
    from public.book_appointment(
      'd1', 's1', current_setting('test.slot_start')::timestamptz,
      'in_person', 'any', null, 'key-2', null
    )
  ),
  true
);

select is(
  (select status::text from public.appointments
    where id = current_setting('test.booked2_id')::uuid),
  'pending',
  'cancelling an appointment frees its slot'
);

-- ===========================================================================
-- Half-open ranges: adjacent ranges are legal, overlaps are not.
-- (Direct inserts as the table owner: this exercises the DB constraint
--  independently of the RPC validation.)
-- ===========================================================================
reset role;

select lives_ok(
  $sql$
    insert into public.appointments (
      patient_id, doctor_id, service_id, patient_name, start_at, end_at, status
    )
    values
      (
        '11111111-1111-1111-1111-111111111111', 'd3', 's2', 'مريض أ',
        (((current_setting('test.work_date')::date + 2) + time '13:00') at time zone 'Asia/Riyadh'),
        (((current_setting('test.work_date')::date + 2) + time '13:00' + interval '50 minutes') at time zone 'Asia/Riyadh'),
        'pending'
      ),
      (
        '11111111-1111-1111-1111-111111111111', 'd3', 's2', 'مريض أ',
        (((current_setting('test.work_date')::date + 2) + time '13:50') at time zone 'Asia/Riyadh'),
        (((current_setting('test.work_date')::date + 2) + time '13:50' + interval '50 minutes') at time zone 'Asia/Riyadh'),
        'pending'
      )
  $sql$,
  'adjacent half-open ranges [13:00,13:50) and [13:50,14:40) are accepted'
);

select throws_ok(
  $sql$
    insert into public.appointments (
      patient_id, doctor_id, service_id, patient_name, start_at, end_at, status
    )
    values (
      '11111111-1111-1111-1111-111111111111', 'd3', 's2', 'مريض أ',
      (((current_setting('test.work_date')::date + 2) + time '13:40') at time zone 'Asia/Riyadh'),
      (((current_setting('test.work_date')::date + 2) + time '14:30') at time zone 'Asia/Riyadh'),
      'pending'
    )
  $sql$,
  '23P01',
  null,
  'an overlapping insert is rejected by the exclusion constraint'
);

-- ===========================================================================
-- Cutoff: an appointment inside 24h cannot be cancelled by a patient.
-- ===========================================================================
insert into public.appointments (
  id, patient_id, doctor_id, service_id, patient_name, start_at, end_at, status
)
values (
  'cccccccc-0000-0000-0000-000000000001',
  '11111111-1111-1111-1111-111111111111', 'd4', 's2', 'مريض أ',
  now() + interval '3 hours',
  now() + interval '3 hours 50 minutes',
  'confirmed'
);

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}',
  true
);

select throws_ok(
  $sql$
    select *
    from public.cancel_appointment('cccccccc-0000-0000-0000-000000000001', 'متأخر')
  $sql$,
  'P0001',
  'CUTOFF_PASSED',
  'patient cannot cancel inside the cancellation cutoff'
);

-- ===========================================================================
-- Auth + lead time
-- ===========================================================================
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);

select throws_ok(
  $sql$
    select *
    from public.book_appointment(
      'd6', 's2', now() + interval '40 days', 'online', 'any', null, null, null
    )
  $sql$,
  'P0001',
  'UNAUTHENTICATED',
  'a JWT without a subject cannot book'
);

select set_config(
  'request.jwt.claims',
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}',
  true
);

select throws_ok(
  $sql$
    select *
    from public.book_appointment(
      'd1', 's1', now() + interval '30 minutes', 'in_person', 'any', null, null, null
    )
  $sql$,
  'P0001',
  'OUTSIDE_AVAILABILITY',
  'the clinic lead time is enforced'
);

reset role;

select * from finish();
rollback;
