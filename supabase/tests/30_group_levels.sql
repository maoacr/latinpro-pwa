-- A group with several levels (L84; ADR-0009, ADR-0010): its athletes share the timetable,
-- each keeps her level and her packages, a level does not leave from under its athletes, and
-- moving an athlete between groups neither charges nor loses anything.
begin;
create extension if not exists pgtap with schema extensions;

select plan(44);

create function pg_temp.uid(p text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000090' || p)::uuid;
$$;
create function pg_temp.act_as(p text) returns text language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.uid(p), 'role', 'authenticated')::text, true);
$$;

insert into auth.users (id, email)
select pg_temp.uid(k), k || '-l84@test.local'
from unnest(array['aa', 'c1', 'c2', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8']) k;
insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number)
select pg_temp.uid(k), r::public.app_role, 'l84' || k, n, 'Prueba', 'CC', '8400' || k
from (values
  ('aa', 'admin', 'Ada'), ('c1', 'coach', 'Carla'), ('c2', 'coach', 'Diego'),
  ('b2', 'athlete', 'Dos'), ('b3', 'athlete', 'Tres'), ('b4', 'athlete', 'Cuatro'), ('b5', 'athlete', 'Recreativa'),
  ('b6', 'athlete', 'Ajena'), ('b7', 'athlete', 'Ambas'), ('b8', 'athlete', 'Repetida')
) v (k, r, n);

create temp table fx as
select
  (select id from public.disciplines where name = 'Gimnasia artística') as gym,
  (select id from public.disciplines where name = 'Porras') as cheer,
  '[{"weekday":1,"starts_at":"15:30","ends_at":"17:30"},{"weekday":3,"starts_at":"15:30","ends_at":"17:30"}]'::jsonb as slots,
  public.bogota_date(now()) as today;
grant select on fx to public;

insert into public.enrollments (athlete_id, discipline_id, modality, level)
select pg_temp.uid(k), gym, m::public.modality, l
from fx, (values
  ('b2', 'competitive', 2::smallint), ('b3', 'competitive', 3), ('b4', 'competitive', 4), ('b5', 'recreational', null),
  ('b6', 'competitive', 2), ('b7', 'competitive', 2), ('b7', 'recreational', null), ('b8', 'competitive', 3)
) v (k, m, l);
insert into public.packages (discipline_id, modality, level, name, classes_per_month, price_cop)
select gym, m::public.modality, l, n, 8, 160000
from fx, (values ('competitive', 2::smallint, 'De nivel 2'), ('competitive', 3, 'De nivel 3'), ('recreational', null, 'De Recreativo')) v (m, l, n);
insert into public.health_data (profile_id, allergies) values (pg_temp.uid('b2'), 'Maní'), (pg_temp.uid('b6'), 'Polen');

-- ---------------------------------------------------------------------------
-- One save, several levels
-- ---------------------------------------------------------------------------

create temp table grp (name text, id uuid);
grant select, insert on grp to public;
create function pg_temp.g(p text) returns uuid language sql as $$ select id from grp where name = p; $$;

set local role authenticated;
select pg_temp.act_as('aa');
select lives_ok(
  $$insert into grp select 'mixed', (public.save_group('Tarde', gym, pg_temp.uid('c1'), slots, '{3,2,3}', true) ->> 'id')::uuid from fx$$,
  'one group with levels 2, 3 and Recreativo'
);
select results_eq(
  $$select levels, recreational from public.groups where id = pg_temp.g('mixed')$$,
  $$values ('{2,3}'::smallint[], true)$$, 'the levels are kept in order and once each'
);
select throws_ok($$select public.save_group('X', gym, pg_temp.uid('c1'), slots, '{2,6}') from fx$$, '23514', null, 'a level that does not exist');
select throws_ok($$select public.save_group('X', cheer, pg_temp.uid('c1'), slots, '{2}', true) from fx$$, '23514', null, 'Porras has no levels');
select throws_ok($$select public.save_group('X', cheer, pg_temp.uid('c1'), slots) from fx$$, '23514', null, 'and is stored as Recreativo');
insert into grp select 'other', (public.save_group('Otro', gym, pg_temp.uid('c2'), slots, '{2}') ->> 'id')::uuid from fx;
insert into grp select 'copy3', (public.save_group('Nivel 3', gym, pg_temp.uid('c1'), slots, '{3}') ->> 'id')::uuid from fx;
insert into grp select 'rec', (public.save_group('Recreativo', gym, pg_temp.uid('c2'), slots, '{}', true) ->> 'id')::uuid from fx;

-- ---------------------------------------------------------------------------
-- Who can be in it
-- ---------------------------------------------------------------------------

select lives_ok(format('select public.set_athlete_group(%L, %L)', pg_temp.uid(k), pg_temp.g('mixed')), 'joins: ' || k)
from unnest(array['b2', 'b3', 'b5']) k;
select throws_ok(
  $$select public.set_athlete_group(pg_temp.uid('b4'), pg_temp.g('mixed'))$$, '23514', null, 'an athlete of another level cannot join'
);
select public.set_athlete_group(pg_temp.uid('b6'), pg_temp.g('other'));
select lives_ok(
  $$select public.create_manual_first_month_charge(pg_temp.uid('b3'), date_trunc('month', today)::date, 4, 80000, null, pg_temp.g('mixed')) from fx$$,
  'the manual first charge takes a group with her level'
);
select throws_ok(
  $$select public.create_manual_first_month_charge(pg_temp.uid('b4'), date_trunc('month', today)::date, 4, 80000, null, pg_temp.g('mixed')) from fx$$,
  '23514', null, 'and not one without it'
);

-- ---------------------------------------------------------------------------
-- Each athlete: the same timetable, her own packages
-- ---------------------------------------------------------------------------

create function pg_temp.timetable() returns text language sql as $$
  select string_agg(s.weekday::text, ',' order by s.weekday) from public.schedules s where s.group_id = pg_temp.g('mixed');
$$;
select pg_temp.act_as('b2');
select is(pg_temp.timetable(), '1,3', 'level 2 reads the timetable');
select results_eq('select name from public.packages', $$values ('De nivel 2'::text)$$, 'and only the packages of level 2');
select pg_temp.act_as('b3');
select is(pg_temp.timetable(), '1,3', 'level 3 reads the same timetable');
select results_eq('select name from public.packages', $$values ('De nivel 3'::text)$$, 'and only the packages of level 3');
select throws_ok(
  $$select public.choose_plan((select id from public.packages where name = 'De nivel 2'), 0)$$, '23514', null, 'level 3 cannot buy one of level 2'
);
select pg_temp.act_as('b5');
select is(pg_temp.timetable(), '1,3', 'Recreativo reads the same timetable');
select results_eq('select name from public.packages', $$values ('De Recreativo'::text)$$, 'and only the packages of Recreativo');
select pg_temp.act_as('b4');
select is(pg_temp.timetable(), null, 'level 4 does not read the group');

-- ---------------------------------------------------------------------------
-- Her coach: the athletes of the group, not everyone of its levels
-- ---------------------------------------------------------------------------

select pg_temp.act_as('c1');
select results_eq(
  'select first_name from public.enrollments e join public.profiles p on p.id = e.athlete_id order by 1',
  $$values ('Dos'::text), ('Recreativa'), ('Tres')$$, 'the coach reads the enrollments of her athletes'
);
select is((select count(*)::integer from public.enrollments), 3, 'and not the one of the same level in another group');
select results_eq('select allergies from public.health_data', $$values ('Maní'::text)$$, 'nor her health data');
select results_eq(
  $$select c -> 'levels', c -> 'recreational', jsonb_array_length(c -> 'athletes')
    from fx, jsonb_array_elements(public.attendance_board(today, today + 6)) c where c ->> 'groupName' = 'Tarde'$$,
  $$values ('[2, 3]'::jsonb, 'true'::jsonb, 3), ('[2, 3]', 'true', 3)$$, 'the class list has the three levels together'
);

-- ---------------------------------------------------------------------------
-- A change of level inside the group moves nothing
-- ---------------------------------------------------------------------------

reset role;
create temp table before as
select (select jsonb_agg(to_jsonb(m)) from public.athlete_group_memberships m where m.athlete_id = pg_temp.uid('b2')) as groups,
       (select count(*) from public.monthly_charges) as charges;
insert into public.enrollment_level_history (enrollment_id, modality, level, effective_from)
select e.id, 'competitive', 3, today from public.enrollments e, fx where e.athlete_id = pg_temp.uid('b2');
select is((select level::integer from public.enrollments where athlete_id = pg_temp.uid('b2')), 3, 'level 2 becomes level 3');
select is(
  (select jsonb_agg(to_jsonb(m)) from public.athlete_group_memberships m where m.athlete_id = pg_temp.uid('b2')),
  (select groups from before), 'she stays in the group, without a gap'
);
select is((select count(*) from public.monthly_charges), (select charges from before), 'and without a charge');
set local role authenticated;
select pg_temp.act_as('b2');
select is(pg_temp.timetable(), '1,3', 'with the same timetable');
select results_eq('select name from public.packages', $$values ('De nivel 3'::text)$$, 'and now the packages of level 3');

-- ---------------------------------------------------------------------------
-- Taking a level away
-- ---------------------------------------------------------------------------

select pg_temp.act_as('aa');
create function pg_temp.save_levels(p_levels smallint[], p_recreational boolean) returns jsonb language sql as $$
  select public.save_group('Tarde', gym, pg_temp.uid('c1'), slots, p_levels, p_recreational, pg_temp.g('mixed')) from fx;
$$;
select is(
  pg_temp.save_levels('{2}', false),
  '{"status": "level_in_use", "levels": [{"level": 3, "athletes": 2, "modality": "competitive"}, {"level": null, "athletes": 1, "modality": "recreational"}]}'::jsonb,
  'says which levels still have athletes, and how many'
);
select results_eq(
  $$select levels, recreational from public.groups where id = pg_temp.g('mixed')$$,
  $$values ('{2,3}'::smallint[], true)$$, 'and changes nothing'
);
select is(pg_temp.save_levels('{3,4,5}', true) ->> 'status', 'saved', 'a level without athletes leaves, and others come in');
select public.set_athlete_group(pg_temp.uid('b5'), pg_temp.g('rec'));
select is(pg_temp.save_levels('{2,3}', false) ->> 'status', 'saved', 'once she is moved, her level can leave');
reset role;
update public.profiles set status = 'inactive', status_reason_kind = 'other', status_reason = 'Prueba' where id in (pg_temp.uid('b2'), pg_temp.uid('b3'));
set local role authenticated;
select is(pg_temp.save_levels('{2}', true) ->> 'status', 'saved', 'an athlete who is not active does not hold it');
select is(pg_temp.save_levels('{2,3}', true) ->> 'status', 'saved', 'and it can come back');

-- ---------------------------------------------------------------------------
-- From a repeated group to the one with all the levels, with the same timetable
-- ---------------------------------------------------------------------------

reset role;
insert into public.athlete_group_memberships (athlete_id, group_id, from_date) values (pg_temp.uid('b8'), pg_temp.g('copy3'), '2031-01-10');
create temp table stayed as
select a.join_date, a.sessions from fx, public.first_month_attendance(pg_temp.uid('b8'), gym, 'competitive', 3::smallint, '2031-01-01') a;
select lives_ok(
  $$select public.set_athlete_group_at(pg_temp.uid('b8'), pg_temp.g('mixed'), '2031-01-20 12:00-05')$$, 'she moves on January 20'
);
select results_eq(
  $$select group_id = pg_temp.g('mixed'), from_date, to_date from public.athlete_group_memberships where athlete_id = pg_temp.uid('b8') order by from_date$$,
  $$values (false, '2031-01-10'::date, '2031-01-19'::date), (true, '2031-01-20', null)$$, 'one group ends the day before the other starts'
);
select is((select count(*)::integer from public.monthly_charges where athlete_id = pg_temp.uid('b8')), 0, 'moving her charges nothing');
select results_eq(
  $$select a.join_date, a.sessions from fx, public.first_month_attendance(pg_temp.uid('b8'), gym, 'competitive', 3::smallint, '2031-01-01') a$$,
  'select join_date, sessions from stayed', 'and her first month still counts the same classes'
);
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.uid('b8'), 'role', 'authenticated')::text, true);
select public.choose_plan_at((select id from public.packages where name = 'De nivel 3'), 0, '2031-01-21 12:00-05');
select results_eq(
  $$select period, classes_included from public.monthly_charges where athlete_id = pg_temp.uid('b8')$$,
  $$select '2031-01-01'::date, least(sessions, 8) from stayed$$, 'her first plan makes one charge for that month, with those classes'
);

