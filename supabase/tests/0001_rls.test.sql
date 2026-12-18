-- =============================================================================
-- 0001_rls.test.sql — RLS / grant matrix
-- Run with: supabase test db
-- =============================================================================
begin;

select plan(14);

-- ---------------------------------------------------------------------------
-- Fixtures: auth.users -> profiles (via handle_new_user)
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
    now(), '{}'::jsonb, '{"display_name":"مريض أ"}'::jsonb, now(), now()
  ),
  (
    '22222222-2222-2222-2222-222222222222',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'patient.b@test.local', '',
    now(), '{}'::jsonb, '{"display_name":"مريض ب"}'::jsonb, now(), now()
  ),
  (
    '33333333-3333-3333-3333-333333333333',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'doctor.a@test.local', '',
    now(), '{}'::jsonb, '{"display_name":"د. سارة العتيبي"}'::jsonb, now(), now()
  ),
  (
    '44444444-4444-4444-4444-444444444444',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'admin@test.local', '',
    now(), '{}'::jsonb, '{"display_name":"أحمد المدير"}'::jsonb, now(), now()
  );

update public.profiles set role = 'doctor' where id = '33333333-3333-3333-3333-333333333333';
update public.profiles set role = 'admin'  where id = '44444444-4444-4444-4444-444444444444';
update public.doctors  set profile_id = '33333333-3333-3333-3333-333333333333' where id = 'd1';

-- Appointments: A on d1, B on d1 (same doctor, different slot), B on d2.
insert into public.appointments (
  id, patient_id, doctor_id, service_id, patient_name, start_at, end_at, status
)
values
  (
    'aaaaaaaa-0000-0000-0000-000000000001',
    '11111111-1111-1111-1111-111111111111', 'd1', 's1', 'مريض أ',
    date_trunc('day', now()) + interval '10 days 10 hours',
    date_trunc('day', now()) + interval '10 days 10 hours 50 minutes',
    'pending'
  ),
  (
    'aaaaaaaa-0000-0000-0000-000000000002',
    '22222222-2222-2222-2222-222222222222', 'd1', 's1', 'مريض ب',
    date_trunc('day', now()) + interval '10 days 11 hours',
    date_trunc('day', now()) + interval '10 days 11 hours 50 minutes',
    'pending'
  ),
  (
    'aaaaaaaa-0000-0000-0000-000000000003',
    '22222222-2222-2222-2222-222222222222', 'd2', 's2', 'مريض ب',
    date_trunc('day', now()) + interval '11 days 12 hours',
    date_trunc('day', now()) + interval '11 days 12 hours 50 minutes',
    'confirmed'
  );

-- ===========================================================================
-- Patient A
-- ===========================================================================
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}',
  true
);

select lives_ok(
  $sql$
    update public.profiles
       set display_name = 'ليان المحدثة'
     where id = '11111111-1111-1111-1111-111111111111'
  $sql$,
  'patient can update own display_name'
);

select throws_ok(
  $sql$
    update public.profiles
       set role = 'admin'
     where id = '11111111-1111-1111-1111-111111111111'
  $sql$,
  '42501',
  null,
  'patient cannot escalate profiles.role'
);

select is(
  (select count(*)::int from public.appointments),
  1,
  'patient sees only their own appointment'
);

select is(
  (select count(*)::int from public.appointments
    where id = 'aaaaaaaa-0000-0000-0000-000000000002'),
  0,
  'patient cannot read another patient appointment'
);

select throws_ok(
  $sql$
    insert into public.appointments (
      patient_id, doctor_id, service_id, patient_name, start_at, end_at
    )
    values (
      '11111111-1111-1111-1111-111111111111', 'd1', 's1', 'x',
      now() + interval '40 days', now() + interval '40 days 50 minutes'
    )
  $sql$,
  '42501',
  null,
  'client cannot insert appointments directly'
);

select throws_ok(
  $sql$
    update public.appointments
       set status = 'cancelled'
     where id = 'aaaaaaaa-0000-0000-0000-000000000001'
  $sql$,
  '42501',
  null,
  'client cannot update appointments directly'
);

select throws_ok(
  $sql$
    delete from public.appointments
     where id = 'aaaaaaaa-0000-0000-0000-000000000001'
  $sql$,
  '42501',
  null,
  'client cannot delete appointments directly'
);

-- ===========================================================================
-- Doctor (linked to d1)
-- ===========================================================================
select set_config(
  'request.jwt.claims',
  '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}',
  true
);

select is(
  (select count(*)::int from public.appointments),
  2,
  'doctor sees the appointments of their own schedule'
);

select is(
  (select count(*)::int from public.appointments
    where id = 'aaaaaaaa-0000-0000-0000-000000000003'),
  0,
  'doctor cannot read another doctor appointment'
);

-- ===========================================================================
-- Admin
-- ===========================================================================
select set_config(
  'request.jwt.claims',
  '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}',
  true
);

select is(
  (select count(*)::int from public.appointments),
  3,
  'admin reads every appointment'
);

-- ===========================================================================
-- anon
-- ===========================================================================
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select throws_ok(
  'select * from public.appointments',
  '42501',
  null,
  'anon cannot read appointments'
);

select is(
  (select count(id)::int from public.doctors where is_active),
  6,
  'anon reads the active doctor catalog'
);

select throws_ok(
  'select profile_id from public.doctors limit 1',
  '42501',
  null,
  'anon cannot read doctors.profile_id'
);

select is(
  (select count(id)::int from public.services where is_active),
  8,
  'anon reads the active service catalog'
);

reset role;

select * from finish();
rollback;
