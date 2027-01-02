-- ADR-0038, L109: the athlete books a day and an hour of the academy, up to a number at the same time,
-- and the admin assigns the coach afterwards.
begin;
create extension if not exists pgtap with schema extensions;

select plan(107);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000051aa', 'bbd-admin@test.local'),
  ('00000000-0000-0000-0000-0000000051ab', 'bbd-admin2@test.local'),
  ('00000000-0000-0000-0000-0000000051c1', 'bbd-coach@test.local'),
  ('00000000-0000-0000-0000-0000000051c2', 'bbd-coach2@test.local'),
  ('00000000-0000-0000-0000-0000000051c3', 'bbd-coach3@test.local'),
  ('00000000-0000-0000-0000-0000000051b1', 'bbd-athlete1@test.local'),
  ('00000000-0000-0000-0000-0000000051b2', 'bbd-athlete2@test.local'),
  ('00000000-0000-0000-0000-0000000051b3', 'bbd-athlete3@test.local');
insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number) values
  ('00000000-0000-0000-0000-0000000051aa', 'admin', 'bbdadmin', 'Ada', 'Admin', 'CC', '510001'),
  ('00000000-0000-0000-0000-0000000051ab', 'admin', 'bbdadmin2', 'Abel', 'Admin', 'CC', '510002'),
  ('00000000-0000-0000-0000-0000000051c1', 'coach', 'bbdcoach', 'Carla', 'Coach', 'CC', '510003'),
  ('00000000-0000-0000-0000-0000000051c2', 'coach', 'bbdcoach2', 'Diego', 'Castro', 'CC', '510004'),
  ('00000000-0000-0000-0000-0000000051c3', 'coach', 'bbdcoach3', 'Nora', 'Nada', 'CC', '510005'),
  ('00000000-0000-0000-0000-0000000051b1', 'athlete', 'bbdathlete1', 'Bea', 'Uno', 'TI', '510006'),
  ('00000000-0000-0000-0000-0000000051b2', 'athlete', 'bbdathlete2', 'Eva', 'Dos', 'TI', '510007'),
  ('00000000-0000-0000-0000-0000000051b3', 'athlete', 'bbdathlete3', 'Fer', 'Tres', 'TI', '510008');

-- monday of a week inside next month: its credits are the ones that count.
create temp table fx as
select m.monday, date_trunc('month', m.monday)::date as month,
       (date_trunc('month', m.monday) + interval '1 month')::date as later, public.bogota_date(now()) as today,
       '00000000-0000-0000-0000-000000005101'::uuid as team,
       '00000000-0000-0000-0000-0000000051aa'::uuid as ada,
       '00000000-0000-0000-0000-0000000051c1'::uuid as carla,
       '00000000-0000-0000-0000-0000000051c2'::uuid as diego,
       '00000000-0000-0000-0000-0000000051c3'::uuid as nora,
       '00000000-0000-0000-0000-0000000051b1'::uuid as bea,
       '00000000-0000-0000-0000-0000000051b2'::uuid as eva,
       '00000000-0000-0000-0000-0000000051b3'::uuid as fer
from (select (date_trunc('week', date_trunc('month', public.bogota_now()) + interval '1 month 13 days'))::date as monday) m;
grant select on fx to public;

-- The academy opens 8-12 and 14-20. Carla leads the group of Bea on Monday 15:30 to 17:30. Diego only
-- works on Monday morning. Nora takes no personalized classes.
insert into public.weekly_hours (coach_id, weekday, starts_at, ends_at) select diego, 1, time '08:00', time '12:00' from fx;
insert into public.coaches_without_personalized (id) select nora from fx;
insert into public.groups (id, name, discipline_id, levels, recreational, coach_id)
select team, 'Nivel 2 tarde', d.id, '{2}'::smallint[], false, carla from fx, public.disciplines d where d.name = 'Gimnasia artística';
insert into public.schedules (group_id, weekday, starts_at, ends_at) select team, 1, '15:30', '17:30' from fx;
insert into public.enrollments (athlete_id, discipline_id, modality, level)
select bea, d.id, 'competitive', 2 from fx, public.disciplines d where d.name = 'Gimnasia artística';
insert into public.athlete_group_memberships (athlete_id, group_id, from_date) select bea, team, public.bogota_date(now()) from fx;
insert into public.personalized_credit_entries (athlete_id, period, kind, quantity)
select who, month, 'purchased'::public.credit_entry_kind, 3 from fx, unnest(array[bea, eva, fer]) who;

