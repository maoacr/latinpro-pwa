-- S10 status reasons and level history: profiles.status_reason_kind rules, the
-- enrollment_level_history table (RLS per role, audit, sync of the enrollment) and
-- public.current_enrollment_level() with past and future effective dates.
begin;
create extension if not exists pgtap with schema extensions;

select plan(54);

-- ---------------------------------------------------------------------------
-- Fixtures (as the database owner)
--   A  = active admin                                       ...0a
--   C1 = coach of G1 (competitive level 4), where U1 trains  ...c1
--   U1 = athlete: competitive level 3 (E1) + recreational (E1R)  ...b1
--   U2 = athlete: competitive level 2 (E2), no coach        ...b2
-- ---------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'srl-admin@test.local'),
  ('00000000-0000-0000-0000-0000000000c1', 'srl-coach1@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'srl-athlete1@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'srl-athlete2@test.local');

insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number) values
  ('00000000-0000-0000-0000-00000000000a', 'admin', 'srladmin', 'Ada', 'Admin', 'CC', '7201'),
  ('00000000-0000-0000-0000-0000000000c1', 'coach', 'srlcoachone', 'Carla', 'Uno', 'CC', '8201'),
  ('00000000-0000-0000-0000-0000000000b1', 'athlete', 'srlathleteone', 'Ana', 'Uno', 'TI', '9201'),
  ('00000000-0000-0000-0000-0000000000b2', 'athlete', 'srlathletetwo', 'Bea', 'Dos', 'TI', '9202');

-- Registered long ago, so the backdated entries below are after the registration date (S11).
update public.profiles set created_at = now() - interval '1000 days'
where id in ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b2');

insert into public.enrollments (id, athlete_id, discipline_id, modality, level)
select v.id::uuid, v.athlete_id::uuid, d.id, v.modality::public.modality, v.level::smallint
from public.disciplines d
cross join (values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000b1', 'competitive', 3),
  ('00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000000b1', 'recreational', null),
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000b2', 'competitive', 2)
) as v (id, athlete_id, modality, level)
where d.name = 'Gimnasia artística';

insert into public.groups (name, discipline_id, levels, recreational, coach_id)
select 'Grupo', d.id, '{4}'::smallint[], false, '00000000-0000-0000-0000-0000000000c1'
from public.disciplines d where d.name = 'Gimnasia artística';

-- A coach reads the athletes of her groups, not everyone of the level.
insert into public.athlete_group_memberships (athlete_id, group_id, from_date)
select '00000000-0000-0000-0000-0000000000b1', g.id, '2026-01-01'
from public.groups g where g.coach_id = '00000000-0000-0000-0000-0000000000c1';

-- ---------------------------------------------------------------------------
-- Schema
-- ---------------------------------------------------------------------------

select enum_has_labels(
  'public', 'status_reason_kind',
  array['injury', 'city_change', 'economic', 'academy_change', 'other'],
  'status_reason_kind has the five designed reasons in order'
);
select has_column('public', 'profiles', 'status_reason_kind', 'profiles.status_reason_kind exists');
select col_type_is('public', 'profiles', 'status_reason_kind', 'status_reason_kind', 'profiles.status_reason_kind is the enum');
select has_table('public', 'enrollment_level_history', 'enrollment_level_history exists');
select columns_are(
  'public', 'enrollment_level_history',
  array['id', 'enrollment_id', 'modality', 'level', 'effective_from', 'created_by', 'created_at'],
  'enrollment_level_history columns'
);
select col_not_null('public', 'enrollment_level_history', 'effective_from', 'effective_from is required');
select fk_ok(
  'public', 'enrollment_level_history', 'enrollment_id',
  'public', 'enrollments', 'id',
  'enrollment_id references enrollments'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.enrollment_level_history'::regclass),
  'RLS is enabled on enrollment_level_history'
);
select has_function('public', 'current_enrollment_level', array['uuid'], 'current_enrollment_level(uuid) exists');
select ok(
  has_function_privilege('authenticated', 'public.current_enrollment_level(uuid)', 'execute')
  and has_function_privilege('service_role', 'public.current_enrollment_level(uuid)', 'execute'),
  'authenticated and service_role can execute current_enrollment_level'
);
select ok(
  not has_function_privilege('anon', 'public.current_enrollment_level(uuid)', 'execute'),
  'anon cannot execute current_enrollment_level'
);

