-- S6 RLS: what each role reads and writes in the catalog, settings, Bre-B keys
-- and audit log; admin writes are audited with actor = auth.uid().
begin;
create extension if not exists pgtap with schema extensions;

select plan(57);

-- ---------------------------------------------------------------------------
-- Fixtures (as the database owner)
--   A  = active admin            ...0a
--   C1 = coach of G1 (competitive level 3)   ...c1
--   C2 = coach of G2 (recreational)          ...c2
--   U1 = athlete, competitive level 3        ...b1
--   U2 = athlete, recreational               ...b2
-- ---------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@test.local'),
  ('00000000-0000-0000-0000-0000000000c1', 'coach1@test.local'),
  ('00000000-0000-0000-0000-0000000000c2', 'coach2@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'athlete1@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'athlete2@test.local');

insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number) values
  ('00000000-0000-0000-0000-00000000000a', 'admin', 'adminone', 'Ada', 'Admin', 'CC', '7001'),
  ('00000000-0000-0000-0000-0000000000c1', 'coach', 'coachone', 'Carla', 'Uno', 'CC', '8001'),
  ('00000000-0000-0000-0000-0000000000c2', 'coach', 'coachtwo', 'Clara', 'Dos', 'CC', '8002'),
  ('00000000-0000-0000-0000-0000000000b1', 'athlete', 'athleteone', 'Ana', 'Uno', 'TI', '9001'),
  ('00000000-0000-0000-0000-0000000000b2', 'athlete', 'athletetwo', 'Bea', 'Dos', 'TI', '9002');

insert into public.enrollments (athlete_id, discipline_id, modality, level)
select '00000000-0000-0000-0000-0000000000b1'::uuid, d.id, 'competitive'::public.modality, 3::smallint
from public.disciplines d where d.name = 'Gimnasia artística'
union all
select '00000000-0000-0000-0000-0000000000b2'::uuid, d.id, 'recreational', null
from public.disciplines d where d.name = 'Gimnasia artística';

insert into public.packages (id, discipline_id, modality, level, name, classes_per_month, price_cop, active)
select v.id::uuid, d.id, v.modality::public.modality, v.level, v.name, 8, 150000, v.active
from public.disciplines d
cross join (values
  ('00000000-0000-0000-0000-0000000000e3', 'competitive', 3, 'Nivel 3', true),
  ('00000000-0000-0000-0000-0000000000e4', 'competitive', 3, 'Nivel 3 antiguo', false),
  ('00000000-0000-0000-0000-0000000000e5', 'competitive', 4, 'Nivel 4', true),
  ('00000000-0000-0000-0000-0000000000e6', 'recreational', null, 'Recreativo', true)
) as v (id, modality, level, name, active)
where d.name = 'Gimnasia artística';

insert into public.groups (name, id, discipline_id, levels, recreational, coach_id)
select 'Grupo', v.id::uuid, d.id, v.levels::smallint[], v.recreational, v.coach_id::uuid
from public.disciplines d
cross join (values
  ('00000000-0000-0000-0000-0000000000f1', '{3}'::smallint[], false, '00000000-0000-0000-0000-0000000000c1'),
  ('00000000-0000-0000-0000-0000000000f2', '{}'::smallint[], true, '00000000-0000-0000-0000-0000000000c2')
) as v (id, levels, recreational, coach_id)
where d.name = 'Gimnasia artística';
insert into public.athlete_group_memberships (athlete_id, group_id, from_date) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000f1', '2026-01-01'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000f2', '2026-01-01');

insert into public.schedules (group_id, weekday, starts_at, ends_at) values
  ('00000000-0000-0000-0000-0000000000f1', 1, '16:00', '18:00'),
  ('00000000-0000-0000-0000-0000000000f1', 3, '16:00', '18:00'),
  ('00000000-0000-0000-0000-0000000000f2', 2, '17:00', '18:00');

insert into public.personalized_tiers (quantity, price_cop, active) values
  (2, 85000, true), (4, 160000, true), (8, 300000, false);

insert into public.breb_keys (key, label, active) values ('@old', 'Antigua', false);

-- ---------------------------------------------------------------------------
-- anon: nothing
-- ---------------------------------------------------------------------------

