-- "Auditoría" (ADR-0036, L99): who reads the log, how its rows become steps, and the filters.
begin;
create extension if not exists pgtap with schema extensions;

select plan(40);

insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000042' || k)::uuid, 'audit-' || k || '@test.local'
from unnest(array['aa', 'ab', 'c1', 'c2', 'b1', 'b2']) k;

insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number, is_minor) values
  ('00000000-0000-0000-0000-0000000042aa', 'admin', 'auditadmin', 'Ada', 'Admin', 'CC', '420001', false),
  ('00000000-0000-0000-0000-0000000042ab', 'admin', 'auditout', 'Olga', 'Fuera', 'CC', '420002', false),
  ('00000000-0000-0000-0000-0000000042c1', 'coach', 'auditcoach', 'Carla', 'Coach', 'CC', '420003', false),
  ('00000000-0000-0000-0000-0000000042c2', 'coach', 'auditnew', 'Nora', 'Nueva', 'CC', '420004', false),
  ('00000000-0000-0000-0000-0000000042b1', 'athlete', 'auditone', 'Bea', 'Atleta', 'TI', '420005', true),
  ('00000000-0000-0000-0000-0000000042b2', 'athlete', 'audittwo', 'Berta', 'Otra', 'TI', '420006', true);
update public.profiles set status = 'inactive', status_reason_kind = 'other', status_reason = 'x'
where id = '00000000-0000-0000-0000-0000000042ab';

create function pg_temp.id(k text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000042' || k)::uuid;
$$;
create function pg_temp.act_as(k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(k), 'role', 'authenticated')::text, true);
$$;
-- The log only grows, so these rows live in 2031, where nothing else is. `k` is the hour of the
-- day in Bogotá, and its rows are one transaction.
create function pg_temp.log(d date, k integer, actor text, action text, entity text, entity_id text, details jsonb)
returns void language sql as $$
  insert into public.audit_log (actor_id, action, entity, entity_id, details, at)
  values (pg_temp.id(actor), action, entity, entity_id, details, (d + make_interval(hours => k)) at time zone 'America/Bogota');
$$;
create function pg_temp.steps(
  d date, p_area text default null, p_people uuid[] default null, p_to date default null, p_limit integer default 50, p_offset integer default 0
) returns jsonb language sql as $$
  select public.audit_entries(p_area, p_people, d, coalesce(p_to, d), p_limit, p_offset) -> 'entries';
$$;
create function pg_temp.themes(steps jsonb) returns text language sql immutable as $$
  select string_agg(s ->> 'theme', ', ' order by n) from jsonb_array_elements(steps) with ordinality as x (s, n);
$$;

-- ---------------------------------------------------------------------------
-- Who
-- ---------------------------------------------------------------------------

set local role anon;
select throws_ok('select public.audit_entries()', '42501', null, 'nobody without a session');
reset role;
set local role authenticated;
select pg_temp.act_as('b1');
select throws_ok('select public.audit_entries()', '42501', null, 'not an athlete');
select pg_temp.act_as('c1');
select throws_ok('select public.audit_entries()', '42501', null, 'not a coach');
select is((select count(*)::integer from public.audit_log), 0, 'who does not read the rows either');
select pg_temp.act_as('ab');
select throws_ok('select public.audit_entries()', '42501', null, 'not an admin who is out');
select pg_temp.act_as('aa');
select lives_ok('select public.audit_entries()', 'an active admin');
select throws_ok('delete from public.audit_log', '42501', null, 'who cannot delete it');
select throws_ok($$update public.audit_log set action = 'x'$$, '42501', null, 'nor change it');
reset role;

-- ---------------------------------------------------------------------------
-- One step for what was done at once
-- ---------------------------------------------------------------------------

select pg_temp.act_as('aa');
select is(pg_temp.steps('2031-01-01'), '[]', 'a day without changes');

select pg_temp.log('2031-01-02', 9, 'aa', 'update', 'groups', pg_temp.id('f1')::text,
  jsonb_build_object('old', jsonb_build_object('name', 'A', 'coach_id', pg_temp.id('c1')), 'new', jsonb_build_object('name', 'B', 'coach_id', pg_temp.id('c1'))));
select pg_temp.log('2031-01-02', 9, 'aa', 'delete', 'schedules', pg_temp.id('e1')::text,
  jsonb_build_object('old', jsonb_build_object('group_id', pg_temp.id('f1'), 'weekday', 1)));