-- ---------------------------------------------------------------------------
-- profiles.status_reason_kind constraints
-- ---------------------------------------------------------------------------

select lives_ok(
  $$update public.profiles set status = 'inactive', status_reason_kind = 'injury', status_reason = null
    where id = '00000000-0000-0000-0000-0000000000b2'$$,
  'inactive with a listed reason and no text is valid'
);
select lives_ok(
  $$update public.profiles set status = 'retired', status_reason_kind = 'other', status_reason = 'Viaje largo'
    where id = '00000000-0000-0000-0000-0000000000b2'$$,
  'retired with Otro and its text is valid'
);
select throws_ok(
  $$update public.profiles set status_reason_kind = 'other', status_reason = '  '
    where id = '00000000-0000-0000-0000-0000000000b2'$$,
  '23514', null, 'Otro requires the free text'
);
select throws_ok(
  $$update public.profiles set status = 'inactive', status_reason_kind = null, status_reason = null
    where id = '00000000-0000-0000-0000-0000000000b2'$$,
  '23514', null, 'an inactive athlete requires a reason kind'
);
select throws_ok(
  $$update public.profiles set status = 'active', status_reason_kind = 'economic', status_reason = null
    where id = '00000000-0000-0000-0000-0000000000b2'$$,
  '23514', null, 'an active profile has no reason kind'
);
select lives_ok(
  $$update public.profiles set status = 'active', status_reason_kind = null, status_reason = null
    where id = '00000000-0000-0000-0000-0000000000b2'$$,
  'reactivating clears the reason'
);
update public.profiles set status = 'inactive', status_reason_kind = null, status_reason = 'Texto libre'
  where id = '00000000-0000-0000-0000-0000000000b2';
select results_eq(
  $$select status_reason_kind::text, status_reason from public.profiles
    where id = '00000000-0000-0000-0000-0000000000b2'$$,
  $$values ('other'::text, 'Texto libre'::text)$$,
  'a free-text reason without a kind is stored as Otro'
);
update public.profiles set status = 'active', status_reason_kind = null, status_reason = null
  where id = '00000000-0000-0000-0000-0000000000b2';

-- Backfill (run by the migration on existing data): no non-active athlete lacks a kind,
-- no Otro lacks its text, every enrollment has a history entry.
select is_empty(
  $$select id from public.profiles where role = 'athlete' and status <> 'active' and status_reason_kind is null$$,
  'backfill: every non-active athlete has a reason kind'
);
select is_empty(
  $$select id from public.enrollments e
    where not exists (select 1 from public.enrollment_level_history h where h.enrollment_id = e.id)$$,
  'backfill: every enrollment has at least one history entry'
);

-- ---------------------------------------------------------------------------
-- Initial history entry, constraints and audit
-- ---------------------------------------------------------------------------

select results_eq(
  $$select modality::text, level, effective_from, created_by from public.enrollment_level_history
    where enrollment_id = '00000000-0000-0000-0000-0000000000e1'$$,
  $$values ('competitive'::text, 3::smallint, (now() at time zone 'America/Bogota')::date, null::uuid)$$,
  'a new enrollment gets its initial history entry (effective the day it was created)'
);

-- Move the initial entries back so the backdating cases below have room.
update public.enrollment_level_history
set effective_from = (now() at time zone 'America/Bogota')::date - 500
where enrollment_id in ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e2');
select throws_ok(
  $$insert into public.enrollment_level_history (enrollment_id, modality, level, effective_from)
    values ('00000000-0000-0000-0000-0000000000e1', 'competitive', 6, current_date)$$,
  '23514', null, 'competitive levels are 1-5'
);
select throws_ok(
  $$insert into public.enrollment_level_history (enrollment_id, modality, level, effective_from)
    values ('00000000-0000-0000-0000-0000000000e1', 'recreational', 2, current_date)$$,
  '23514', null, 'recreational has no level'
);
select throws_ok(
  $$insert into public.enrollment_level_history (enrollment_id, modality, level, effective_from)
    values ('00000000-0000-0000-0000-0000000000e1', 'competitive', 2, null)$$,
  '23502', null, 'effective_from is required'
);
select ok(
  exists (
    select 1 from public.audit_log
    where entity = 'enrollment_level_history' and action = 'insert'
      and details -> 'new' ->> 'enrollment_id' = '00000000-0000-0000-0000-0000000000e1'
  ),
  'history writes are audited by the audit trigger'
);

