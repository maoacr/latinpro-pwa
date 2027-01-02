-- S6 catalog and settings schema: tables, seeds and constraints (run as the
-- database owner, so RLS does not apply here; see 02_catalog_rls.sql).
begin;
create extension if not exists pgtap with schema extensions;

select plan(48);

-- ---------------------------------------------------------------------------
-- Tables and enum
-- ---------------------------------------------------------------------------

select has_table('public', 'disciplines', 'disciplines exists');
select has_table('public', 'enrollments', 'enrollments exists');
select has_table('public', 'packages', 'packages exists');
select has_table('public', 'personalized_tiers', 'personalized_tiers exists');
select has_table('public', 'groups', 'groups exists');
select has_table('public', 'schedules', 'schedules exists');
select has_table('public', 'settings', 'settings exists');
select has_table('public', 'breb_keys', 'breb_keys exists');
select has_table('public', 'audit_log', 'audit_log exists');
select enum_has_labels('public', 'modality', array['competitive', 'recreational'], 'modality enum');

-- ---------------------------------------------------------------------------
-- Seeds
-- ---------------------------------------------------------------------------

select results_eq(
  'select name, active from public.disciplines order by name',
  $$values ('Gimnasia artística'::text, true), ('Porras'::text, true)$$,
  'disciplines seeded: Gimnasia artística and Porras (L65), both active'
);

select results_eq(
  'select key, value from public.settings order by key',
  $$values
    ('attendance_coach_days'::text, '7'::jsonb),
    ('class_reminder_lead_minutes', '60'),
    ('document_max_bytes', '10485760'),
    ('lockout_ip_max', '30'),
    ('lockout_user_max', '5'),
    ('lockout_window_minutes', '15'),
    ('payment_due_end_day', '5'),
    ('payment_due_start_day', '1'),
    ('payment_reminder_every_days', '2'),
    ('payment_reminder_hour', '9'),
    ('personalized_class_minutes', '60'),
    ('personalized_max_per_hour', '3'),
    ('personalized_notice_hours', '24'),
    ('personalized_unit_price_cop', '45000'),
    ('receipt_max_bytes', '5242880'),
    ('receipt_retention_months', '12')$$,
  'settings seeded with the S6 defaults'
);

select results_eq(
  'select key, label, active from public.breb_keys',
  $$values ('@3232940600'::text, 'Principal'::text, true)$$,
  'Bre-B key @3232940600 seeded as Principal and active'
);

select is((select count(*)::int from public.audit_log where entity in ('settings', 'breb_keys')), 0, 'seeds are not audited');

-- ---------------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000b1', 'athlete1@test.local'),
  ('00000000-0000-0000-0000-0000000000c1', 'coach1@test.local'),
  ('00000000-0000-0000-0000-0000000000c3', 'coach3@test.local');

insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number, status, status_reason) values
  ('00000000-0000-0000-0000-0000000000b1', 'athlete', 'athleteone', 'Ana', 'Uno', 'TI', '9001', 'active', null),
  ('00000000-0000-0000-0000-0000000000c1', 'coach', 'coachone', 'Carla', 'Uno', 'CC', '8001', 'active', null),
  ('00000000-0000-0000-0000-0000000000c3', 'coach', 'coachthree', 'Celia', 'Tres', 'CC', '8003', 'inactive', 'Prueba');

create temp table fx as
select id as gym from public.disciplines where name = 'Gimnasia artística';
grant select on fx to public;

-- ---------------------------------------------------------------------------
-- enrollments
-- ---------------------------------------------------------------------------

