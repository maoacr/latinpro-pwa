-- ADR-0013, ADR-0037, ADR-0038, L74: free hours, booking, moving and cancelling a
-- personalized class, its credits, its attendance, and who can do and read each thing.
begin;
create extension if not exists pgtap with schema extensions;

select plan(99);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000082aa', 'prs-admin@test.local'),
  ('00000000-0000-0000-0000-0000000082c1', 'prs-coach@test.local'),
  ('00000000-0000-0000-0000-0000000082c2', 'prs-coach2@test.local'),
  ('00000000-0000-0000-0000-0000000082b1', 'prs-athlete1@test.local'),
  ('00000000-0000-0000-0000-0000000082b2', 'prs-athlete2@test.local'),
  ('00000000-0000-0000-0000-0000000082b3', 'prs-athlete3@test.local');
insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number) values
  ('00000000-0000-0000-0000-0000000082aa', 'admin', 'prsadmin', 'Ada', 'Admin', 'CC', '820001'),
  ('00000000-0000-0000-0000-0000000082c1', 'coach', 'prscoach', 'Carla', 'Coach', 'CC', '820002'),
  ('00000000-0000-0000-0000-0000000082c2', 'coach', 'prscoach2', 'Diego', 'Castro', 'CC', '820003'),
  ('00000000-0000-0000-0000-0000000082b1', 'athlete', 'prsathlete1', 'Bea', 'Uno', 'TI', '820004'),
  ('00000000-0000-0000-0000-0000000082b2', 'athlete', 'prsathlete2', 'Eva', 'Dos', 'TI', '820005'),
  ('00000000-0000-0000-0000-0000000082b3', 'athlete', 'prsathlete3', 'Fer', 'Tres', 'TI', '820006');

-- monday and friday of a week inside next month: its credits are the ones that count.
create temp table fx as
select m.monday, m.monday + 4 as friday, date_trunc('month', m.monday)::date as month,
       (date_trunc('month', m.monday) + interval '1 month')::date as later,
       public.bogota_date(now()) as today,
       '00000000-0000-0000-0000-0000000082c1'::uuid as carla,
       '00000000-0000-0000-0000-0000000082c2'::uuid as diego,
       '00000000-0000-0000-0000-0000000082b1'::uuid as bea,
       '00000000-0000-0000-0000-0000000082b2'::uuid as eva,
       '00000000-0000-0000-0000-0000000082b3'::uuid as fer
from (select (date_trunc('week', date_trunc('month', public.bogota_now()) + interval '1 month 13 days'))::date as monday) m;
grant select on fx to public;

-- Carla: Monday afternoons, and trains a group from 15:30 to 17:30. Diego: Monday all day.
insert into public.weekly_hours (coach_id, weekday, starts_at, ends_at)
select carla, 1, time '14:00', time '20:00' from fx
union all select diego, 1, '08:00', '20:00' from fx
union all select diego, 5, '08:00', '12:00' from fx;
insert into public.groups (id, name, discipline_id, levels, recreational, coach_id)
select '00000000-0000-0000-0000-000000008201', 'Nivel 2', d.id, '{2}'::smallint[], false, carla from fx, public.disciplines d where d.name = 'Gimnasia artística';
insert into public.schedules (group_id, weekday, starts_at, ends_at) values ('00000000-0000-0000-0000-000000008201', 1, '15:30', '17:30');
insert into public.enrollments (athlete_id, discipline_id, modality, level)
select bea, d.id, 'competitive', 2 from fx, public.disciplines d where d.name = 'Gimnasia artística';
insert into public.athlete_group_memberships (athlete_id, group_id, from_date)
select bea, '00000000-0000-0000-0000-000000008201', today from fx;

-- Bea bought 2 for the month, Eva 1, Fer none.
insert into public.personalized_credit_entries (athlete_id, period, kind, quantity)
select bea, month, 'purchased'::public.credit_entry_kind, 2 from fx union all select eva, month, 'purchased', 1 from fx;

create temp table made (name text primary key, id uuid);
grant select, insert on made to public;