create temp table made (name text primary key, id uuid);
grant select, insert on made to public;
create function pg_temp.login(p_id text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000051' || p_id, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.keep(p_name text, p jsonb) returns text language sql as $$
  insert into made select p_name, (p #>> '{class,id}')::uuid where p #>> '{class,id}' is not null;
  select p ->> 'status';
$$;
create function pg_temp.id(p_name text) returns uuid language sql as $$ select id from made where name = p_name; $$;
create function pg_temp.free(p_athlete uuid) returns integer language sql security definer as $$
  select public.personalized_available(p_athlete, month) from fx;
$$;
-- "08:00 free, 09:00 full" of a day of the calendar.
create function pg_temp.hours(p jsonb, p_day date, p_state text) returns text language sql as $$
  select coalesce(string_agg(h ->> 'startsAt', ' ' order by h ->> 'startsAt'), '')
  from jsonb_array_elements(p -> 'days') d, jsonb_array_elements(d -> 'hours') h
  where (d ->> 'date')::date = p_day and h ->> 'state' = p_state;
$$;
create function pg_temp.class(p_name text) returns text language sql security definer as $$
  select concat_ws(' ', c.status, coalesce(public.profile_short_name(c.coach_id), 'sin entrenador'), to_char(c.starts_at, 'HH24:MI'))
  from public.personalized_classes c where c.id = pg_temp.id(p_name);
$$;
-- The last notices of a class since the previous look: "who kind".
create function pg_temp.told() returns text language plpgsql security definer as $$
declare v_text text;
begin
  select string_agg(p.first_name || ' ' || n.kind, ', ' order by p.first_name, n.kind) into v_text
  from public.notices n join public.profiles p on p.id = n.profile_id
  where p.username like 'bbd%' and n.kind::text like 'personalized%';
  -- Deleted, because here everything is one transaction and a notice is written once in each.
  delete from public.notices;
  return coalesce(v_text, '');
end;
$$;

-- ---------------------------------------------------------------------------
-- Who can call what
-- ---------------------------------------------------------------------------

select ok(not has_function_privilege('anon', f, 'execute') and has_function_privilege('authenticated', f, 'execute'), f || ': signed-in only')
from unnest(array[
  'public.bookable_calendar(uuid, uuid)', 'public.book_personalized_hour(date, time, uuid, boolean)',
  'public.move_personalized_hour(uuid, date, time, boolean)', 'public.class_coaches(uuid)',
  'public.assign_personalized_coach(uuid, uuid, uuid)'
]) f;
select ok(not has_function_privilege('authenticated', f, 'execute'), f || ' is internal')
from unnest(array[
  'public.personalized_hours(uuid, date, date, timestamp, uuid)', 'public.personalized_hour_problem(uuid, timestamp, boolean, uuid)',
  'public.personalized_book(uuid, uuid, timestamp)', 'public.personalized_move(public.personalized_classes, uuid, timestamp)',
  'public.personalized_coach_at(uuid, tsrange, uuid)', 'public.agenda_without_coach()', 'public.personalized_loses_coach(uuid[])',
  'public.notify_admins(public.notice_kind, jsonb, text)', 'public.queue_unassigned_reminders(timestamptz)', 'public.personalized_max_per_hour()'
]) f;

set local role authenticated;
select pg_temp.login('c1');
select throws_ok('select public.bookable_calendar()', '42501', null, 'a coach books nothing');
select throws_ok('select public.class_coaches(gen_random_uuid())', '42501', null, 'nor sees who is free');
select throws_ok('select public.assign_personalized_coach(gen_random_uuid(), null, null)', '42501', null, 'nor assigns anybody');

-- ---------------------------------------------------------------------------
-- The calendar of the athlete
-- ---------------------------------------------------------------------------

select pg_temp.login('b2');
create temp table cal as select public.bookable_calendar() as c;
select results_eq($$select (c -> 'classMinutes')::integer, (c -> 'noticeHours')::integer, (c -> 'bookable')::integer, (c #> '{months,1,available}')::integer from cal$$,
  $$values (60, 24, 3, 3)$$, 'she sees how many she can book');
select is(pg_temp.hours(c, monday, 'free'), '08:00 09:00 10:00 11:00 14:00 15:00 16:00 17:00 18:00 19:00',
  'every hour of the academy, whoever works and whatever group trains') from fx, cal;
select ok((select bool_and((d ->> 'date')::date between month and later - 1) from fx, cal, jsonb_array_elements(c -> 'days') d), 'only of the month in which she has credits');
select results_eq(
  $$select g ->> 'startsAt', g ->> 'endsAt', x ->> 'name', x -> 'levels' from fx, cal, jsonb_array_elements(c -> 'groupClasses') g
    join jsonb_array_elements((select c -> 'groups' from cal)) x on x ->> 'id' = g ->> 'groupId' where (g ->> 'date')::date = monday and (g ->> 'groupId')::uuid = team$$,
  $$values ('15:30', '17:30', 'Nivel 2 tarde', '[2]'::jsonb)$$, 'the group classes are there as information');
select ok(c::text !~ 'Bea|Fer|Carla|Diego|booked', 'without the name of anybody, nor how many booked') from cal;
select pg_temp.login('b1');
select is(pg_temp.hours(public.bookable_calendar(), monday, 'hers'), '15:00 16:00 17:00', 'the hours of her own group are hers') from fx;
select throws_ok('select public.bookable_calendar(eva) from fx', '42501', null, 'not the calendar of another athlete');

-- ---------------------------------------------------------------------------
-- She books
-- ---------------------------------------------------------------------------

reset role; select pg_temp.told(); set local role authenticated;
select pg_temp.login('b2');
select is(pg_temp.keep('eva1', public.book_personalized_hour(monday, '16:00')), 'saved', 'an hour with a group class of others can be booked') from fx;
select is(pg_temp.class('eva1'), 'scheduled sin entrenador 16:00', 'without a coach yet');
select is(pg_temp.free(eva), 2, 'it uses a credit') from fx;
select is(public.personalized_class(pg_temp.id('eva1')) -> 'coachId', 'null'::jsonb, 'and she reads that there is none');
reset role;
select is(pg_temp.told(), 'Abel personalized_to_assign, Ada personalized_to_assign', 'the admins are told');
set local role authenticated;
select is(public.book_personalized_hour(monday, '16:00') ->> 'status', 'unavailable', 'a second tap books nothing') from fx;
select is(pg_temp.free(eva), 2, 'nor uses another credit') from fx;
select is(public.book_personalized_hour(monday, '16:30') ->> 'status', 'unavailable', 'only the hours that are offered') from fx;
select is(public.book_personalized_hour(monday, '12:00') ->> 'status', 'unavailable', 'nor while the academy is closed') from fx;
select is(public.book_personalized_hour(today, '00:30') ->> 'status', 'too_late', 'nor in the past') from fx;
select is(public.book_personalized_hour(later, '09:00') ->> 'status', 'no_credits', 'nor in a month without credits') from fx;
select throws_ok('select public.book_personalized_hour(monday, ''09:00'', bea) from fx', '42501', null, 'nor for another athlete');
select pg_temp.login('b1');
select is(public.book_personalized_hour(monday, '16:00') ->> 'status', 'unavailable', 'nobody books over her own group') from fx;
select is(public.personalized_class(pg_temp.id('eva1')), null, 'nor reads the class of another');
select throws_ok('select public.move_personalized_hour(pg_temp.id(''eva1''), monday, ''18:00'') from fx', 'P0002', null, 'nor moves it');

-- ---------------------------------------------------------------------------
-- How many at the same hour
-- ---------------------------------------------------------------------------

select pg_temp.login('aa');
select is(public.save_academy_rules(p_max_per_hour => 2), 'saved', 'the admin sets how many');
select pg_temp.login('b2');
select is(pg_temp.keep('eva2', public.book_personalized_hour(monday, '09:00')), 'saved', 'the first one') from fx;
select pg_temp.login('b1');
select is(pg_temp.keep('bea1', public.book_personalized_hour(monday, '09:00')), 'saved', 'the second one') from fx;
select pg_temp.login('b3');
select is(public.book_personalized_hour(monday, '09:00') ->> 'status', 'full', 'the third one does not fit') from fx;
select is(public.book_personalized_hour(monday, '09:00', null, true) ->> 'status', 'full', 'asking to go over it is only for an admin') from fx;
select is(pg_temp.hours(public.bookable_calendar(), monday, 'full'), '09:00', 'and she sees it full') from fx;
select is(pg_temp.free(fer), 3, 'without losing a credit') from fx;
select pg_temp.login('aa');
select is(public.save_academy_rules(p_max_per_hour => 1), 'saved', 'a lower number');
select is(pg_temp.class('eva2') || ', ' || pg_temp.class('bea1'), 'scheduled sin entrenador 09:00, scheduled sin entrenador 09:00', 'cancels nothing');
select is(public.book_personalized_hour(monday, '09:00', fer) ->> 'status', 'full', 'the admin is warned too') from fx;
select is(
  (select h -> 'booked' from fx, jsonb_array_elements(public.bookable_calendar(fer) -> 'days') d, jsonb_array_elements(d -> 'hours') h
   where (d ->> 'date')::date = monday and h ->> 'startsAt' = '09:00'), '2'::jsonb, 'and reads how many there are');
select is(pg_temp.keep('fer1', public.book_personalized_hour(monday, '09:00', fer, true)), 'saved', 'and can go over it') from fx;
select is(public.save_academy_rules(p_max_per_hour => 3), 'saved', 'back to three');

-- ---------------------------------------------------------------------------
-- The admin assigns the coach
-- ---------------------------------------------------------------------------

select results_eq(
  $$select c ->> 'name', (c ->> 'works')::boolean, (c ->> 'busy')::boolean, c #>> '{groupClasses,0,name}'
    from jsonb_array_elements(public.class_coaches(pg_temp.id('eva1'))) c where c ->> 'name' in ('Carla Coach', 'Diego Castro', 'Nora Nada')$$,
  $$values ('Carla Coach', true, false, 'Nivel 2 tarde'), ('Diego Castro', false, false, null), ('Nora Nada', false, false, null)$$,
  'sees who works at 16:00 and who has a group then');
select is(public.class_coaches(gen_random_uuid()), '[]'::jsonb, 'nothing for a class that does not exist');
reset role; select pg_temp.told(); set local role authenticated;
select is(public.assign_personalized_coach(pg_temp.id('eva1'), carla, null) ->> 'status', 'saved', 'a group class is a warning, not a no') from fx;
select is(pg_temp.class('eva1'), 'scheduled Carla Coach 16:00', 'she has her coach');
reset role;
select is(pg_temp.told(), 'Carla personalized_booked, Eva personalized_coach', 'the athlete and the coach are told');
set local role authenticated;
select is(public.assign_personalized_coach(pg_temp.id('eva1'), carla, null) ->> 'status', 'saved', 'a second tap is not an error') from fx;
reset role; select is(pg_temp.told(), '', 'nor tells anybody again'); set local role authenticated;
select is(public.assign_personalized_coach(pg_temp.id('eva1'), diego, null) ->> 'status', 'changed', 'who did not see the coach of the class does not replace her') from fx;
select is(public.assign_personalized_coach(pg_temp.id('eva2'), diego, null) ->> 'status', 'saved', 'another class, another coach') from fx;
select is(public.assign_personalized_coach(pg_temp.id('bea1'), diego, null) ->> 'status', 'coach_busy', 'who cannot have two at the same time') from fx;
select is((select (c ->> 'busy')::boolean from jsonb_array_elements(public.class_coaches(pg_temp.id('bea1'))) c where c ->> 'name' = 'Diego Castro'), true, 'and the list says so');
select is(public.assign_personalized_coach(pg_temp.id('bea1'), eva, null) ->> 'status', 'coach_unavailable', 'an athlete gives no classes') from fx;
select throws_ok('select public.assign_personalized_coach(gen_random_uuid(), carla, null) from fx', 'P0002', null, 'nor is there a class that does not exist');
select pg_temp.login('c1');
select is(jsonb_array_length(public.personalized_agenda(month, later)), 1, 'a coach reads the class she was given, and no other') from fx;
select is(public.personalized_class(pg_temp.id('bea1')), null, 'nor one that waits for a coach');
reset role; select pg_temp.told(); set local role authenticated;
select pg_temp.login('aa');
select is(public.assign_personalized_coach(pg_temp.id('eva1'), nora, carla) ->> 'status', 'saved', 'somebody else') from fx;
reset role; select is(pg_temp.told(), 'Carla personalized_cancelled, Eva personalized_coach, Nora personalized_booked', 'the three are told'); set local role authenticated;
select is(public.assign_personalized_coach(pg_temp.id('eva1'), null, nora) ->> 'status', 'saved', 'or nobody for now') from fx;
reset role; select is(pg_temp.told(), 'Abel personalized_to_assign, Eva personalized_coach, Nora personalized_cancelled', 'the other admin knows it waits'); set local role authenticated;
select is(public.assign_personalized_coach(pg_temp.id('eva1'), carla, null) ->> 'status', 'saved', 'and back') from fx;

-- Once somebody gives it, whoever had not read that it was missing does not need to.
reset role; select pg_temp.told();
insert into public.notices (profile_id, kind, data, event_key, read_at)
select p.id, 'personalized_to_assign', jsonb_build_object('classId', pg_temp.id(c.name)), 'left:' || c.name || p.first_name, c.read_at
from public.profiles p, (values ('bea1', null::timestamptz), ('eva2', null), ('bea1', now())) c(name, read_at)
where p.username like 'bbd%' and p.role = 'admin' and (p.first_name = 'Ada') = (c.read_at is not null);
set local role authenticated;
select is(public.assign_personalized_coach(pg_temp.id('bea1'), nora, null) ->> 'status', 'saved', 'the one that was missing') from fx;
reset role;
select is(
  (select string_agg(n.event_key, ' ' order by n.event_key) from public.notices n where n.event_key like 'left:%'),
  'left:bea1Ada left:eva2Abel', 'only the unread notice of that class goes');
set local role authenticated;
select is(public.assign_personalized_coach(pg_temp.id('bea1'), null, nora) ->> 'status', 'saved', 'as it was') from fx;

-- ---------------------------------------------------------------------------
-- She moves it
-- ---------------------------------------------------------------------------

select pg_temp.login('b2');
reset role; select pg_temp.told(); set local role authenticated;
select is(pg_temp.hours(public.bookable_calendar(null, pg_temp.id('eva1')), monday, 'current'), '16:00', 'the calendar says where it is') from fx;
select is(public.move_personalized_hour(pg_temp.id('eva1'), monday, '16:00') ->> 'status', 'unavailable', 'the same hour is not a move') from fx;
select is(public.move_personalized_hour(pg_temp.id('eva1'), monday, '18:00') ->> 'status', 'saved', 'to an hour when her coach is free') from fx;
select is(pg_temp.class('eva1'), 'scheduled Carla Coach 18:00', 'and her coach goes with her');
reset role; select is(pg_temp.told(), 'Abel personalized_moved, Ada personalized_moved, Carla personalized_moved', 'the coach and the admins are told'); set local role authenticated;
select is(public.move_personalized_hour(pg_temp.id('eva1'), monday, '15:00') ->> 'status', 'saved', 'to one when she has her group') from fx;
select is(pg_temp.class('eva1'), 'scheduled sin entrenador 15:00', 'it waits for another coach');
reset role; select is(pg_temp.told(), 'Abel personalized_to_assign, Ada personalized_to_assign, Carla personalized_cancelled', 'the admins are told to assign one'); set local role authenticated;
select is(pg_temp.free(eva), 1, 'moving uses no other credit') from fx;
select is(public.cancel_personalized_class(pg_temp.id('eva1')) ->> 'status', 'saved', 'a class without a coach can be cancelled');
select is(pg_temp.free(eva), 2, 'and its credit comes back') from fx;
select pg_temp.login('aa');
select is(public.assign_personalized_coach(pg_temp.id('eva1'), carla, null) ->> 'status', 'cancelled', 'nobody is assigned to a cancelled class') from fx;

-- ---------------------------------------------------------------------------
-- What the admin knew when assigning does not take the coach away later; the rest does
-- ---------------------------------------------------------------------------

select is(pg_temp.keep('eva3', public.book_personalized_hour(monday, '17:00', eva)), 'saved', 'a class at the hour of the group of Carla') from fx;
select is(public.assign_personalized_coach(pg_temp.id('eva3'), carla, null) ->> 'status', 'saved', 'who gives it anyway') from fx;
select is(public.save_hours_exception(null, 'closed', monday + 1, monday + 1, null, null, 'Festivo', false) ->> 'status', 'saved', 'a change of another day') from fx;
select is(pg_temp.class('eva3'), 'scheduled Carla Coach 17:00', 'does not touch it');
select is(public.save_hours_exception(carla, 'closed', monday, monday, p_reason => 'Cita') #>> '{classes,0,keepsClass}', 'true', 'a day Carla does not come asks, and says the class stays') from fx;
select is(public.save_hours_exception(carla, 'closed', monday, monday, p_reason => 'Cita', p_confirmed => array[pg_temp.id('eva3')]) ->> 'status', 'saved', 'confirmed') from fx;
select is(pg_temp.class('eva3'), 'scheduled sin entrenador 17:00', 'it waits for another coach');
select is(public.save_hours_exception(null, 'closed', monday, monday, '16:00', '20:00', 'Aseo', false) #>> '{classes,0,keepsClass}', 'false', 'closing the academy does lose the class') from fx;
select is(public.save_hours_exception(null, 'closed', monday, monday, '16:00', '20:00', 'Aseo', false, array[pg_temp.id('eva3')]) ->> 'status', 'saved', 'confirmed') from fx;
select is(pg_temp.class('eva3') || ' ' || pg_temp.free(eva), 'cancelled sin entrenador 17:00 2', 'and its credit comes back') from fx;

-- ---------------------------------------------------------------------------
-- The hour comes and nobody was assigned
-- ---------------------------------------------------------------------------

reset role;
select pg_temp.told();
update public.personalized_classes set updated_at = now() where id = pg_temp.id('bea1');
create function pg_temp.at(p_hours integer) returns timestamptz language sql as $$
  select (monday + time '09:00') at time zone 'America/Bogota' - make_interval(hours => p_hours) from fx;
$$;
select is(public.queue_unassigned_reminders(pg_temp.at(25)) + 0, 0, 'more than a day before, nothing');
select is(public.queue_unassigned_reminders(pg_temp.at(23)), 4, 'a day before, each admin is told of each class without a coach');
select is(public.queue_unassigned_reminders(pg_temp.at(22)), 0, 'once');

-- A class that passed with nobody assigned: the admin marks it and says who gave it.
insert into public.personalized_classes (id, athlete_id, class_date, starts_at, ends_at)
select '00000000-0000-0000-0000-000000005109', fer, public.bogota_date(now()) - 1, '09:00', '10:00' from fx;
insert into made values ('past', '00000000-0000-0000-0000-000000005109');
select pg_temp.told();
set local role authenticated;
select pg_temp.login('aa');
select is(public.mark_personalized_class(pg_temp.id('past'), 'present') ->> 'status', 'saved', 'the admin marks a class that had no coach');
select is(public.assign_personalized_coach(pg_temp.id('past'), nora, null) ->> 'status', 'saved', 'and says who gave it') from fx;
select is(public.assign_personalized_coach(pg_temp.id('past'), diego, nora) ->> 'status', 'marked', 'once marked, it does not change hands') from fx;
reset role;
select is(pg_temp.told(), '', 'nobody is told of a class that passed');

-- ---------------------------------------------------------------------------
-- The version of the app before this one
-- ---------------------------------------------------------------------------

set local role authenticated;
select is(pg_temp.keep('old', public.book_personalized_class(carla, monday + 2, '09:00', bea)), 'saved', 'still books with a coach') from fx;
select is(public.save_academy_rules(null, null, 7, 24, 12), 'saved', 'and saves the rules it knows');

select * from finish();
rollback;