select throws_ok(
  $$insert into public.enrollments (athlete_id, discipline_id, modality, level)
    select '00000000-0000-0000-0000-0000000000b1', gym, 'competitive', null from fx$$,
  '23514', null, 'enrollment: competitive requires a level'
);
select throws_ok(
  $$insert into public.enrollments (athlete_id, discipline_id, modality, level)
    select '00000000-0000-0000-0000-0000000000b1', gym, 'competitive', 6 from fx$$,
  '23514', null, 'enrollment: level above 5 rejected'
);
select throws_ok(
  $$insert into public.enrollments (athlete_id, discipline_id, modality, level)
    select '00000000-0000-0000-0000-0000000000b1', gym, 'competitive', -1 from fx$$,
  '23514', null, 'enrollment: level below Prenivel (0) rejected'
);
select throws_ok(
  $$insert into public.enrollments (athlete_id, discipline_id, modality, level)
    select '00000000-0000-0000-0000-0000000000b1', gym, 'recreational', 1 from fx$$,
  '23514', null, 'enrollment: recreational must not have a level'
);
select lives_ok(
  $$insert into public.enrollments (athlete_id, discipline_id, modality, level)
    select '00000000-0000-0000-0000-0000000000b1', gym, 'competitive', 1 from fx$$,
  'enrollment: competitive level 1 accepted'
);
select lives_ok(
  $$insert into public.enrollments (athlete_id, discipline_id, modality, level)
    select '00000000-0000-0000-0000-0000000000b1', gym, 'recreational', null from fx$$,
  'enrollment: the same athlete may also hold the recreational modality'
);
select throws_ok(
  $$insert into public.enrollments (athlete_id, discipline_id, modality, level)
    select '00000000-0000-0000-0000-0000000000b1', gym, 'competitive', 5 from fx$$,
  '23505', null, 'enrollment: unique athlete + discipline + modality'
);
select throws_ok(
  $$insert into public.enrollments (athlete_id, discipline_id, modality, level)
    select '00000000-0000-0000-0000-0000000000c1', gym, 'recreational', null from fx$$,
  '23514', null, 'enrollment: the profile must have role athlete'
);
select lives_ok(
  $$update public.enrollments set level = 5
    where athlete_id = '00000000-0000-0000-0000-0000000000b1' and modality = 'competitive'$$,
  'enrollment: the level can change at any time'
);

-- ---------------------------------------------------------------------------
-- packages
-- ---------------------------------------------------------------------------

select throws_ok(
  $$insert into public.packages (discipline_id, modality, level, name, classes_per_month, price_cop)
    select gym, 'competitive', 1, 'Nivel 1', 0, 100000 from fx$$,
  '23514', null, 'package: classes_per_month must be > 0'
);
select throws_ok(
  $$insert into public.packages (discipline_id, modality, level, name, classes_per_month, price_cop)
    select gym, 'competitive', 1, 'Nivel 1', 8, 0 from fx$$,
  '23514', null, 'package: price_cop must be > 0'
);
select throws_ok(
  $$insert into public.packages (discipline_id, modality, level, name, classes_per_month, price_cop)
    select gym, 'competitive', null, 'Sin nivel', 8, 100000 from fx$$,
  '23514', null, 'package: competitive requires a level'
);
select throws_ok(
  $$insert into public.packages (discipline_id, modality, level, name, classes_per_month, price_cop)
    select gym, 'recreational', 2, 'Recreativo', 8, 100000 from fx$$,
  '23514', null, 'package: recreational must not have a level'
);
select lives_ok(
  $$insert into public.packages (discipline_id, modality, level, name, classes_per_month, price_cop)
    select gym, 'competitive', 1, 'Nivel 1', 8, 100000 from fx$$,
  'package: valid competitive package accepted'
);
select is(
  (select active from public.packages where name = 'Nivel 1'), true,
  'package: active by default'
);

-- ---------------------------------------------------------------------------
-- personalized_tiers
-- ---------------------------------------------------------------------------

select throws_ok(
  'insert into public.personalized_tiers (quantity, price_cop) values (0, 45000)',
  '23514', null, 'tier: quantity must be > 0'
);
select throws_ok(
  'insert into public.personalized_tiers (quantity, price_cop) values (2, 0)',
  '23514', null, 'tier: price_cop must be > 0'
);
select lives_ok(
  'insert into public.personalized_tiers (quantity, price_cop) values (4, 160000)',
  'tier: valid tier accepted'
);
select throws_ok(
  'insert into public.personalized_tiers (quantity, price_cop) values (4, 150000)',
  '23505', null, 'tier: quantity is unique'
);

