-- =============================================================================
-- 0005_pending_expiry.test.sql — issue #38
--
-- Proves the 0010_pending_expiry contract:
--   * a stale `pending` booking is sweeper-cancelled (status/expired_at/reason/event),
--   * its slot becomes bookable again,
--   * a fresh pending booking still blocks the slot,
--   * a pending booking mints a future expires_at, approval clears it,
--   * confirmed rows never carry a deadline and are never swept,
--   * the sweeper is idempotent and callable by service_role only.
--
-- Run with: supabase test db      (or: npm run test:db)
-- =============================================================================
begin;

select plan(17);

-- ---------------------------------------------------------------------------
-- Fixtures: two patients and an admin. handle_new_user() creates the profiles.
-- ---------------------------------------------------------------------------
insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
values
  (
    '11111111-1111-1111-1111-111111111111',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'patient.expiry.a@test.local', '',
    now(), '{}'::jsonb, '{"display_name":"مريض أ"}'::jsonb, now(), now()
  ),
  (
    '22222222-2222-2222-2222-222222222222',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'patient.expiry.b@test.local', '',
    now(), '{}'::jsonb, '{"display_name":"مريض ب"}'::jsonb, now(), now()
  ),
  (
    '44444444-4444-4444-4444-444444444444',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'admin.expiry@test.local', '',
    now(), '{}'::jsonb, '{"display_name":"مدير العيادة"}'::jsonb, now(), now()
  );

-- The owner may change roles (private.prevent_role_change allows postgres).
update public.profiles
   set role = 'admin'
 where id = '44444444-4444-4444-4444-444444444444';

-- A bookable d1/s1 slot: 10:00 Asia/Riyadh, next Sun–Thu day at least 72h away.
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

-- ---------------------------------------------------------------------------
-- A stale pending hold: created 3 days ago, TTL long passed, never swept.
-- Written as the owner (clients have no INSERT grant on appointments).
-- ---------------------------------------------------------------------------
insert into public.appointments (
  id, patient_id, doctor_id, service_id, patient_name,
  start_at, end_at, status, expires_at
)
values (
  'dddddddd-0000-0000-0000-000000000001',
  '11111111-1111-1111-1111-111111111111', 'd1', 's1', 'مريض أ',
  current_setting('test.slot_start')::timestamptz,
  current_setting('test.slot_start')::timestamptz + interval '50 minutes',
  'pending',
  now() - interval '1 hour'
);

select ok(
  (
    select a.status = 'pending' and a.expired_at is null and a.expires_at <= now()
    from public.appointments a
    where a.id = 'dddddddd-0000-0000-0000-000000000001'
  ),
  'a stale pending booking holds its slot before the sweep'
);

-- ===========================================================================
-- The sweeper
-- ===========================================================================
select is(
  public.expire_stale_appointments(500),
  1,
  'the sweeper expires exactly the one stale pending booking'
);

select is(
  (select status::text from public.appointments
    where id = 'dddddddd-0000-0000-0000-000000000001'),
  'cancelled',
  'the swept booking is cancelled'
);

select is(
  (select cancellation_reason from public.appointments
    where id = 'dddddddd-0000-0000-0000-000000000001'),
  'EXPIRED',
  'the sweep is tagged EXPIRED so it is distinguishable from a user cancel'
);

select ok(
  (
    select expired_at is not null and expires_at is null
    from public.appointments
    where id = 'dddddddd-0000-0000-0000-000000000001'
  ),
  'the sweep records expired_at and drops the hold deadline'
);

select ok(
  exists (
    select 1
    from public.appointment_events e
    where e.appointment_id = 'dddddddd-0000-0000-0000-000000000001'
      and e.event_type = 'appointment.cancelled'
      and e.payload ->> 'reason' = 'EXPIRED'
  ),
  'the sweep is audited in appointment_events'
);

select is(
  public.expire_stale_appointments(500),
  0,
  'the sweeper is idempotent (second run expires nothing)'
);

-- ===========================================================================
-- The freed slot is bookable again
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
      'in_person', 'any', 'بعد انتهاء المهلة', 'key-expiry-1', null
    )
  ),
  true
);

select is(
  (select status::text from public.appointments
    where id = current_setting('test.booked_id')::uuid),
  'pending',
  'a slot released by the sweeper is bookable again'
);

select ok(
  (select a.expires_at is not null and a.expires_at > now()
     from public.appointments a
    where a.id = current_setting('test.booked_id')::uuid),
  'a new pending booking gets a future expires_at'
);

-- ===========================================================================
-- A fresh pending booking still blocks the slot
-- ===========================================================================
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
  'a fresh pending booking still blocks the slot'
);

-- ===========================================================================
-- Approve clears the hold deadline
-- ===========================================================================
select set_config(
  'request.jwt.claims',
  '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}',
  true
);

select is(
  (
    select status::text
    from public.approve_appointment(current_setting('test.booked_id')::uuid)
  ),
  'confirmed',
  'an admin can approve a live pending booking'
);

select ok(
  (select expires_at is null from public.appointments
    where id = current_setting('test.booked_id')::uuid),
  'approval clears expires_at (a confirmed row carries no hold deadline)'
);

-- ===========================================================================
-- Confirmed rows are never touched
-- ===========================================================================
reset role;

insert into public.appointments (
  id, patient_id, doctor_id, service_id, patient_name,
  start_at, end_at, status, expires_at
)
values (
  'dddddddd-0000-0000-0000-000000000002',
  '11111111-1111-1111-1111-111111111111', 'd5', 's2', 'مريض أ',
  now() + interval '30 days',
  now() + interval '30 days 50 minutes',
  'confirmed',
  now() - interval '1 hour'
);

select ok(
  (select expires_at is null from public.appointments
    where id = 'dddddddd-0000-0000-0000-000000000002'),
  'a non-pending row never carries an expiry'
);

select public.expire_stale_appointments(500);

select is(
  (select status::text from public.appointments
    where id = 'dddddddd-0000-0000-0000-000000000002'),
  'confirmed',
  'the sweeper never touches confirmed rows'
);

-- ===========================================================================
-- Privileges: the sweeper is a service_role-only job
-- ===========================================================================
select ok(
  not has_function_privilege(
    'authenticated', 'public.expire_stale_appointments(integer)', 'execute'
  ),
  'authenticated cannot call the sweeper'
);

select ok(
  not has_function_privilege(
    'anon', 'public.expire_stale_appointments(integer)', 'execute'
  ),
  'anon cannot call the sweeper'
);

select ok(
  has_function_privilege(
    'service_role', 'public.expire_stale_appointments(integer)', 'execute'
  ),
  'service_role can call the sweeper'
);

select * from finish();
rollback;
