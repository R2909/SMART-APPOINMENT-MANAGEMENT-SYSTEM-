-- =============================================================================
-- 0003_events.test.sql — audit trail + busy_ranges privacy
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
    now(), '{}'::jsonb, '{"display_name":"مريض أ"}'::jsonb, now(), now()
  ),
  (
    '44444444-4444-4444-4444-444444444444',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'admin@test.local', '',
    now(), '{}'::jsonb, '{"display_name":"أحمد المدير"}'::jsonb, now(), now()
  );

update public.profiles set role = 'admin' where id = '44444444-4444-4444-4444-444444444444';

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
-- book -> approve -> cancel
-- ---------------------------------------------------------------------------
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
      'in_person', 'any', 'متابعة', 'evt-1', 'evt-fp'
    )
  ),
  true
);

-- anon can see that the slot is busy, but not who booked it.
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select is(
  (
    select count(*)::int
    from public.busy_ranges('d1', now() - interval '1 day', now() + interval '30 days')
  ),
  1,
  'anon sees one busy range for the booked slot'
);

-- admin approves
reset role;
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}',
  true
);

select public.approve_appointment(current_setting('test.booked_id')::uuid);

-- patient cancels
select set_config(
  'request.jwt.claims',
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}',
  true
);

select public.cancel_appointment(current_setting('test.booked_id')::uuid, 'تغيير الخطط');

-- cancelled slots are released
reset role;
set local role anon;

select is(
  (
    select count(*)::int
    from public.busy_ranges('d1', now() - interval '1 day', now() + interval '30 days')
  ),
  0,
  'cancelled appointments are released from busy_ranges'
);

-- ---------------------------------------------------------------------------
-- Audit rows are written by the RPCs
-- ---------------------------------------------------------------------------
reset role;

select is(
  (
    select count(*)::int
    from public.appointment_events
    where appointment_id = current_setting('test.booked_id')::uuid
      and event_type = 'appointment.created'
  ),
  1,
  'booking writes exactly one appointment.created event'
);

select is(
  (
    select count(*)::int
    from public.appointment_events
    where appointment_id = current_setting('test.booked_id')::uuid
      and event_type = 'appointment.approved'
  ),
  1,
  'approval writes exactly one appointment.approved event'
);

select is(
  (
    select count(*)::int
    from public.appointment_events
    where appointment_id = current_setting('test.booked_id')::uuid
      and event_type = 'appointment.cancelled'
  ),
  1,
  'cancellation writes exactly one appointment.cancelled event'
);

select is(
  (
    select count(*)::int
    from public.appointment_events
    where appointment_id = current_setting('test.booked_id')::uuid
  ),
  3,
  'the audit trail is append-only at three rows for this appointment'
);

-- ---------------------------------------------------------------------------
-- Clients cannot write the audit trail
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}',
  true
);

select throws_ok(
  $sql$
    insert into public.appointment_events (appointment_id, event_type)
    values (current_setting('test.booked_id')::uuid, 'appointment.created')
  $sql$,
  '42501',
  null,
  'clients cannot insert audit events'
);

select throws_ok(
  $sql$
    update public.appointment_events
       set summary = 'forged'
     where appointment_id = current_setting('test.booked_id')::uuid
  $sql$,
  '42501',
  null,
  'clients cannot update audit events'
);

select throws_ok(
  $sql$
    delete from public.appointment_events
     where appointment_id = current_setting('test.booked_id')::uuid
  $sql$,
  '42501',
  null,
  'clients cannot delete audit events'
);

-- ---------------------------------------------------------------------------
-- busy_ranges exposes times only
-- ---------------------------------------------------------------------------
reset role;

select ok(
  pg_get_function_result('public.busy_ranges(text,timestamptz,timestamptz)'::regprocedure)
    ilike '%start_at%end_at%'
  and pg_get_function_result('public.busy_ranges(text,timestamptz,timestamptz)'::regprocedure)
    not ilike '%patient%',
  'busy_ranges returns only start_at / end_at'
);

set local role anon;

select throws_ok(
  $sql$
    select patient_id
    from public.busy_ranges('d1', now() - interval '1 day', now() + interval '30 days')
  $sql$,
  '42703',
  null,
  'busy_ranges has no patient column to leak'
);

select throws_ok(
  'select * from public.appointment_events',
  '42501',
  null,
  'anon cannot read the audit trail'
);

reset role;

select * from finish();
rollback;