-- ---------------------------------------------------------------------------
-- An athlete with Competitivo and Recreativo
-- ---------------------------------------------------------------------------

select pg_temp.act_as('aa');
create function pg_temp.open_groups() returns text language sql as $$
  select string_agg(g.name, ', ' order by g.name)
  from public.athlete_group_memberships m join grp g on g.id = m.group_id
  where m.athlete_id = pg_temp.uid('b7') and m.to_date is null;
$$;
select public.set_athlete_group(pg_temp.uid('b7'), pg_temp.g('mixed'));
select is(pg_temp.open_groups(), 'mixed', 'one group can take both');
select public.set_athlete_group(pg_temp.uid('b7'), pg_temp.g('other'));
select is(pg_temp.open_groups(), 'mixed, other', 'her level 2 moves and Recreativo stays where it was');
-- The oldest group ends first. In real life each change has its own time; here all of them share
-- the one of the transaction, and the tie was solved in any order.
reset role;
update public.athlete_group_memberships set created_at = now() - interval '1 hour'
where athlete_id = pg_temp.uid('b7') and group_id = pg_temp.g('mixed');
set local role authenticated;
select public.set_athlete_group(pg_temp.uid('b7'), pg_temp.g('rec'));
select is(pg_temp.open_groups(), 'other, rec', 'then Recreativo moves, and the first group ends');
select public.set_athlete_group(pg_temp.uid('b7'), pg_temp.g('rec'));
select is(pg_temp.open_groups(), 'other, rec', 'the same group again changes nothing');
select public.set_athlete_group(pg_temp.uid('b7'), pg_temp.g('mixed'));
select is(pg_temp.open_groups(), 'mixed', 'and one group takes both again');

select * from finish();
rollback;