set local role anon;
select throws_ok('select * from public.disciplines', '42501', null, 'anon: disciplines denied');
select throws_ok('select * from public.enrollments', '42501', null, 'anon: enrollments denied');
select throws_ok('select * from public.packages', '42501', null, 'anon: packages denied');
select throws_ok('select * from public.personalized_tiers', '42501', null, 'anon: tiers denied');
select throws_ok('select * from public.groups', '42501', null, 'anon: groups denied');
select throws_ok('select * from public.schedules', '42501', null, 'anon: schedules denied');
select throws_ok('select * from public.settings', '42501', null, 'anon: settings denied');
select throws_ok('select * from public.breb_keys', '42501', null, 'anon: breb_keys denied');
select throws_ok('select * from public.audit_log', '42501', null, 'anon: audit_log denied');
reset role;

-- ---------------------------------------------------------------------------
-- athlete U1
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';

select is(public.current_app_role(), 'athlete'::public.app_role, 'U1: current_app_role() = athlete');
select is((select count(*)::int from public.disciplines), 2, 'U1: reads disciplines');
select is((select count(*)::int from public.personalized_tiers), 2, 'U1: reads only active personalized tiers');
select results_eq(
  'select athlete_id from public.enrollments',
  $$values ('00000000-0000-0000-0000-0000000000b1'::uuid)$$,
  'U1: reads only her own enrollments'
);
select results_eq(
  'select id from public.packages',
  $$values ('00000000-0000-0000-0000-0000000000e3'::uuid)$$,
  'U1: reads only active packages matching her enrollments'
);
select is_empty(
  $$select key from public.settings where key like 'lockout_%'$$,
  'U1: lockout settings are not readable'
);
select is(
  (select count(*)::int from public.settings), 13,
  'U1: reads the non-secret settings'
);
select results_eq(
  'select key from public.breb_keys',
  $$values ('@3232940600'::text)$$,
  'U1: reads only active Bre-B keys'
);
select results_eq(
  'select id from public.groups',
  $$values ('00000000-0000-0000-0000-0000000000f1'::uuid)$$,
  'U1: reads only the groups matching her enrollments'
);
select results_eq(
  'select weekday from public.schedules order by weekday',
  $$values (1::smallint), (3::smallint)$$,
  'U1: reads only the schedules of her groups'
);
select is_empty('select * from public.audit_log', 'U1: reads no audit log');
select throws_ok(
  $$insert into public.packages (discipline_id, modality, level, name, classes_per_month, price_cop)
    select discipline_id, modality, level, 'Hack', 99, 1 from public.enrollments$$,
  '42501', null, 'U1: cannot insert packages'
);
select throws_ok(
  $$insert into public.enrollments (athlete_id, discipline_id, modality, level)
    select athlete_id, discipline_id, 'recreational', null from public.enrollments$$,
  '42501', null, 'U1: cannot enroll herself'
);
update public.settings set value = '1' where key = 'personalized_unit_price_cop';
update public.enrollments set level = 5;
delete from public.breb_keys;
delete from public.disciplines;
reset role;

select is(
  (select value from public.settings where key = 'personalized_unit_price_cop'), '45000'::jsonb,
  'U1: settings update had no effect'
);
select is(
  (select level from public.enrollments where athlete_id = '00000000-0000-0000-0000-0000000000b1'), 3::smallint,
  'U1: enrollment update had no effect'
);
select is((select count(*)::int from public.breb_keys), 2, 'U1: Bre-B delete had no effect');
select is((select count(*)::int from public.disciplines), 2, 'U1: discipline delete had no effect');

-- ---------------------------------------------------------------------------
-- coach C1
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';

select results_eq(
  'select id from public.groups',
  $$values ('00000000-0000-0000-0000-0000000000f1'::uuid)$$,
  'C1: reads only her own groups'
);
select results_eq(
  'select weekday from public.schedules order by weekday',
  $$values (1::smallint), (3::smallint)$$,
  'C1: reads only the schedules of her groups'
);
select results_eq(
  'select athlete_id from public.enrollments',
  $$values ('00000000-0000-0000-0000-0000000000b1'::uuid)$$,
  'C1: reads the enrollments of the athletes of her groups'
);
select is_empty('select * from public.packages', 'C1: reads no packages');
select is((select count(*)::int from public.disciplines), 2, 'C1: reads disciplines');
select is((select count(*)::int from public.personalized_tiers), 2, 'C1: reads only active personalized tiers');
select throws_ok(
  $$insert into public.groups (name, discipline_id, levels, recreational, coach_id)
    select name, discipline_id, levels, recreational, coach_id from public.groups$$,
  '42501', null, 'C1: cannot insert groups'
);
update public.schedules set ends_at = '20:00';
reset role;