select pg_temp.log('2031-01-02', 9, 'aa', 'insert', 'schedules', pg_temp.id('e2')::text,
  jsonb_build_object('new', jsonb_build_object('group_id', pg_temp.id('f1'), 'weekday', 2)));
select pg_temp.log('2031-01-02', 9, 'aa', 'insert', 'schedules', pg_temp.id('e3')::text,
  jsonb_build_object('new', jsonb_build_object('group_id', pg_temp.id('f2'), 'weekday', 2)));
select is(jsonb_array_length(pg_temp.steps('2031-01-02')), 2, 'a group with its schedule is one step, and another group its own');
select is(
  (select jsonb_array_length(s -> 'changes') from jsonb_array_elements(pg_temp.steps('2031-01-02')) s
   where s -> 'changes' -> 0 ->> 'entity' = 'groups'),
  3, 'with its three rows'
);

select pg_temp.log('2031-01-03', 9, 'aa', 'update', 'settings', 'payment_reminder_hour',
  '{"old": {"key": "payment_reminder_hour", "value": 9, "updated_at": "1"}, "new": {"key": "payment_reminder_hour", "value": 9, "updated_at": "2"}}');
select pg_temp.log('2031-01-03', 9, 'aa', 'update', 'settings', 'payment_reminder_every_days',
  '{"old": {"key": "payment_reminder_every_days", "value": 2, "updated_at": "1"}, "new": {"key": "payment_reminder_every_days", "value": 3, "updated_at": "2"}}');
select pg_temp.log('2031-01-03', 10, 'aa', 'update', 'packages', pg_temp.id('d1')::text,
  '{"old": {"price_cop": 1, "updated_at": "1"}, "new": {"price_cop": 1, "updated_at": "2"}}');
select is(pg_temp.themes(pg_temp.steps('2031-01-03')), 'settings', 'saving again without a change is not a step');
select is(
  (select jsonb_agg(c ->> 'entityId') from jsonb_array_elements(pg_temp.steps('2031-01-03') -> 0 -> 'changes') c),
  '["payment_reminder_every_days"]', 'and of two settings only the one that changed is told'
);

-- The marks of a class arrive one by one.
select pg_temp.log('2031-01-04', h, 'c1', 'insert', 'attendance', gen_random_uuid()::text, jsonb_build_object('new', jsonb_build_object(
  'group_id', pg_temp.id('f1'), 'class_date', '2031-01-04', 'starts_at', '08:00:00', 'athlete_id', pg_temp.id(who), 'status', 'present')))
from (values (9, 'b1'), (10, 'b2')) v (h, who);
select pg_temp.log('2031-01-04', 10, 'c1', 'insert', 'attendance', gen_random_uuid()::text, jsonb_build_object('new', jsonb_build_object(
  'group_id', pg_temp.id('f1'), 'class_date', '2031-01-03', 'starts_at', '08:00:00', 'athlete_id', pg_temp.id('b1'), 'status', 'absent')));
select is(jsonb_array_length(pg_temp.steps('2031-01-04')), 2, 'the marks of a class on a day are one step');
select is(
  (select (max((s ->> 'at')::timestamptz) at time zone 'America/Bogota')::text from jsonb_array_elements(pg_temp.steps('2031-01-04')) s
   where jsonb_array_length(s -> 'changes') = 2),
  '2031-01-04 10:00:00', 'with the hour of the last one'
);

-- ---------------------------------------------------------------------------
-- What repeats another row
-- ---------------------------------------------------------------------------

-- The server writes the level without a session and then says who.
insert into public.audit_log (actor_id, action, entity, entity_id, details, at) values
  (null, 'insert', 'enrollment_level_history', gen_random_uuid()::text,
    jsonb_build_object('new', jsonb_build_object('enrollment_id', pg_temp.id('d2'))), '2031-01-05 09:00:00-05'),
  (null, 'update', 'enrollments', pg_temp.id('d2')::text,
    jsonb_build_object('old', jsonb_build_object('level', 1), 'new', jsonb_build_object('level', 2, 'athlete_id', pg_temp.id('b1'))), '2031-01-05 09:00:00-05'),
  (pg_temp.id('aa'), 'athlete.enrollment_changed', 'profiles', pg_temp.id('b1')::text,
    jsonb_build_object('enrollment_id', pg_temp.id('d2')), '2031-01-05 09:00:01-05'),
  -- This one has nobody behind: it was written in the database.
  (null, 'update', 'enrollments', pg_temp.id('d3')::text,
    jsonb_build_object('old', jsonb_build_object('level', 1), 'new', jsonb_build_object('level', 3, 'athlete_id', pg_temp.id('b2'))), '2031-01-05 09:00:00-05');