-- ---------------------------------------------------------------------------
-- groups
-- ---------------------------------------------------------------------------

select throws_ok(
  $$insert into public.groups (name, discipline_id, levels, recreational, coach_id)
    select 'Grupo', gym, '{1}'::smallint[], false, '00000000-0000-0000-0000-0000000000b1' from fx$$,
  '23514', null, 'group: coach must have role coach'
);
select throws_ok(
  $$insert into public.groups (name, discipline_id, levels, recreational, coach_id)
    select 'Grupo', gym, '{1}'::smallint[], false, '00000000-0000-0000-0000-0000000000c3' from fx$$,
  '23514', null, 'group: coach must be active'
);
select throws_ok(
  $$insert into public.groups (name, discipline_id, levels, recreational, coach_id)
    select 'Grupo', gym, '{}'::smallint[], false, '00000000-0000-0000-0000-0000000000c1' from fx$$,
  '23514', null, 'group: a level or Recreativo is required'
);
select throws_ok(
  $$insert into public.groups (name, discipline_id, levels, recreational, coach_id)
    select 'Grupo', gym, '{3,6}'::smallint[], false, '00000000-0000-0000-0000-0000000000c1' from fx$$,
  '23514', null, 'group: only the levels that exist'
);
select lives_ok(
  $$insert into public.groups (name, id, discipline_id, levels, recreational, coach_id)
    select 'Grupo', '00000000-0000-0000-0000-0000000000f1', gym, '{1}'::smallint[], false,
           '00000000-0000-0000-0000-0000000000c1' from fx$$,
  'group: valid group accepted'
);
select throws_ok(
  $$update public.groups set coach_id = '00000000-0000-0000-0000-0000000000c3'
    where id = '00000000-0000-0000-0000-0000000000f1'$$,
  '23514', null, 'group: cannot be reassigned to an inactive coach'
);

-- ---------------------------------------------------------------------------
-- schedules (weekday ISO 8601: 1 = Monday ... 7 = Sunday)
-- ---------------------------------------------------------------------------

select throws_ok(
  $$insert into public.schedules (group_id, weekday, starts_at, ends_at)
    values ('00000000-0000-0000-0000-0000000000f1', 0, '16:00', '18:00')$$,
  '23514', null, 'schedule: weekday 0 rejected'
);
select throws_ok(
  $$insert into public.schedules (group_id, weekday, starts_at, ends_at)
    values ('00000000-0000-0000-0000-0000000000f1', 8, '16:00', '18:00')$$,
  '23514', null, 'schedule: weekday 8 rejected'
);
select throws_ok(
  $$insert into public.schedules (group_id, weekday, starts_at, ends_at)
    values ('00000000-0000-0000-0000-0000000000f1', 1, '18:00', '18:00')$$,
  '23514', null, 'schedule: end equal to start rejected'
);
select throws_ok(
  $$insert into public.schedules (group_id, weekday, starts_at, ends_at)
    values ('00000000-0000-0000-0000-0000000000f1', 1, '18:00', '16:00')$$,
  '23514', null, 'schedule: end before start rejected'
);
select lives_ok(
  $$insert into public.schedules (group_id, weekday, starts_at, ends_at)
    values ('00000000-0000-0000-0000-0000000000f1', 7, '16:00', '18:00')$$,
  'schedule: Sunday 16:00-18:00 accepted'
);

-- ---------------------------------------------------------------------------
-- settings values
-- ---------------------------------------------------------------------------

select throws_ok(
  $$update public.settings set value = '"5"' where key = 'payment_due_end_day'$$,
  '23514', null, 'settings: known numeric keys must hold an integer'
);
select throws_ok(
  $$update public.settings set value = '0' where key = 'personalized_unit_price_cop'$$,
  '23514', null, 'settings: price must be > 0'
);
select throws_ok(
  $$update public.settings set value = '24' where key = 'payment_reminder_hour'$$,
  '23514', null, 'settings: hour must be 0-23'
);
select throws_ok(
  $$update public.settings set value = '32' where key = 'payment_due_start_day'$$,
  '23514', null, 'settings: due day must be 1-31'
);

select * from finish();
rollback;