create function pg_temp.hours(p_athlete uuid, p_coach uuid, p_day date) returns text language sql security definer as $$
  select coalesce(string_agg(to_char(s.starts, 'HH24:MI'), ' ' order by s.starts), '')
  from public.personalized_slots(p_athlete, p_day, p_day, '-infinity') s where s.coach_id = p_coach;
$$;
create function pg_temp.login(p_id text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000082' || p_id, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.status(p jsonb) returns text language sql as $$ select p ->> 'status'; $$;
create function pg_temp.keep(p_name text, p jsonb) returns text language sql as $$
  insert into made select p_name, (p #>> '{class,id}')::uuid where p #>> '{class,id}' is not null;
  select p ->> 'status';
$$;
create function pg_temp.id(p_name text) returns uuid language sql as $$ select id from made where name = p_name; $$;
create function pg_temp.free(p_athlete uuid, p_month date) returns integer language sql security definer as $$
  select public.personalized_available(p_athlete, p_month);
$$;

-- ---------------------------------------------------------------------------
-- Schema and grants
-- ---------------------------------------------------------------------------

select ok((select relrowsecurity from pg_class where oid = 'public.personalized_classes'::regclass), 'personalized_classes has RLS');
select ok(
  not has_table_privilege('authenticated', 'public.personalized_classes', 'insert')
  and not has_table_privilege('authenticated', 'public.personalized_classes', 'update')
  and not has_table_privilege('authenticated', 'public.personalized_classes', 'delete')
  and not has_table_privilege('anon', 'public.personalized_classes', 'select'), 'it is written only by its functions');
select ok(not has_function_privilege('anon', f, 'execute') and has_function_privilege('authenticated', f, 'execute'), f || ': signed-in only')
from unnest(array[
  'public.bookable_hours(uuid, uuid)', 'public.book_personalized_class(uuid, date, time, uuid)',
  'public.move_personalized_class(uuid, uuid, date, time)', 'public.cancel_personalized_class(uuid, text)',
  'public.mark_personalized_class(uuid, public.attendance_status)', 'public.personalized_agenda(date, date, uuid)',
  'public.personalized_class(uuid)', 'public.personalized_summary(uuid)', 'public.athletes_with_personalized_credits()'
]) f;
select ok(not has_function_privilege('authenticated', f, 'execute'), f || ' is internal')
from unnest(array[
  'public.personalized_slots(uuid, date, date, timestamp, uuid)', 'public.personalized_available(uuid, date)',
  'public.personalized_ledger(public.personalized_classes, public.credit_entry_kind, text)', 'public.personalized_athlete(uuid)'
]) f;

-- ---------------------------------------------------------------------------
-- Free hours
-- ---------------------------------------------------------------------------

select is(pg_temp.hours(eva, carla, monday), '14:00 18:00 19:00', 'hour by hour from the opening, without the group of the coach') from fx;
select is(pg_temp.hours(eva, diego, monday), '08:00 09:00 10:00 11:00 14:00 15:00 16:00 17:00 18:00 19:00', 'only while the academy is open') from fx;
select is(pg_temp.hours(bea, diego, monday), '08:00 09:00 10:00 11:00 14:00 18:00 19:00', 'nor while the athlete trains with her group') from fx;
select is(pg_temp.hours(eva, carla, monday + 1), '', 'nothing on a day the coach does not work') from fx;

insert into public.hours_exceptions (coach_id, kind, from_date, to_date, starts_at, ends_at, reason)
select null, 'closed'::public.hours_exception_kind, monday, monday, time '08:00', time '09:30', 'Aseo' from fx
union all select diego, 'closed', monday, monday, '14:00', '18:00', null from fx
union all select carla, 'open', friday, friday, '18:00', '22:00', null from fx
union all select null, 'closed', monday + 7, monday + 7, null, null, 'Festivo' from fx;
select is(pg_temp.hours(eva, diego, monday), '09:30 10:30 18:00 19:00', 'closures of the academy and of the coach take hours out') from fx;
select is(pg_temp.hours(eva, carla, friday), '18:00 19:00', 'extra hours of a coach stay inside the ones of the academy') from fx;
select is(pg_temp.hours(eva, diego, monday + 7), '', 'a closed day has none') from fx;
delete from public.hours_exceptions;

-- ---------------------------------------------------------------------------
-- The athlete books
-- ---------------------------------------------------------------------------

set local role authenticated;
select pg_temp.login('b1');
select results_eq(
  $$select (b -> 'classMinutes')::integer, (b -> 'noticeHours')::integer, (b #>> '{months,1,available}')::integer, b #>> '{coaches,0,name}'
    from public.bookable_hours() b$$,
  $$values (60, 24, 2, 'Carla Coach')$$, 'she sees her credits and the free hours by coach');
select ok(
  (select bool_and((d ->> 'date')::date between month and later - 1) from fx, jsonb_array_elements(public.bookable_hours() -> 'coaches') c, jsonb_array_elements(c -> 'days') d),
  'only of the month in which she has credits');
select throws_ok($$select public.bookable_hours(eva) from fx$$, '42501', null, 'not the ones of another athlete');
select throws_ok($$select public.book_personalized_class(carla, monday, '14:00', eva) from fx$$, '42501', null, 'nor books for her');

select is(pg_temp.keep('bea1', public.book_personalized_class(carla, monday, '14:00')), 'saved', 'she books an hour') from fx;
select results_eq(
  $$select c ->> 'coachName', c ->> 'startsAt', c ->> 'endsAt', c ->> 'status', (c ->> 'canChange')::boolean from fx, jsonb_array_elements(public.personalized_agenda(month, later)) c$$,
  $$values ('Carla Coach', '14:00', '15:00', 'scheduled', true)$$, 'one hour long, in her agenda');
select is(pg_temp.free(bea, month), 1, 'it uses a credit') from fx;
select is(pg_temp.status(public.book_personalized_class(carla, monday, '14:00')), 'unavailable', 'not twice') from fx;
select is(pg_temp.status(public.book_personalized_class(diego, monday, '14:00')), 'unavailable', 'nor with another coach at the same time') from fx;
select is(pg_temp.status(public.book_personalized_class(carla, monday, '18:30')), 'unavailable', 'nor at an hour that is not offered') from fx;
select is(pg_temp.status(public.book_personalized_class(carla, monday, '16:00')), 'unavailable', 'nor over a group class') from fx;
select is(pg_temp.status(public.book_personalized_class(diego, monday + 2, '08:00')), 'unavailable', 'nor on a day the coach does not work') from fx;
select is(pg_temp.status(public.book_personalized_class(diego, today, '00:30')), 'too_late', 'nor in the past') from fx;

select pg_temp.login('b2');
select is(pg_temp.status(public.book_personalized_class(carla, monday, '14:00')), 'unavailable', 'the second athlete who picks the hour does not get it') from fx;
select ok(not (public.bookable_hours() #> '{coaches,0,days}') @> jsonb_build_array(jsonb_build_object('date', monday, 'hours', jsonb_build_array('14:00'))),
  'and it is not in her list any more') from fx;
select is(public.personalized_agenda(month, later), '[]'::jsonb, 'she does not see the class of the other') from fx;
select is(public.personalized_class(pg_temp.id('bea1')), null, 'nor opens it');
select throws_ok($$select public.move_personalized_class(pg_temp.id('bea1'), diego, monday, '09:00') from fx$$, 'P0002', null, 'nor moves it');
select throws_ok($$select public.cancel_personalized_class(pg_temp.id('bea1'))$$, 'P0002', null, 'nor cancels it');
select pg_temp.login('b3');
select is(pg_temp.status(public.book_personalized_class(carla, monday, '18:00')), 'no_credits', 'without a credit nothing is booked') from fx;
select is(public.bookable_hours() -> 'coaches', '[]'::jsonb, 'nor offered');

-- The constraint decides even if two bookings get past the check.
reset role;
select throws_ok(
  $$insert into public.personalized_classes (athlete_id, coach_id, class_date, starts_at, ends_at) select fer, carla, monday, '14:30', '15:30' from fx$$,
  '23P01', null, 'a coach cannot have two at the same time');
select throws_ok(
  $$insert into public.personalized_classes (athlete_id, coach_id, class_date, starts_at, ends_at) select bea, diego, monday, '14:30', '15:30' from fx$$,
  '23P01', null, 'nor an athlete');
set local role authenticated;

-- ---------------------------------------------------------------------------
-- She moves and cancels
-- ---------------------------------------------------------------------------

select pg_temp.login('b1');
select is(pg_temp.status(public.move_personalized_class(pg_temp.id('bea1'), diego, friday, '09:00')), 'saved', 'another day and coach') from fx;
select results_eq(
  $$select (c ->> 'date')::date - monday, c ->> 'startsAt', c ->> 'coachName', c ->> 'movedFrom' = monday || ' 14:00' from fx, jsonb_array_elements(public.personalized_agenda(month, later)) c$$,
  $$values (4, '09:00', 'Diego Castro', true)$$, 'and it remembers where it was');
select is(pg_temp.free(bea, month), 1, 'without using another credit') from fx;
select is(pg_temp.status(public.move_personalized_class(pg_temp.id('bea1'), diego, friday, '09:30')), 'unavailable', 'only to an hour that is offered') from fx;
reset role;
insert into public.weekly_hours (coach_id, weekday, starts_at, ends_at) select diego, d, '08:00', '12:00' from fx, generate_series(2, 7) d where d <> 5;
set local role authenticated;
select is(pg_temp.status(public.move_personalized_class(pg_temp.id('bea1'), diego, later, '09:00')), 'no_credits', 'nor to a month without credits') from fx;
select is(pg_temp.free(bea, month) || ' ' || pg_temp.free(bea, later), '1 0', 'and nothing changes when she cannot') from fx;
select is(pg_temp.status(public.cancel_personalized_class(pg_temp.id('bea1'))), 'saved', 'she cancels');
select is(pg_temp.free(bea, month) || ' ' || pg_temp.free(bea, later), '2 0', 'and gets her credit back, but only for its month') from fx;
select is(pg_temp.status(public.cancel_personalized_class(pg_temp.id('bea1'))), 'cancelled', 'once');
select is(pg_temp.status(public.move_personalized_class(pg_temp.id('bea1'), diego, friday, '10:00')), 'cancelled', 'a cancelled class does not move') from fx;

-- Less than the notice left: she cannot, the admin can.
select is(pg_temp.keep('bea2', public.book_personalized_class(diego, friday, '09:00')), 'saved', 'books again') from fx;
reset role;
update public.settings set value = '168' where key = 'personalized_notice_hours';
create temp table near as select b.date, b.hour from (
  select s.starts::date as date, s.starts::time as hour from fx, public.personalized_slots(fer, today, today + 7, public.bogota_now() + interval '1 hour') s
  where s.coach_id = diego order by s.starts limit 1) b;
grant select on near to public;
insert into public.personalized_credit_entries (athlete_id, period, kind, quantity)
select fer, date_trunc('month', near.date), 'purchased', 1 from fx, near;
set local role authenticated;
select pg_temp.login('b3');
select is(pg_temp.status(public.book_personalized_class(diego, near.date, near.hour)), 'too_late', 'inside the notice she cannot book') from fx, near;
select pg_temp.login('aa');
select is(pg_temp.keep('fer1', public.book_personalized_class(diego, near.date, near.hour, fer)), 'saved', 'the admin can, for her') from fx, near;
select pg_temp.login('b3');
select is(pg_temp.status(public.cancel_personalized_class(pg_temp.id('fer1'))), 'too_late', 'nor cancel');
select is(pg_temp.status(public.move_personalized_class(pg_temp.id('fer1'), carla, monday, '14:00')), 'too_late', 'nor move') from fx;
select is((public.personalized_agenda(near.date, near.date) #>> '{0,canChange}')::boolean, false, 'and the screen knows') from near;

-- A class keeps the notice it was booked with (24 hours), and gets a shorter one if it comes.
reset role;
create function pg_temp.notice(k text) returns integer language sql as $$
  select (public.personalized_class(pg_temp.id(k)) ->> 'noticeHours')::integer;
$$;
create function pg_temp.can_change(k text) returns boolean language sql as $$
  select (public.personalized_class(pg_temp.id(k)) ->> 'canChange')::boolean;
$$;
insert into public.personalized_classes (id, athlete_id, coach_id, class_date, starts_at, ends_at, notice)
select '00000000-0000-0000-0000-000000008209', eva, carla, today + 2, '10:00', '11:00', interval '24 hours' from fx;
insert into made values ('eva1', '00000000-0000-0000-0000-000000008209');
set local role authenticated;
select pg_temp.login('b2');
select is(pg_temp.notice('eva1'), 24, 'booked with 24 hours, now 168: hers are 24');
select is(pg_temp.can_change('eva1'), true, 'and two days before she still can');
reset role;
select is((select public.personalized_change_problem(c) from public.personalized_classes c where c.id = pg_temp.id('eva1')), null, 'nothing stops her');
delete from public.personalized_classes where id = pg_temp.id('eva1');
set local role authenticated;
select pg_temp.login('b1');
select is(pg_temp.notice('bea2'), 24, 'the ones booked before the change keep theirs');
reset role;
update public.settings set value = '24' where key = 'personalized_notice_hours';
set local role authenticated;
select pg_temp.login('b3');
select is(pg_temp.notice('fer1'), 24, 'a shorter notice also helps the ones booked with 168');
reset role;
update public.settings set value = '168' where key = 'personalized_notice_hours';
set local role authenticated;
select is(pg_temp.notice('fer1'), 168, 'which kept the one of their booking');

-- ---------------------------------------------------------------------------
-- The academy cancels, and the credit travels to the next month once
-- ---------------------------------------------------------------------------

select pg_temp.login('aa');
select throws_ok($$select public.cancel_personalized_class(pg_temp.id('bea2'), ' ')$$, '23514', null, 'the admin needs a reason');
select throws_ok($$select public.book_personalized_class(diego, friday, '10:00') from fx$$, '42501', null, 'and to say for which athlete');
select is(pg_temp.status(public.cancel_personalized_class(pg_temp.id('bea2'), 'Entrenador enfermo')), 'saved', 'cancels with it');
select is(pg_temp.free(bea, month) || ' ' || pg_temp.free(bea, later), '2 1', 'the credit returns, and works the next month too') from fx;
select is(pg_temp.keep('bea3', public.book_personalized_class(diego, d.day, '09:00', bea)), 'saved', 'booked the next month')
from fx, lateral (select later + i as day from generate_series(7, 13) i where extract(isodow from later + i) = 5) d;
select is(pg_temp.free(bea, month) || ' ' || pg_temp.free(bea, later), '1 0', 'it is not in the first month any more: one credit, one class') from fx;
select is(pg_temp.status(public.move_personalized_class(pg_temp.id('bea3'), diego, friday, '11:00')), 'saved', 'moving it back a month') from fx;
select is(pg_temp.free(bea, month) || ' ' || pg_temp.free(bea, later), '1 1', 'uses first the credit that ends sooner') from fx;
select pg_temp.login('b1');
select results_eq(
  $$select c ->> 'cancelReason', (c ->> 'cancelledByAthlete')::boolean from jsonb_array_elements(public.personalized_agenda((select month from fx), (select later from fx))) c where c ->> 'id' = pg_temp.id('bea2')::text$$,
  $$values ('Entrenador enfermo', false)$$, 'the athlete reads why the academy cancelled');

-- ---------------------------------------------------------------------------
-- Attendance and reads of the coach
-- ---------------------------------------------------------------------------

select pg_temp.login('c2');
select is(jsonb_array_length(public.personalized_agenda(today, later + 31)), 4, 'a coach sees her classes, cancelled ones too') from fx;
select is((select count(*)::integer from public.personalized_classes), 4, 'also in the table');
select throws_ok($$select public.bookable_hours(bea) from fx$$, '42501', null, 'she does not book');
select throws_ok($$select public.cancel_personalized_class(pg_temp.id('bea3'), 'x')$$, '42501', null, 'nor cancels');
select is(pg_temp.status(public.mark_personalized_class(pg_temp.id('bea3'), 'present')), 'out_of_window', 'nor marks before the day');
select is(pg_temp.status(public.mark_personalized_class(pg_temp.id('bea2'), 'present')), 'cancelled', 'nor a cancelled class');
reset role;
insert into public.personalized_classes (id, athlete_id, coach_id, class_date, starts_at, ends_at)
select ('00000000-0000-0000-0000-00000000820' || n)::uuid, eva, diego, today - ago, '08:00', '09:00' from fx, (values (2, 1), (3, 10)) v (n, ago);
set local role authenticated;
select is(pg_temp.status(public.mark_personalized_class('00000000-0000-0000-0000-000000008202', 'absent')), 'saved', 'she marks who came');
select is(pg_temp.status(public.mark_personalized_class('00000000-0000-0000-0000-000000008202', 'present')), 'saved', 'and corrects it');
select is(pg_temp.status(public.mark_personalized_class('00000000-0000-0000-0000-000000008203', 'present')), 'out_of_window', 'only for some days');
select pg_temp.login('c1');
select throws_ok($$select public.mark_personalized_class('00000000-0000-0000-0000-000000008202', 'present')$$, '42501', null, 'not the classes of another coach');
select is((select count(*)::integer from public.personalized_classes), 0, 'which she does not even see');
select is(public.personalized_class('00000000-0000-0000-0000-000000008202'), null, 'nor opens');
select pg_temp.login('b2');
select throws_ok($$select public.mark_personalized_class('00000000-0000-0000-0000-000000008202', 'present')$$, '42501', null, 'an athlete does not mark');
select pg_temp.login('aa');
select is(pg_temp.status(public.mark_personalized_class('00000000-0000-0000-0000-000000008203', 'absent')), 'saved', 'the admin, any day');
select is(pg_temp.status(public.cancel_personalized_class('00000000-0000-0000-0000-000000008203', 'Error')), 'marked', 'a class with attendance is not cancelled');
select is(jsonb_array_length(public.personalized_agenda(today - 30, later + 31, eva)), 2, 'the admin can read one athlete') from fx;

-- ---------------------------------------------------------------------------
-- Counters
-- ---------------------------------------------------------------------------

select is(pg_temp.status(public.cancel_personalized_class(pg_temp.id('fer1'), 'Festivo')), 'saved', 'the academy returns a class of this month');
select is((public.bookable_hours(fer) ->> 'bookable')::integer, 1, 'one class to book, though it works in two months') from fx;
select results_eq(
  $$select a ->> 'name', (a ->> 'available')::integer from jsonb_array_elements(public.athletes_with_personalized_credits()) a where a ->> 'name' in ('Bea Uno', 'Eva Dos', 'Fer Tres')$$,
  $$values ('Bea Uno', 1), ('Eva Dos', 1), ('Fer Tres', 1)$$, 'the admin sees who can still book, and how many');
select pg_temp.login('b2');
select throws_ok($$select public.athletes_with_personalized_credits()$$, '42501', null, 'an athlete does not');
select throws_ok($$select public.personalized_summary(bea) from fx$$, '42501', null, 'nor the counters of another');
select ok((select s ->> 'month' = date_trunc('month', today)::date::text and (s ->> 'bookable')::integer = 1 from fx, public.personalized_summary() s), 'she has hers');

-- An athlete who is not active cannot be booked for.
reset role;
update public.profiles set status = 'inactive', status_reason_kind = 'injury' where id = '00000000-0000-0000-0000-0000000082b2';
set local role authenticated;
select pg_temp.login('aa');
select is(pg_temp.status(public.book_personalized_class(diego, friday, '08:00', eva)), 'unavailable', 'an inactive athlete books nothing') from fx;

select * from finish();
rollback;