select is(pg_temp.themes(pg_temp.steps('2031-01-05')), 'account, level', 'a change of level is told once, with who did it');
select is(pg_temp.steps('2031-01-05') -> 1 -> 'changes' -> 0 ->> 'entityId', pg_temp.id('d3')::text, 'and one that nobody signs is never left out');
select is(pg_temp.steps('2031-01-05') -> 1 -> 'actorId', 'null'::jsonb, 'it has no author');

select pg_temp.log('2031-01-06', 9, 'aa', 'payment.confirmed', 'payments', pg_temp.id('d4')::text,
  jsonb_build_object('athlete_id', pg_temp.id('b1'), 'receipt_path', 'secret/path.webp', 'from', 'to_confirm', 'to', 'confirmed'));
select pg_temp.log('2031-01-06', 9, 'aa', 'insert', 'personalized_credit_entries', gen_random_uuid()::text,
  jsonb_build_object('new', jsonb_build_object('athlete_id', pg_temp.id('b1'), 'quantity', 4)));
select pg_temp.log('2031-01-06', 10, 'aa', 'insert', 'personalized_credit_entries', gen_random_uuid()::text,
  jsonb_build_object('new', jsonb_build_object('athlete_id', pg_temp.id('b1'), 'quantity', 1)));
select is(pg_temp.themes(pg_temp.steps('2031-01-06')), 'personalized_credit_entries, payments', 'the credits of a payment go with it; others do not');
select ok(pg_temp.steps('2031-01-06')::text not like '%secret/path%', 'where a receipt is stored does not leave the database');

-- Deleting a group takes its athletes out.
select pg_temp.log('2031-01-07', 9, 'aa', 'delete', 'groups', pg_temp.id('f3')::text,
  '{"old": {"name": "Grupo borrado"}}');
select pg_temp.log('2031-01-07', 9, 'aa', 'delete', 'athlete_group_memberships', gen_random_uuid()::text,
  jsonb_build_object('old', jsonb_build_object('group_id', pg_temp.id('f3'), 'athlete_id', pg_temp.id(k))))
from unnest(array['b1', 'b2']) k;
select pg_temp.log('2031-01-07', 10, 'aa', 'delete', 'athlete_group_memberships', gen_random_uuid()::text,
  jsonb_build_object('old', jsonb_build_object('group_id', pg_temp.id('f3'), 'athlete_id', pg_temp.id('b1'))));
select is(pg_temp.themes(pg_temp.steps('2031-01-07')), 'athlete_group_memberships, group', 'and that is one step');

-- Deleting a coach takes her hours away.
select pg_temp.log('2031-01-08', 9, 'aa', 'coach.deleted', 'profiles', pg_temp.id('cd')::text,
  '{"username": "elena.gone", "first_name": "Elena", "first_surname": "Gone"}');
select pg_temp.log('2031-01-08', 9, 'aa', 'delete', 'weekly_hours', gen_random_uuid()::text,
  jsonb_build_object('old', jsonb_build_object('coach_id', pg_temp.id('cd'), 'weekday', 1)));
select is(pg_temp.themes(pg_temp.steps('2031-01-08')), 'account', 'nor are her hours another step');

-- ---------------------------------------------------------------------------
-- Names
-- ---------------------------------------------------------------------------

create function pg_temp.name_on(d date, k text) returns text language sql as $$
  select public.audit_entries(p_from => d, p_to => d) -> 'names' ->> pg_temp.id(k)::text;
$$;
select is(pg_temp.name_on('2031-01-06', 'b1'), 'Bea Atleta', 'the athlete of a payment');
select is(pg_temp.name_on('2031-01-06', 'aa'), 'Ada Admin', 'who did it');
select is(pg_temp.name_on('2031-01-07', 'f3'), 'Grupo borrado', 'a group that does not exist keeps its name');
select is(pg_temp.name_on('2031-01-08', 'cd'), 'Elena Gone', 'and so does a deleted coach');
select ok(
  public.audit_entries() -> 'withoutLevels' ? (select id::text from public.disciplines where name = 'Porras'),
  'it says that Porras has no levels'
);

-- ---------------------------------------------------------------------------
-- Filters
-- ---------------------------------------------------------------------------

