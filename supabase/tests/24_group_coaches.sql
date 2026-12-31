-- my_group_coaches(): an athlete reads the name of her coach, and nothing else of the profile.
-- And who reads the hours of a coach (ADR-0038).
begin;
create extension if not exists pgtap with schema extensions;

select plan(13);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000091aa', 'gco-admin@test.local'),
  ('00000000-0000-0000-0000-0000000091c1', 'gco-coach@test.local'),
  ('00000000-0000-0000-0000-0000000091c2', 'gco-coach2@test.local'),
  ('00000000-0000-0000-0000-0000000091b1', 'gco-athlete@test.local');
insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number) values
  ('00000000-0000-0000-0000-0000000091aa', 'admin', 'gcoadmin', 'Ada', 'Admin', 'CC', '910001'),
  ('00000000-0000-0000-0000-0000000091c1', 'coach', 'gcocoach', 'Carla', 'Coach', 'CC', '910002'),
  ('00000000-0000-0000-0000-0000000091c2', 'coach', 'gcocoach2', 'Diego', 'Castro', 'CC', '910003'),
  ('00000000-0000-0000-0000-0000000091b1', 'athlete', 'gcoathlete', 'Bea', 'Uno', 'TI', '910004');

insert into public.groups (id, name, discipline_id, levels, recreational, coach_id)
select g.id::uuid, g.name, d.id, '{2}'::smallint[], false, g.coach::uuid
from public.disciplines d, (values
  ('00000000-0000-0000-0000-000000009101', 'Nivel 2', '00000000-0000-0000-0000-0000000091c1'),
  ('00000000-0000-0000-0000-000000009102', 'Nivel 2 anterior', '00000000-0000-0000-0000-0000000091c2'),
  ('00000000-0000-0000-0000-000000009103', 'Nivel 2 ajeno', '00000000-0000-0000-0000-0000000091c2')
) g (id, name, coach)
where d.name = 'Gimnasia artística';
insert into public.enrollments (athlete_id, discipline_id, modality, level)
select '00000000-0000-0000-0000-0000000091b1', d.id, 'competitive', 2 from public.disciplines d where d.name = 'Gimnasia artística';
insert into public.athlete_group_memberships (athlete_id, group_id, from_date, to_date) values
  ('00000000-0000-0000-0000-0000000091b1', '00000000-0000-0000-0000-000000009102', public.bogota_date(now()) - 60, public.bogota_date(now()) - 31),
  ('00000000-0000-0000-0000-0000000091b1', '00000000-0000-0000-0000-000000009101', public.bogota_date(now()) - 30, null);

insert into public.weekly_hours (coach_id, weekday, starts_at, ends_at) values
  ('00000000-0000-0000-0000-0000000091c1', 6, '08:00', '12:00'),
  ('00000000-0000-0000-0000-0000000091c2', 6, '14:00', '18:00');
insert into public.hours_exceptions (coach_id, kind, from_date, to_date, reason) values
  ('00000000-0000-0000-0000-0000000091c1', 'closed', public.bogota_date(now()) + 3, public.bogota_date(now()) + 3, 'Cita'),
  ('00000000-0000-0000-0000-0000000091c2', 'closed', public.bogota_date(now()) + 3, public.bogota_date(now()) + 3, 'Viaje');

select ok(
  not has_function_privilege('anon', 'public.my_group_coaches()', 'execute')
  and has_function_privilege('authenticated', 'public.my_group_coaches()', 'execute'),
  'my_group_coaches: signed-in only'
);

set local role authenticated;

-- The athlete
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000091b1","role":"authenticated"}';
select results_eq(
  'select * from public.my_group_coaches()',
  $$values ('00000000-0000-0000-0000-000000009101'::uuid, 'Carla Coach')$$,
  'the coach of the group she is in today: not of the one she left, nor of the others'
);
select is_empty($$select 1 from public.profiles where role = 'coach'$$, 'and she still reads no profile of a coach');
select is_empty('select 1 from public.weekly_hours where coach_id is not null', 'nor the hours of a coach');
select is_empty('select 1 from public.hours_exceptions where coach_id is not null', 'nor why a coach does not come');

-- The coach
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000091c1","role":"authenticated"}';
select throws_ok('select * from public.my_group_coaches()', '42501', null, 'my_group_coaches is of the athlete');
select results_eq(
  $$select weekday::integer, to_char(starts_at, 'HH24:MI') from public.weekly_hours where coach_id is not null$$,
  $$values (6, '08:00')$$, 'a coach reads her own usual week, not the one of another'
);
select results_eq(
  'select reason from public.hours_exceptions where coach_id is not null', $$values ('Cita')$$, 'and her own dates'
);
select isnt_empty('select 1 from public.weekly_hours where coach_id is null', 'and the hours of the academy');
select throws_ok(
  $$insert into public.weekly_hours (coach_id, weekday, starts_at, ends_at) values ('00000000-0000-0000-0000-0000000091c1', 1, '08:00', '09:00')$$,
  '42501', null, 'but she writes none'
);
select throws_ok($$delete from public.hours_exceptions$$, '42501', null, 'nor removes them');

-- The admin
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000091aa","role":"authenticated"}';
select throws_ok('select * from public.my_group_coaches()', '42501', null, 'nor of the admin');

-- An account that is not active reads nothing
reset role;
update public.profiles set status = 'inactive', status_reason_kind = 'other', status_reason = 'x' where id = '00000000-0000-0000-0000-0000000091b1';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000091b1","role":"authenticated"}';
select throws_ok('select * from public.my_group_coaches()', '42501', null, 'nor of an athlete who is not active');

select * from finish();
rollback;