-- ---------------------------------------------------------------------------
-- current_enrollment_level: past entries apply, future entries are scheduled
-- ---------------------------------------------------------------------------

insert into public.enrollment_level_history (enrollment_id, modality, level, effective_from, created_by) values
  ('00000000-0000-0000-0000-0000000000e1', 'competitive', 4,
   (now() at time zone 'America/Bogota')::date - 600, '00000000-0000-0000-0000-00000000000a');
select is(
  (public.current_enrollment_level('00000000-0000-0000-0000-0000000000e1')).level, 3::smallint,
  'an entry backdated before the latest one does not replace it'
);

insert into public.enrollment_level_history (enrollment_id, modality, level, effective_from, created_by) values
  ('00000000-0000-0000-0000-0000000000e1', 'competitive', 4,
   (now() at time zone 'America/Bogota')::date - 1, '00000000-0000-0000-0000-00000000000a');
select is(
  (public.current_enrollment_level('00000000-0000-0000-0000-0000000000e1')).level, 4::smallint,
  'a past (backdated) entry becomes the current level'
);
select is(
  (select level from public.enrollments where id = '00000000-0000-0000-0000-0000000000e1'), 4::smallint,
  'the enrollment follows the current level'
);

insert into public.enrollment_level_history (enrollment_id, modality, level, effective_from, created_by) values
  ('00000000-0000-0000-0000-0000000000e1', 'competitive', 5,
   (now() at time zone 'America/Bogota')::date + 30, '00000000-0000-0000-0000-00000000000a');
select is(
  (public.current_enrollment_level('00000000-0000-0000-0000-0000000000e1')).level, 4::smallint,
  'a future entry is scheduled: the current level stays'
);
select is(
  (select level from public.enrollments where id = '00000000-0000-0000-0000-0000000000e1'), 4::smallint,
  'the enrollment keeps the current level while the change is scheduled'
);

insert into public.enrollment_level_history (enrollment_id, modality, level, effective_from) values
  ('00000000-0000-0000-0000-0000000000e1', 'competitive', 2, (now() at time zone 'America/Bogota')::date);
select is(
  (public.current_enrollment_level('00000000-0000-0000-0000-0000000000e1')).level, 2::smallint,
  'an entry effective today is current'
);

delete from public.enrollment_level_history
where enrollment_id = '00000000-0000-0000-0000-0000000000e1' and level = 2;
select is(
  (select level from public.enrollments where id = '00000000-0000-0000-0000-0000000000e1'), 4::smallint,
  'removing an entry restores the enrollment to the current level'
);

select throws_ok(
  $$insert into public.enrollment_level_history (enrollment_id, modality, level, effective_from)
    values ('00000000-0000-0000-0000-0000000000e1', 'recreational', null, current_date - 1)$$,
  '23505', null, 'a modality the athlete already holds in the discipline is rejected'
);
select is(
  (select count(*)::int from public.enrollment_level_history where enrollment_id = '00000000-0000-0000-0000-0000000000e1'),
  4, 'the rejected entry was not stored'
);

-- ---------------------------------------------------------------------------
-- anon: nothing
-- ---------------------------------------------------------------------------

set local role anon;
select throws_ok('select * from public.enrollment_level_history', '42501', null, 'anon: history denied');
reset role;

-- ---------------------------------------------------------------------------
-- athlete U1: reads her own history only; never writes
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';