select pg_temp.log('2031-02-01', 1, 'aa', a, e, i, d) from (values
  ('payment.confirmed', 'payments', gen_random_uuid()::text, jsonb_build_object('athlete_id', pg_temp.id('b1'))),
  ('athlete.updated', 'profiles', pg_temp.id('b1')::text, '{}'::jsonb),
  ('profile.photo_set', 'profiles', pg_temp.id('b2')::text, '{}'),
  ('profile.photo_set', 'profiles', pg_temp.id('c1')::text, '{}'),
  ('profile.names_updated', 'profiles', pg_temp.id('aa')::text, '{}'),
  ('coach.deleted', 'profiles', pg_temp.id('cd')::text, '{}'),
  ('insert', 'attendance', gen_random_uuid()::text, jsonb_build_object('new', jsonb_build_object('athlete_id', pg_temp.id('b2')))),
  ('insert', 'weekly_hours', gen_random_uuid()::text, '{"new": {"coach_id": null, "weekday": 1}}'),
  ('insert', 'weekly_hours', gen_random_uuid()::text, jsonb_build_object('new', jsonb_build_object('coach_id', pg_temp.id('c1'), 'weekday', 1))),
  ('insert', 'personalized_classes', gen_random_uuid()::text, jsonb_build_object('new', jsonb_build_object('athlete_id', pg_temp.id('b1'), 'coach_id', pg_temp.id('c1')))),
  ('update', 'settings', 'personalized_unit_price_cop', '{"old": {"value": 1}, "new": {"value": 2}}'),
  ('update', 'settings', 'payment_reminder_hour', '{"old": {"value": 1}, "new": {"value": 2}}'),
  ('insert', 'breb_keys', gen_random_uuid()::text, '{"new": {"key": "@a"}}'),
  ('document.uploaded', 'documents', pg_temp.id('b1')::text, '{"name": "EPS"}'),
  ('something.new', 'future_table', '1', '{}')
) v (a, e, i, d);

create function pg_temp.sorted(steps jsonb) returns text language sql immutable as $$
  select string_agg(s ->> 'theme', ', ' order by s ->> 'theme') from jsonb_array_elements(steps) s;
$$;
select is(jsonb_array_length(pg_temp.steps('2031-02-01')), 15, 'without filters, everything, also what the app does not know yet');
select is(pg_temp.sorted(pg_temp.steps('2031-02-01', 'payments')), 'payments', 'payments');
select is(pg_temp.sorted(pg_temp.steps('2031-02-01', 'athletes')), 'account, account', 'athletes: by the role of the account');
select is(pg_temp.sorted(pg_temp.steps('2031-02-01', 'coaches')), 'account, account, hours', 'coaches, also a deleted one, and their hours');
select is(pg_temp.sorted(pg_temp.steps('2031-02-01', 'schedules')), 'hours', 'the hours of the academy are schedules');
select is(pg_temp.sorted(pg_temp.steps('2031-02-01', 'packages')), 'unit_price', 'the price of a class is in packages');
select is(pg_temp.sorted(pg_temp.steps('2031-02-01', 'settings')), 'account, breb_keys, settings', 'settings, with the keys and the admins');
select is(
  pg_temp.sorted(pg_temp.steps('2031-02-01', null, array[pg_temp.id('b1')])),
  'account, documents, payments, personalized_classes', 'what is about an athlete'
);
select is(jsonb_array_length(pg_temp.steps('2031-02-01', null, array[pg_temp.id('aa')])), 15, 'and everything somebody did');
select is(jsonb_array_length(pg_temp.steps('2031-02-01', null, '{}'::uuid[])), 0, 'nobody found is nothing');

-- 23:30 in Bogotá is already the next day in UTC.
insert into public.audit_log (action, entity, entity_id, at) values ('x', 'disciplines', '1', '2031-03-02 04:30:00+00');
select is(
  array[jsonb_array_length(pg_temp.steps('2031-03-01')), jsonb_array_length(pg_temp.steps('2031-03-02'))],
  array[1, 0], 'the days are the ones of Bogotá'
);
select is(pg_temp.themes(pg_temp.steps('2031-01-05', null, null, '2031-01-08', 2, 1)), 'athlete_group_memberships, group', 'last first, by pages');

-- Without a first day it looks back little by little, as far as it takes.
insert into public.audit_log (action, entity, entity_id, at) values
  ('x', 'disciplines', '1', '2018-01-01 12:00:00+00'), ('x', 'disciplines', '2', '2020-01-01 12:00:00+00');
select is(jsonb_array_length(public.audit_entries(p_to => '2020-01-05') -> 'entries'), 2, 'the oldest changes are found too');

select * from finish();
rollback;
