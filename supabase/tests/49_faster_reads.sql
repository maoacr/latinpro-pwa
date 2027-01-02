-- Reads rewritten to answer sooner (L106): the rules of each one are in 18, 22 and 23. Here, who is
-- in the attendance board of a day, which no longer looks at every athlete, and that the functions
-- keep who may call them and how they run.
begin;
create extension if not exists pgtap with schema extensions;

select plan(11);

create function pg_temp.id(p text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000049' || p)::uuid;
$$;
create function pg_temp.today() returns date language sql as $$ select public.bogota_date(now()); $$;

insert into auth.users (id, email)
select pg_temp.id(v), 'fast-' || v || '@test.local' from unnest(array['aa', 'c1', 'c2', 'b1', 'b2', 'b3', 'b4', 'b5']) v;
insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number)
select pg_temp.id(v.id), v.role::public.app_role, 'fast' || v.id, v.name, 'Uno', 'CC', '49000' || v.n
from (values ('aa', 'admin', 'Ada', 1), ('c1', 'coach', 'Carla', 2), ('c2', 'coach', 'Diego', 3), ('b1', 'athlete', 'Ana', 4),
  ('b2', 'athlete', 'Bea', 5), ('b3', 'athlete', 'Cam', 6), ('b4', 'athlete', 'Dua', 7), ('b5', 'athlete', 'Eva', 8)) v (id, role, name, n);
insert into public.groups (id, name, discipline_id, levels, recreational, coach_id)
select pg_temp.id(v.id), v.name, d.id, '{2}'::smallint[], false, pg_temp.id(v.coach)
from public.disciplines d, (values ('d1', 'Rápidas', 'c1'), ('d2', 'Otras', 'c2')) v (id, name, coach)
where d.name = 'Gimnasia artística';
insert into public.schedules (group_id, weekday, starts_at, ends_at, created_at)
select pg_temp.id(g), day, '16:00', '18:00', now() - interval '40 days'
from unnest(array['d1', 'd2']) g, generate_series(1, 7) day;

-- Ana stays. Bea's last day is the day before yesterday. Cam starts yesterday. Dua was never in the
-- group but has a mark. Eva is in the other group.
insert into public.athlete_group_memberships (athlete_id, group_id, from_date, to_date) values
  (pg_temp.id('b1'), pg_temp.id('d1'), pg_temp.today() - 40, null),
  (pg_temp.id('b2'), pg_temp.id('d1'), pg_temp.today() - 40, pg_temp.today() - 2),
  (pg_temp.id('b3'), pg_temp.id('d1'), pg_temp.today() - 1, null),
  (pg_temp.id('b5'), pg_temp.id('d2'), pg_temp.today() - 40, null);
insert into public.attendance (id, mark_id, athlete_id, group_id, group_name, class_date, starts_at, ends_at, status, marked_at, marked_by)
select gen_random_uuid(), gen_random_uuid(), pg_temp.id(v.who), pg_temp.id('d1'), 'Rápidas', pg_temp.today() - v.ago, '16:00', '18:00', 'present', now(), pg_temp.id('c1')
from (values ('b4', 1), ('b1', 2)) v (who, ago);

create function pg_temp.names(p_ago integer, p_group text default 'd1') returns text language sql as $$
  select string_agg(concat_ws(' ', a ->> 'name', a ->> 'status'), ', ')
  from jsonb_array_elements(public.attendance_board(pg_temp.today() - p_ago, pg_temp.today() - p_ago)) c,
       jsonb_array_elements(c -> 'athletes') a
  where c ->> 'groupId' = pg_temp.id(p_group)::text;
$$;
create function pg_temp.login(p text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(p), 'role', 'authenticated')::text, true);
$$;

select pg_temp.login('aa');
select is(pg_temp.names(2), 'Ana Uno present, Bea Uno', 'her last day in the group counts, and a mark is not repeated');
select is(pg_temp.names(1), 'Ana Uno, Cam Uno, Dua Uno present', 'who starts, and who has a mark without being in the group');
select is(pg_temp.names(1, 'd2'), 'Eva Uno', 'each group has its own');
update public.profiles set status = 'inactive', status_reason_kind = 'injury', status_reason = null
where id in (pg_temp.id('b1'), pg_temp.id('b3'));
select is(pg_temp.names(1), 'Dua Uno present', 'without a mark, somebody inactive does not show');
select is(pg_temp.names(2), 'Ana Uno present, Bea Uno', 'with one, she does');
select pg_temp.login('c2');
select is(pg_temp.names(1), null, 'a coach reads only the groups of that coach');

select is(
  (select string_agg(format('%s definer=%s %s %s', proname, prosecdef, provolatile, proconfig), '; ' order by proname) from pg_proc
   where pronamespace = 'public'::regnamespace and proname in ('attendance_board', 'day_hours', 'personalized_credit_balance')),
  'attendance_board definer=t s {"search_path=\"\""}; day_hours definer=f s {"search_path=\"\""}; '
  || 'personalized_credit_balance definer=f s {"search_path=\"\""}',
  'they run as before: the board with its own checks, the others with the ones of who asks'
);
select ok(not has_function_privilege('anon', 'public.attendance_board(date, date)', 'execute'), 'anon cannot read the board');
select ok(not has_function_privilege('anon', 'public.personalized_credit_balance(uuid, date)', 'execute'), 'nor the credits');
select ok(not has_function_privilege('authenticated', 'public.day_hours(uuid, date)', 'execute'), 'day_hours is only for other functions');
select ok(has_function_privilege('authenticated', 'public.attendance_board(date, date)', 'execute'), 'who is signed in can ask for it');

select * from finish();
rollback;