select is(
  (select count(*)::int from public.schedules where ends_at = '20:00'), 0,
  'C1: schedule update had no effect'
);

-- coach C2 sees the recreational group and athlete
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}';
select results_eq(
  'select athlete_id from public.enrollments',
  $$values ('00000000-0000-0000-0000-0000000000b2'::uuid)$$,
  'C2: reads the recreational enrollment only'
);
reset role;

-- ---------------------------------------------------------------------------
-- admin A: full access, every write audited
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';

select is((select count(*)::int from public.enrollments), 2, 'A: reads all enrollments');
select is((select count(*)::int from public.packages), 4, 'A: reads all packages');
select is((select count(*)::int from public.groups), 2, 'A: reads all groups');
select is((select count(*)::int from public.schedules), 3, 'A: reads all schedules');
select is((select count(*)::int from public.settings), 16, 'A: reads all settings');
select is((select count(*)::int from public.breb_keys), 2, 'A: reads all Bre-B keys');
select is((select count(*)::int from public.personalized_tiers), 3, 'A: reads all personalized tiers');

select lives_ok(
  $$insert into public.packages (id, discipline_id, modality, level, name, classes_per_month, price_cop)
    select '00000000-0000-0000-0000-0000000000e7', id, 'competitive', 5, 'Nivel 5', 12, 200000
    from public.disciplines where name = 'Gimnasia artística'$$,
  'A: inserts a package'
);
select results_eq(
  $$select actor_id, action, entity, entity_id, details->'new'->>'name'
    from public.audit_log
    where entity = 'packages' and actor_id is not null$$,
  $$values ('00000000-0000-0000-0000-00000000000a'::uuid, 'insert'::text, 'packages'::text,
            '00000000-0000-0000-0000-0000000000e7'::text, 'Nivel 5'::text)$$,
  'A: package insert audited with actor = auth.uid()'
);

select lives_ok(
  $$update public.settings set value = '50000' where key = 'personalized_unit_price_cop'$$,
  'A: updates a setting'
);
select is(
  (select updated_by from public.settings where key = 'personalized_unit_price_cop'),
  '00000000-0000-0000-0000-00000000000a'::uuid,
  'A: settings.updated_by = auth.uid()'
);
select results_eq(
  $$select action, entity_id, details->'old'->'value', details->'new'->'value'
    from public.audit_log where entity = 'settings'$$,
  $$values ('update'::text, 'personalized_unit_price_cop'::text, '45000'::jsonb, '50000'::jsonb)$$,
  'A: setting update audited with old and new values'
);

select lives_ok(
  'delete from public.personalized_tiers where quantity = 4',
  'A: deletes a personalized tier'
);
select results_eq(
  $$select action, details->'old'->>'quantity' from public.audit_log
    where entity = 'personalized_tiers' and actor_id = '00000000-0000-0000-0000-00000000000a'$$,
  $$values ('delete'::text, '4'::text)$$,
  'A: tier delete audited'
);

select lives_ok(
  $$update public.enrollments set level = 4 where athlete_id = '00000000-0000-0000-0000-0000000000b1'$$,
  'A: changes an athlete level'
);
select is(
  (select count(*)::int from public.audit_log
    where entity = 'enrollments' and action = 'update'
      and actor_id = '00000000-0000-0000-0000-00000000000a'), 1,
  'A: enrollment update audited'
);

-- audit_log is append-only, even for admins
select throws_ok('update public.audit_log set action = $$x$$', '42501', null, 'A: cannot update audit_log');
select throws_ok('delete from public.audit_log', '42501', null, 'A: cannot delete audit_log');
select throws_ok(
  $$insert into public.audit_log (action, entity) values ('insert', 'fake')$$,
  '42501', null, 'A: cannot forge audit_log rows'
);
reset role;

select is(
  (select count(*)::int from public.audit_log where actor_id is null and entity = 'packages'), 4,
  'owner (fixture) writes are audited too, with a null actor'
);

-- even the table owner cannot rewrite history
select throws_ok('update public.audit_log set action = $$x$$', '42501', null, 'owner: audit_log update rejected');
select throws_ok('delete from public.audit_log', '42501', null, 'owner: audit_log delete rejected');

select * from finish();
rollback;