select results_eq(
  'select distinct enrollment_id from public.enrollment_level_history order by 1',
  $$values ('00000000-0000-0000-0000-0000000000e1'::uuid), ('00000000-0000-0000-0000-0000000000e3'::uuid)$$,
  'U1: reads only the history of her enrollments'
);
select is(
  (public.current_enrollment_level('00000000-0000-0000-0000-0000000000e1')).level, 4::smallint,
  'U1: reads her current level'
);
select is(
  (public.current_enrollment_level('00000000-0000-0000-0000-0000000000e2')).level, null::smallint,
  'U1: gets nothing for another athlete''s enrollment'
);
select throws_ok(
  $$insert into public.enrollment_level_history (enrollment_id, modality, level, effective_from)
    values ('00000000-0000-0000-0000-0000000000e1', 'competitive', 5, current_date)$$,
  '42501', null, 'U1: cannot add history'
);
update public.enrollment_level_history set level = 1;
delete from public.enrollment_level_history;
reset role;

select is(
  (select count(*)::int from public.enrollment_level_history where enrollment_id = '00000000-0000-0000-0000-0000000000e1'),
  4, 'U1: delete had no effect'
);
select is_empty(
  $$select id from public.enrollment_level_history where level = 1$$,
  'U1: update had no effect'
);

-- An athlete cannot change her own reason kind.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok(
  $$update public.profiles set status_reason_kind = 'injury' where id = '00000000-0000-0000-0000-0000000000b1'$$,
  '42501', null, 'U1: cannot change her own status reason kind'
);
reset role;

-- ---------------------------------------------------------------------------
-- coach C1: reads the history of the athletes she teaches (every enrollment)
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';

select results_eq(
  'select distinct enrollment_id from public.enrollment_level_history order by 1',
  $$values ('00000000-0000-0000-0000-0000000000e1'::uuid), ('00000000-0000-0000-0000-0000000000e3'::uuid)$$,
  'C1: reads the history of U1 (both enrollments), not of U2'
);
select throws_ok(
  $$insert into public.enrollment_level_history (enrollment_id, modality, level, effective_from)
    values ('00000000-0000-0000-0000-0000000000e1', 'competitive', 5, current_date)$$,
  '42501', null, 'C1: cannot add history'
);
delete from public.enrollment_level_history;
reset role;

select is(
  (select count(*)::int from public.enrollment_level_history where enrollment_id = '00000000-0000-0000-0000-0000000000e1'),
  4, 'C1: delete had no effect'
);

-- ---------------------------------------------------------------------------
-- admin A: full access, audited with the actor
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';

select is(
  (select count(distinct enrollment_id)::int from public.enrollment_level_history
   where enrollment_id in ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000e3')),
  3, 'A: reads every history'
);
select lives_ok(
  $$insert into public.enrollment_level_history (enrollment_id, modality, level, effective_from)
    values ('00000000-0000-0000-0000-0000000000e2', 'competitive', 5, current_date - 10)$$,
  'A: adds a backdated entry'
);
select is(
  (select created_by from public.enrollment_level_history
   where enrollment_id = '00000000-0000-0000-0000-0000000000e2' and level = 5),
  '00000000-0000-0000-0000-00000000000a'::uuid,
  'A: created_by defaults to the admin'
);
select is(
  (select level from public.enrollments where id = '00000000-0000-0000-0000-0000000000e2'), 5::smallint,
  'A: the enrollment follows the backdated entry'
);
select ok(
  exists (
    select 1 from public.audit_log
    where entity = 'enrollment_level_history' and action = 'insert'
      and actor_id = '00000000-0000-0000-0000-00000000000a'
  ),
  'A: the history insert is audited with the admin as actor'
);
select lives_ok(
  $$update public.profiles set status = 'inactive', status_reason_kind = 'academy_change', status_reason = null
    where id = '00000000-0000-0000-0000-0000000000b2'$$,
  'A: sets a listed reason on another athlete'
);
select lives_ok(
  $$delete from public.enrollment_level_history
    where enrollment_id = '00000000-0000-0000-0000-0000000000e2' and level = 5$$,
  'A: removes an entry'
);
reset role;

select is(
  (select status_reason_kind::text from public.profiles where id = '00000000-0000-0000-0000-0000000000b2'),
  'academy_change', 'A: the reason kind was stored'
);

-- Deleting the enrollment removes its history (on delete cascade).
delete from public.enrollments where id = '00000000-0000-0000-0000-0000000000e2';
select is_empty(
  $$select id from public.enrollment_level_history where enrollment_id = '00000000-0000-0000-0000-0000000000e2'$$,
  'deleting an enrollment removes its history'
);

select * from finish();
rollback;
