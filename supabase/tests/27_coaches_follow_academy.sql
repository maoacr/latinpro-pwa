-- ADR-0038, L81: a coach has the hours of the academy without anybody loading them, until the
-- admin gives her some of her own or takes her out of the personalized classes.
begin;
create extension if not exists pgtap with schema extensions;

select plan(39);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000087aa', 'flw-admin@test.local'),
  ('00000000-0000-0000-0000-0000000087c1', 'flw-coach@test.local'),
  ('00000000-0000-0000-0000-0000000087c2', 'flw-coach2@test.local'),
  ('00000000-0000-0000-0000-0000000087b1', 'flw-athlete@test.local');
insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number) values
  ('00000000-0000-0000-0000-0000000087aa', 'admin', 'flwadmin', 'Ada', 'Admin', 'CC', '870001'),
  ('00000000-0000-0000-0000-0000000087c1', 'coach', 'flwcoach', 'Carla', 'Coach', 'CC', '870002'),
  ('00000000-0000-0000-0000-0000000087c2', 'coach', 'flwcoach2', 'Diego', 'Castro', 'CC', '870003'),
  ('00000000-0000-0000-0000-0000000087b1', 'athlete', 'flwathlete', 'Bea', 'Uno', 'TI', '870004');

-- monday: in the next month, so its credits and its notice never depend on today.
create temp table fx as
select m.monday, date_trunc('month', m.monday)::date as month,
       '00000000-0000-0000-0000-0000000087c1'::uuid as carla,
       '00000000-0000-0000-0000-0000000087c2'::uuid as diego,
       '00000000-0000-0000-0000-0000000087b1'::uuid as bea
from (select (date_trunc('week', date_trunc('month', public.bogota_now()) + interval '1 month 13 days'))::date as monday) m;
grant select on fx to public;
insert into public.personalized_credit_entries (athlete_id, period, kind, quantity) select bea, month, 'purchased', 9 from fx;
insert into public.groups (id, name, discipline_id, levels, recreational, coach_id)
select '00000000-0000-0000-0000-000000008701', 'Nivel 3', d.id, '{3}'::smallint[], false, carla
from fx, public.disciplines d where d.name = 'Gimnasia artística';
insert into public.schedules (group_id, weekday, starts_at, ends_at) values ('00000000-0000-0000-0000-000000008701', 1, '16:00', '18:00');

create function pg_temp.hours(p_coach uuid, p_day integer) returns text language sql security definer as $$
  select coalesce(string_agg(to_char(lower(r), 'HH24:MI') || '-' || to_char(upper(r), 'HH24:MI'), ' ' order by r), '')
  from fx, unnest(public.day_hours(p_coach, monday + p_day)) r;
$$;
-- Hours in which Bea can book with a coach.
create function pg_temp.free(p_coach uuid, p_day integer) returns text language sql security definer as $$
  select coalesce(string_agg(to_char(s.starts, 'HH24'), ' ' order by s.starts), '')
  from fx, public.personalized_slots(bea, monday + p_day, monday + p_day, public.bogota_now()) s where s.coach_id = p_coach;
$$;
create function pg_temp.asks(p jsonb) returns text language sql as $$
  select concat_ws(' ', p ->> 'status', (select string_agg(c ->> 'startsAt', ', ') from jsonb_array_elements(coalesce(p -> 'classes', '[]')) c));
