-- ADR-0038, L74, L75: a change of the admin that takes a booked class away asks first, and
-- then cancels it and returns its credit. Since L109, what only takes its coach away leaves it booked,
-- waiting for another one.
begin;
create extension if not exists pgtap with schema extensions;

select plan(38);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000083aa', 'chg-admin@test.local'),
  ('00000000-0000-0000-0000-0000000083c1', 'chg-coach@test.local'),
  ('00000000-0000-0000-0000-0000000083c2', 'chg-coach2@test.local'),
  ('00000000-0000-0000-0000-0000000083b1', 'chg-athlete1@test.local'),
  ('00000000-0000-0000-0000-0000000083b2', 'chg-athlete2@test.local');
insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number) values
  ('00000000-0000-0000-0000-0000000083aa', 'admin', 'chgadmin', 'Ada', 'Admin', 'CC', '830001'),
  ('00000000-0000-0000-0000-0000000083c1', 'coach', 'chgcoach', 'Carla', 'Coach', 'CC', '830002'),
  ('00000000-0000-0000-0000-0000000083c2', 'coach', 'chgcoach2', 'Diego', 'Castro', 'CC', '830003'),
  ('00000000-0000-0000-0000-0000000083b1', 'athlete', 'chgathlete1', 'Bea', 'Uno', 'TI', '830004'),
  ('00000000-0000-0000-0000-0000000083b2', 'athlete', 'chgathlete2', 'Eva', 'Dos', 'TI', '830005');

create temp table fx as
select m.monday, date_trunc('month', m.monday)::date as month,
       (select id from public.disciplines where name = 'Gimnasia artística') as gym,
       '00000000-0000-0000-0000-000000008301'::uuid as team,
       '00000000-0000-0000-0000-0000000083c1'::uuid as carla,
       '00000000-0000-0000-0000-0000000083c2'::uuid as diego,
       '00000000-0000-0000-0000-0000000083b1'::uuid as bea,
       '00000000-0000-0000-0000-0000000083b2'::uuid as eva
from (select (date_trunc('week', date_trunc('month', public.bogota_now()) + interval '1 month 13 days'))::date as monday) m;
grant select on fx to public;

insert into public.weekly_hours (coach_id, weekday, starts_at, ends_at)
select coach, day, h.s, h.e from fx, unnest(array[carla, diego]) coach, generate_series(1, 7) day, (values (time '08:00', time '12:00'), ('14:00', '20:00')) h (s, e);
insert into public.groups (id, name, discipline_id, levels, recreational, coach_id)
select team, 'Nivel 2', gym, '{2}'::smallint[], false, diego from fx;
insert into public.schedules (group_id, weekday, starts_at, ends_at) select team, 3, '16:00', '18:00' from fx;
insert into public.enrollments (athlete_id, discipline_id, modality, level) select bea, gym, 'competitive', 2 from fx;
insert into public.athlete_group_memberships (athlete_id, group_id, from_date) select bea, team, public.bogota_date(now()) from fx;
insert into public.personalized_credit_entries (athlete_id, period, kind, quantity)
select bea, month, 'purchased'::public.credit_entry_kind, 9 from fx union all select eva, month, 'purchased', 9 from fx;

