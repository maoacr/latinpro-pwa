-- ADR-0010, ADR-0036, ADR-0038, L80: a coach leaves with a reason, her groups change hands,
-- her booked classes are confirmed first; only an account without history is deleted.
begin;
create extension if not exists pgtap with schema extensions;

select plan(46);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000096aa', 'rmc-admin@test.local'),
  ('00000000-0000-0000-0000-0000000096c1', 'rmc-coach@test.local'),
  ('00000000-0000-0000-0000-0000000096c2', 'rmc-coach2@test.local'),
  ('00000000-0000-0000-0000-0000000096c3', 'rmc-coach3@test.local'),
  ('00000000-0000-0000-0000-0000000096b1', 'rmc-athlete1@test.local'),
  ('00000000-0000-0000-0000-0000000096b2', 'rmc-athlete2@test.local');
insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number) values
  ('00000000-0000-0000-0000-0000000096aa', 'admin', 'rmcadmin', 'Ada', 'Admin', 'CC', '960001'),
  ('00000000-0000-0000-0000-0000000096c1', 'coach', 'rmccoach', 'Carla', 'Coach', 'CC', '960002'),
  ('00000000-0000-0000-0000-0000000096c2', 'coach', 'rmccoach2', 'Diego', 'Castro', 'CC', '960003'),
  ('00000000-0000-0000-0000-0000000096c3', 'coach', 'rmccoach3', 'Prueba', 'Avisos', 'CC', '960004'),
  ('00000000-0000-0000-0000-0000000096b1', 'athlete', 'rmcathlete1', 'Bea', 'Uno', 'TI', '960005'),
  ('00000000-0000-0000-0000-0000000096b2', 'athlete', 'rmcathlete2', 'Eva', 'Dos', 'TI', '960006');

create temp table fx as
select m.monday, date_trunc('month', m.monday)::date as month,
       (select id from public.disciplines where name = 'Gimnasia artística') as gym,
       '00000000-0000-0000-0000-000000009601'::uuid as team,
       '00000000-0000-0000-0000-000000009602'::uuid as test_team,
       '00000000-0000-0000-0000-0000000096c1'::uuid as carla,
       '00000000-0000-0000-0000-0000000096c2'::uuid as diego,
       '00000000-0000-0000-0000-0000000096c3'::uuid as prueba,
       '00000000-0000-0000-0000-0000000096b1'::uuid as bea,
       '00000000-0000-0000-0000-0000000096b2'::uuid as eva
from (select (date_trunc('week', date_trunc('month', public.bogota_now()) + interval '1 month 13 days'))::date as monday) m;
grant select on fx to public;

insert into public.weekly_hours (coach_id, weekday, starts_at, ends_at)
select coach, day, h.s, h.e from fx, unnest(array[carla, diego, prueba]) coach, generate_series(1, 7) day, (values (time '08:00', time '12:00'), ('14:00', '20:00')) h (s, e);
insert into public.groups (id, name, discipline_id, levels, recreational, coach_id)
select team, 'Nivel 2', gym, '{2}'::smallint[], false, carla from fx union all select test_team, 'Prueba', gym, '{5}'::smallint[], false, prueba from fx;
insert into public.schedules (group_id, weekday, starts_at, ends_at)
select team, 3, time '16:00', time '18:00' from fx union all select test_team, 6, '08:00', '09:00' from fx;
insert into public.enrollments (athlete_id, discipline_id, modality, level) select bea, gym, 'competitive', 2 from fx;
insert into public.athlete_group_memberships (athlete_id, group_id, from_date) select bea, team, public.bogota_date(now()) from fx;
insert into public.personalized_credit_entries (athlete_id, period, kind, quantity)
select bea, month, 'purchased'::public.credit_entry_kind, 9 from fx union all select eva, month, 'purchased', 9 from fx;