$$;
create function pg_temp.book(p_coach uuid, p_day integer, p_hour time) returns uuid language sql as $$
  select (public.book_personalized_class(p_coach, monday + p_day, p_hour, bea) #>> '{class,id}')::uuid from fx;
$$;
create function pg_temp.class(p_id uuid) returns text language sql security definer as $$
  select concat_ws(' ', c.status, c.cancel_reason, case when c.coach_id is null then 'sin entrenador' end) from public.personalized_classes c where c.id = p_id;
$$;

-- ---------------------------------------------------------------------------
-- Schema
-- ---------------------------------------------------------------------------

select ok((select relrowsecurity from pg_class where oid = 'public.coaches_without_personalized'::regclass), 'row level security is on');
select ok(not has_table_privilege('authenticated', 'public.coaches_without_personalized', 'insert, update, delete'), 'only the function writes');
select ok(not has_table_privilege('anon', 'public.coaches_without_personalized', 'select'), 'and nobody reads it without signing in');

-- ---------------------------------------------------------------------------
-- From the first day
-- ---------------------------------------------------------------------------

select is((select count(*)::integer from public.weekly_hours w, fx where w.coach_id = carla), 0, 'nobody loads her hours');
select is(pg_temp.hours(carla, 0), '08:00-12:00 14:00-20:00', 'a new coach has the hours of the academy') from fx;
select is(pg_temp.free(carla, 0), '08 09 10 11 14 15 18 19', 'by the hour, without the one of her group') from fx;
select is(pg_temp.free(diego, 0), '08 09 10 11 14 15 16 17 18 19', 'which only takes hers') from fx;

-- ---------------------------------------------------------------------------
-- What the academy changes, she has at once
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000087aa","role":"authenticated"}';

select is(public.save_hours_exception(null, 'closed', monday + 1, monday + 1, null, null, 'Festivo') ->> 'status', 'saved', 'the academy closes a day') from fx;
select is(pg_temp.free(carla, 1) || pg_temp.free(diego, 1), '', 'and nobody has hours that day') from fx;
select is(public.save_hours_exception(null, 'closed', monday + 2, monday + 2, '08:00', '12:00', 'Aseo') ->> 'status', 'saved', 'or only some hours') from fx;
select is(pg_temp.hours(carla, 2), '14:00-20:00', 'and she keeps the others') from fx;
select is(public.save_hours_exception(null, 'open', monday + 3, monday + 3, '20:00', '21:00') ->> 'status', 'saved', 'or opens an extra one') from fx;
select is(pg_temp.free(diego, 3), '08 09 10 11 14 15 16 17 18 19 20', 'which she can give too') from fx;
create temp table week as
select jsonb_agg(jsonb_build_object('weekday', d, 'starts_at', '09:00', 'ends_at', '18:00')) as hours from generate_series(1, 6) d;
grant select on week to public;
select is(public.save_weekly_hours(null, hours) ->> 'status', 'saved', 'the usual week of the academy changes') from week;
select is(pg_temp.hours(carla, 0), '09:00-18:00', 'and hers with it') from fx;
select is(pg_temp.hours(carla, 6), '', 'also the days it does not open') from fx;

-- A date of her own only takes hours from her.
select is(public.save_hours_exception(carla, 'closed', monday + 4, monday + 4, '09:00', '12:00') ->> 'status', 'saved', 'she cannot one morning') from fx;
select is(pg_temp.hours(carla, 4), '12:00-18:00', 'and follows the academy the rest of the day') from fx;
select is(pg_temp.hours(diego, 4), '09:00-18:00', 'the others are not touched') from fx;

-- ---------------------------------------------------------------------------
-- Hours of her own
-- ---------------------------------------------------------------------------

create temp table k as select pg_temp.book(carla, 0, '09:00') as one, pg_temp.book(carla, 0, '14:00') as two from fx;
grant all on k to public;
select is(num_nulls(one, two), 0, 'an athlete books with her') from k;
select is(
  pg_temp.asks(public.save_weekly_hours(carla, '[{"weekday":1,"starts_at":"14:00","ends_at":"20:00"}]')), 'confirm 09:00',
  'giving her fewer hours than the academy asks for what is lost'
) from fx;
select is(pg_temp.hours(carla, 0), '09:00-18:00', 'and nothing changed') from fx;
select is(
  pg_temp.asks(public.save_weekly_hours(carla, '[{"weekday":1,"starts_at":"14:00","ends_at":"20:00"}]', array[one])), 'saved', 'confirmed, she has her own'
) from fx, k;
select is(pg_temp.class(one) || ' / ' || pg_temp.class(two), 'scheduled sin entrenador / scheduled', 'only the class outside them waits for another coach (L109)') from k;
select is(pg_temp.hours(carla, 2), '', 'a day without hours of hers has none') from fx;
select is(pg_temp.free(carla, 0), '15', 'and still only while the academy opens') from fx;
select is(pg_temp.hours(diego, 0), '09:00-18:00', 'the others keep following the academy') from fx;

-- ---------------------------------------------------------------------------
-- No personalized classes, and back
-- ---------------------------------------------------------------------------

select is(pg_temp.asks(public.save_weekly_hours(carla, '[]')), 'confirm 14:00', 'taking her out asks too') from fx;
select is((select count(*)::integer from public.coaches_without_personalized), 0, 'and undoes it until it is confirmed');
select is(pg_temp.asks(public.save_weekly_hours(carla, '[]', array[two])), 'saved', 'confirmed, she takes none') from fx, k;
select is(pg_temp.hours(carla, 0) || pg_temp.free(carla, 0), '', 'and is not offered') from fx;
select is(pg_temp.asks(public.save_weekly_hours(carla, '[]')), 'saved', 'saying it twice changes nothing') from fx;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000087c1","role":"authenticated"}';
select isnt_empty('select 1 from public.coaches_without_personalized', 'she reads it');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000087c2","role":"authenticated"}';
select is_empty('select 1 from public.coaches_without_personalized', 'another coach does not');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000087aa","role":"authenticated"}';

select is(pg_temp.asks(public.save_weekly_hours(carla, null)), 'saved', 'she follows the academy again') from fx;
select is(pg_temp.hours(carla, 0) || ' / ' || pg_temp.hours(carla, 4), '09:00-18:00 / 12:00-18:00', 'with the dates of her own she had') from fx;
select is((select count(*)::integer from public.weekly_hours w, fx where w.coach_id = carla), 0, 'and nothing copied');
select throws_ok($$select public.save_weekly_hours(null, null)$$, '23514', null, 'the academy follows nobody');
reset role;
select isnt_empty(
  $$select 1 from public.audit_log l, fx where l.entity = 'coaches_without_personalized' and l.entity_id = carla::text and l.action = 'delete'$$,
  'the audit keeps every change'
);

select * from finish();
rollback;