create function pg_temp.book(p_athlete uuid, p_coach uuid, p_day integer, p_hour time) returns uuid language sql as $$
  select (public.book_personalized_class(p_coach, monday + p_day, p_hour, p_athlete) #>> '{class,id}')::uuid from fx;
$$;
-- "status names" of an answer.
create function pg_temp.asks(p jsonb) returns text language sql as $$
  select concat_ws(' ', p ->> 'status', (select string_agg((c ->> 'athleteName') || ' ' || (c ->> 'startsAt'), ', ') from jsonb_array_elements(coalesce(p -> 'classes', '[]')) c));
$$;
create function pg_temp.class(p_id uuid) returns text language sql security definer as $$
  select concat_ws(' ', c.status, c.cancel_reason, case when c.coach_id is null then 'sin entrenador' end) from public.personalized_classes c where c.id = p_id;
$$;
create function pg_temp.free(p_athlete uuid) returns integer language sql security definer as $$
  select public.personalized_available(p_athlete, month) from fx;
$$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000083aa","role":"authenticated"}';

-- ---------------------------------------------------------------------------
-- Closing the academy
-- ---------------------------------------------------------------------------

create temp table k as select pg_temp.book(bea, carla, 0, '09:00') as one, pg_temp.book(eva, carla, 0, '15:00') as two from fx;
select is(
  pg_temp.asks(public.save_hours_exception(null, 'closed', monday, monday, '08:00', '12:00', 'Aseo')),
  'confirm Bea Uno 09:00', 'closing some hours shows the classes in them, and only those'
) from fx;
select is(pg_temp.class(one), 'scheduled', 'nothing changed') from k;
select is(
  pg_temp.asks(public.save_hours_exception(null, 'closed', monday, monday, null, null, 'Festivo', null, array[one])),
  'confirm Bea Uno 09:00, Eva Dos 15:00', 'a class that was not in the confirmed list is asked again'
) from fx, k;
select is(
  pg_temp.asks(public.save_hours_exception(null, 'closed', monday, monday, null, null, 'Festivo', null, array[one, two])), 'saved', 'confirmed, it closes'
) from fx, k;
select is(pg_temp.class(one) || ' / ' || pg_temp.class(two),
  'cancelled La academia cierra: Festivo / cancelled La academia cierra: Festivo', 'and cancels them with the reason') from k;
select is(pg_temp.free(bea) || ' ' || pg_temp.free(eva), '9 9', 'each one gets her credit back') from fx;
select is(pg_temp.book(bea, carla, 0, '09:00'), null, 'nobody books there any more') from fx;
select is(
  public.delete_hours_exception((select id from public.hours_exceptions)) ->> 'status', 'saved', 'the closure is taken back'
);
select is(pg_temp.class(one), 'cancelled La academia cierra: Festivo', 'without bringing the cancelled classes back') from k;

-- ---------------------------------------------------------------------------
-- Weekly hours of the academy and of a coach
-- ---------------------------------------------------------------------------

update k set one = pg_temp.book(bea, carla, 1, '19:00'), two = pg_temp.book(eva, diego, 1, '19:00') from fx;
select is(
  pg_temp.asks(public.save_weekly_hours(null, (select jsonb_agg(jsonb_build_object('weekday', d, 'starts_at', '08:00', 'ends_at', '19:00')) from generate_series(1, 7) d))),
  'confirm Bea Uno 19:00, Eva Dos 19:00', 'closing earlier every week asks'
);
select is(
  pg_temp.asks(public.save_weekly_hours(carla, '[{"weekday":2,"starts_at":"14:00","ends_at":"19:30"}]')),
  'confirm Bea Uno 19:00', 'a coach who works less asks only for hers'
) from fx;
select is(
  pg_temp.asks(public.save_weekly_hours(carla, '[{"weekday":2,"starts_at":"14:00","ends_at":"19:30"}]', array[one])), 'saved', 'and is saved'
) from fx, k;
select is(pg_temp.class(one), 'scheduled sin entrenador', 'her class waits for another coach') from k;
select is(pg_temp.class(two), 'scheduled', 'the other coach keeps his') from k;
select is(pg_temp.asks(public.save_weekly_hours(carla,
  (select jsonb_agg(jsonb_build_object('weekday', d, 'starts_at', '14:00', 'ends_at', '20:00')) from generate_series(1, 7) d))), 'saved', 'working more asks nothing') from fx;

-- ---------------------------------------------------------------------------
-- A date of a coach
-- ---------------------------------------------------------------------------

update k set one = pg_temp.book(eva, carla, 4, '15:00') from fx;
select is(
  pg_temp.asks(public.save_hours_exception(carla, 'closed', monday + 4, monday + 4, p_reason => 'Cita médica')), 'confirm Eva Dos 15:00', 'a coach who cannot come asks'
) from fx;
select is(
  pg_temp.asks(public.save_hours_exception(carla, 'closed', monday + 4, monday + 4, p_reason => 'Cita médica', p_confirmed => array[one])), 'saved', 'and is saved'
) from fx, k;
select is(pg_temp.class(one), 'scheduled sin entrenador', 'and her class goes on without her') from k;

-- Extra hours: taking them back takes the class booked in them.
select is(pg_temp.asks(public.save_hours_exception(carla, 'open', monday + 5, monday + 5, '08:00', '12:00')), 'saved', 'extra hours') from fx;
update k set one = pg_temp.book(eva, carla, 5, '10:00') from fx;
select ok(one is not null, 'can be booked') from k;
select is(pg_temp.asks(public.delete_hours_exception((select id from public.hours_exceptions where kind = 'open'))), 'confirm Eva Dos 10:00', 'taking them back asks');
select is(pg_temp.asks(public.delete_hours_exception((select id from public.hours_exceptions where kind = 'open'), array[one])), 'saved', 'and saves') from k;
select is(pg_temp.class(one), 'scheduled sin entrenador', 'the class in them loses its coach') from k;

-- ---------------------------------------------------------------------------
-- A group moved onto a booked hour
-- ---------------------------------------------------------------------------

update k set one = pg_temp.book(eva, diego, 3, '16:00'), two = pg_temp.book(bea, carla, 3, '17:00') from fx;
create function pg_temp.move_group(p_confirmed uuid[] default null) returns jsonb language sql as $$
  select public.save_group('Nivel 2', gym, diego, '[{"weekday":4,"starts_at":"16:00","ends_at":"18:00"}]', '{2}', false, team, p_confirmed) from fx;
$$;
select is(pg_temp.asks(pg_temp.move_group()), 'confirm Eva Dos 16:00, Bea Uno 17:00', 'asks for the classes of its coach and of its athletes');
select is((select weekday::integer from public.schedules, fx where group_id = team), 3, 'the group has not moved');
select is(pg_temp.asks(pg_temp.move_group(array[one, two])), 'saved', 'confirmed, it moves') from k;
select is((select weekday::integer from public.schedules, fx where group_id = team), 4, 'to its new day');
select is(pg_temp.class(one), 'scheduled sin entrenador', 'the class of its coach waits for another one') from k;
select is(pg_temp.class(two), 'cancelled A esa hora hay una clase de grupo', 'and the one of its athlete, who trains then, is cancelled') from k;

-- ---------------------------------------------------------------------------
-- A make-up over a booked hour
-- ---------------------------------------------------------------------------

update k set one = pg_temp.book(eva, diego, 1, '10:00') from fx;
select is(public.cancel_group_class(team, monday + 3, '16:00', 'Lluvia', true) ->> 'status', 'saved', 'a group class is cancelled') from fx;
create function pg_temp.makeup(p_confirmed uuid[] default null) returns jsonb language sql as $$
  select public.schedule_makeup((public.group_class_changes(monday) #>> '{0,id}')::uuid, true, monday + 1, '09:00', p_confirmed) from fx;
$$;
select is(pg_temp.asks(pg_temp.makeup()), 'confirm Eva Dos 10:00', 'its make-up over a booked hour asks');
select is(public.group_class_changes(monday) #>> '{0,makeupDate}', null, 'and is not set yet') from fx;
select is(pg_temp.asks(pg_temp.makeup(array[one])), 'saved', 'confirmed, it is') from k;
select is(pg_temp.class(one), 'scheduled sin entrenador', 'and takes the coach of that hour') from k;

-- ---------------------------------------------------------------------------
-- Accounts
-- ---------------------------------------------------------------------------

update k set one = pg_temp.book(eva, diego, 2, '09:00'), two = pg_temp.book(bea, diego, 2, '10:00') from fx;
reset role;
update public.profiles set status = 'inactive', status_reason_kind = 'injury' where id = '00000000-0000-0000-0000-0000000083b2';
select is(pg_temp.class(one), 'cancelled La cuenta dejó de estar activa', 'an athlete who leaves frees her hours') from k;
select is(pg_temp.class(two), 'scheduled', 'and only hers') from k;
update public.profiles set status = 'inactive', status_reason_kind = 'other', status_reason = 'Prueba' where id = '00000000-0000-0000-0000-0000000083c2';
select is(pg_temp.class(two), 'scheduled sin entrenador', 'a coach who leaves does not take the class with her') from k;
select is(pg_temp.free(bea), 7, 'so the athlete still uses her two credits') from fx;

select * from finish();
rollback;