create function pg_temp.book(p_athlete uuid, p_coach uuid, p_day integer, p_hour time) returns uuid language sql as $$
  select (public.book_personalized_class(p_coach, monday + p_day, p_hour, p_athlete) #>> '{class,id}')::uuid from fx;
$$;
create function pg_temp.asks(p jsonb) returns text language sql as $$
  select concat_ws(' ', p ->> 'status', (select string_agg((c ->> 'athleteName') || ' ' || (c ->> 'startsAt'), ', ') from jsonb_array_elements(coalesce(p -> 'classes', '[]')) c));
$$;
create function pg_temp.class(p_id uuid) returns text language sql security definer as $$
  select concat_ws(' ', c.status, c.cancel_reason) from public.personalized_classes c where c.id = p_id;
$$;
create function pg_temp.free(p_athlete uuid) returns integer language sql security definer as $$
  select public.personalized_available(p_athlete, month) from fx;
$$;
create function pg_temp.person(p_id uuid) returns text language sql security definer as $$
  select concat_ws(' ', p.status, p.status_reason_kind, p.status_reason) from public.profiles p where p.id = p_id;
$$;
create function pg_temp.coach_of(p_group uuid) returns uuid language sql security definer as $$
  select g.coach_id from public.groups g where g.id = p_group;
$$;
create function pg_temp.told(p_person uuid, p_class uuid) returns integer language sql security definer as $$
  select count(*)::integer from public.notices n
  where n.profile_id = p_person and n.kind = 'personalized_coach' and n.data -> 'coachName' = 'null' and n.data ->> 'classId' = p_class::text;
$$;
create function pg_temp.with_coach(p_class uuid) returns boolean language sql security definer as $$
  select c.coach_id is not null from public.personalized_classes c where c.id = p_class;
$$;
create function pg_temp.actions(p_id uuid) returns text language sql security definer as $$
  select string_agg(l.action, ' ' order by l.id) from public.audit_log l where l.entity = 'profiles' and l.entity_id = p_id::text;
$$;
create function pg_temp.devices(p_id uuid) returns integer language sql security definer as $$
  select count(*)::integer from public.push_subscriptions s where s.profile_id = p_id;
$$;
create function pg_temp.to_diego(p_confirmed uuid[] default null, p_kind public.status_reason_kind default 'city_change', p_text text default null)
returns jsonb language sql as $$
  select public.retire_coach(carla, p_kind, p_text, jsonb_build_array(jsonb_build_object('group_id', team, 'coach_id', diego)), p_confirmed) from fx;
$$;

insert into public.push_subscriptions (profile_id, endpoint, p256dh, auth)
select carla, 'https://push.test/carla', 'k', 'a' from fx;

-- ---------------------------------------------------------------------------
-- Only the admin
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000096c2","role":"authenticated"}';
select throws_ok('select public.retire_coach(carla, ''injury'') from fx', '42501', null, 'a coach retires nobody');
select throws_ok('select public.reactivate_coach(carla) from fx', '42501', null, 'nor brings anybody back');
select throws_ok('select public.coach_deletion_block(prueba) from fx', '42501', null, 'nor asks about anybody');
select throws_ok('select public.delete_coach(prueba) from fx', '42501', null, 'nor deletes anybody');
set local role anon;
select throws_ok('select public.delete_coach(null)', '42501', null, 'nobody signed out can call it');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000096aa","role":"authenticated"}';

-- ---------------------------------------------------------------------------
-- Dar de baja
-- ---------------------------------------------------------------------------

create temp table k as
select pg_temp.book(eva, carla, 0, '09:00') as hers, pg_temp.book(eva, diego, 2, '16:00') as taken, pg_temp.book(eva, diego, 1, '10:00') as other from fx;
select ok(hers is not null and taken is not null and other is not null, 'three classes are booked') from k;

select throws_ok('select pg_temp.to_diego(null, null)', '23514', null, 'a reason is required (L56)');
select throws_ok('select pg_temp.to_diego(null, ''other'', '' '')', '23514', null, '"Otro" needs its text');
select throws_ok('select pg_temp.to_diego(null, ''other'', repeat(''x'', 301))', '23514', null, 'of up to 300 characters');
select throws_ok('select public.retire_coach(carla, ''injury'', null, ''{}'') from fx', '23514', null, 'the groups are a list');
select is(public.retire_coach(eva, 'injury') ->> 'status', 'not_found', 'an athlete is not a coach') from fx;

select is(public.retire_coach(carla, 'injury') ->> 'status', 'groups', 'a group cannot be left without a coach') from fx;
select is(
  public.retire_coach(carla, 'injury', null, jsonb_build_array(jsonb_build_object('group_id', team, 'coach_id', carla))) ->> 'status',
  'groups', 'nor stay with her'
) from fx;
select is(
  public.retire_coach(carla, 'injury', null, jsonb_build_array(jsonb_build_object('group_id', team, 'coach_id', eva))) ->> 'status',
  'groups', 'nor go to someone who is not a coach'
) from fx;

select is(pg_temp.asks(pg_temp.to_diego()), 'confirm Eva Dos 09:00, Eva Dos 16:00',
  'asks for her classes, and for the ones the new coach has at the hours of the group');
select is(pg_temp.person(carla) || ' ' || (pg_temp.coach_of(team) = carla), 'active true', 'nothing changed yet') from fx;
select is(pg_temp.asks(pg_temp.to_diego(array[hers])), 'confirm Eva Dos 09:00, Eva Dos 16:00', 'a class that was not seen is asked again') from k;
select is(pg_temp.asks(pg_temp.to_diego(array[hers, taken], 'other', '  Se fue a otro club ')), 'saved', 'confirmed, she leaves') from k;

select is(pg_temp.person(carla), 'retired other Se fue a otro club', 'with her reason') from fx;
select is(pg_temp.coach_of(team), diego, 'her group has its new coach') from fx;
select is(pg_temp.class(hers), 'scheduled', 'her class is still booked') from k;
select is(pg_temp.class(taken), 'scheduled', 'and the one at the hour of the group') from k;
select is(pg_temp.class(other), 'scheduled', 'the rest stay') from k;
select is(pg_temp.with_coach(hers) || ' ' || pg_temp.with_coach(taken) || ' ' || pg_temp.with_coach(other), 'false false true',
  'the first two wait for another coach (L109)') from k;
select is(pg_temp.free(eva), 6, 'so the athlete still uses her credits') from fx;
select is(pg_temp.told(eva, hers) || ' ' || pg_temp.told(eva, taken), '1 1', 'and is told of both (ADR-0039)') from fx, k;
select is(pg_temp.devices(carla), 0, 'her phone receives nothing more') from fx;
select is(pg_temp.actions(carla), 'coach.retired', 'it is audited') from fx;
select is(pg_temp.asks(pg_temp.to_diego()), 'conflict', 'she cannot leave twice');
select is(pg_temp.book(eva, carla, 0, '09:00'), null, 'nobody books with her any more') from fx;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000096c1","role":"authenticated"}';
select is(public.current_app_role(), null, 'and she reads nothing');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000096aa","role":"authenticated"}';

-- ---------------------------------------------------------------------------
-- Reactivar
-- ---------------------------------------------------------------------------

select is(public.reactivate_coach(eva) ->> 'status', 'not_found', 'only a coach') from fx;
select is(public.reactivate_coach(carla) ->> 'status', 'saved', 'she comes back') from fx;
select is(pg_temp.person(carla), 'active', 'without the old reason') from fx;
select is(public.reactivate_coach(carla) ->> 'status', 'conflict', 'once') from fx;
select is(pg_temp.coach_of(team), diego, 'her old group stays where it is') from fx;
select ok(pg_temp.book(eva, carla, 0, '10:00') is not null, 'and athletes can book with her again: she kept her hours') from fx;
select is(pg_temp.actions(carla), 'coach.retired coach.reactivated', 'also audited') from fx;

-- ---------------------------------------------------------------------------
-- Eliminar
-- ---------------------------------------------------------------------------

select is(public.coach_deletion_block(carla), 'history', 'a coach with classes has history') from fx;
select is(public.delete_coach(carla) ->> 'status', 'history', 'and is not deleted') from fx;
select is(public.delete_coach(prueba) ->> 'status', 'groups', 'one with groups, not yet') from fx;
select is(public.delete_coach(bea) ->> 'status', 'not_found', 'an athlete is never deleted here') from fx;

reset role;
-- Marked by her and corrected by the admin: only the audit remembers.
insert into public.audit_log (actor_id, action, entity, entity_id) select prueba, 'insert', 'attendance', 'x' from fx;
delete from public.groups where id = (select test_team from fx);
set local role authenticated;
select is(public.coach_deletion_block(prueba), 'history', 'a mark corrected later is still history') from fx;

reset role;
alter table public.audit_log disable trigger audit_log_no_update_delete;
delete from public.audit_log where entity_id = 'x';
alter table public.audit_log enable trigger audit_log_no_update_delete;
insert into public.personal_data (profile_id) select prueba from fx;
set local role authenticated;
select is(public.delete_coach(prueba) ->> 'status', 'deleted', 'without groups or history, she is deleted') from fx;
reset role;
select is(
  (select count(*) from auth.users u, fx where u.id = prueba) + (select count(*) from public.profiles p, fx where p.id = prueba)
  + (select count(*) from public.weekly_hours w, fx where w.coach_id = prueba) + (select count(*) from public.personal_data d, fx where d.profile_id = prueba),
  0::bigint, 'with her sign-in, her data and her hours'
);
select is(
  (select l.action || ' ' || (l.details ->> 'username') || ' ' || (l.actor_id = '00000000-0000-0000-0000-0000000096aa') from public.audit_log l, fx where l.entity_id = prueba::text),
  'coach.deleted rmccoach3 true', 'the audit keeps who she was and who did it'
);

select * from finish();
rollback;
