-- "Deportistas" of the coach (ADR-0036): the queries of src/lib/coach-athletes/data.ts give
-- her only the athletes who are in one of her groups today, and athlete_attendance() only
-- the classes of her groups, without what the athlete pays.
begin;
create extension if not exists pgtap with schema extensions;

select plan(28);

-- ---------------------------------------------------------------------------
-- Fixtures (as the database owner)
--   A  = active admin                                                  ...72aa
--   C1 = coach of G1 (level 3) and G4 (Porras)                         ...72c1
--   C2 = coach of G2 (level 3, same hours as G1)                       ...72c2
--   C3 = inactive coach of G3                                          ...72c3
--   U1 = in G1 and, for her other discipline, in the Porras of C2 (G5) ...72b1
--   U2 = in G2                                                         ...72b2
--   U3 = left G1 yesterday                                             ...72b3
--   U4 = in G1, inactive account                                       ...72b4
--   U5 = in G1, no personal nor health data yet                        ...72b5
-- ---------------------------------------------------------------------------

create function pg_temp.uid(p_id text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000072' || p_id)::uuid;
$$;
create function pg_temp.act_as(p_id text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.uid(p_id), 'role', 'authenticated')::text, true);
$$;
create temp table fx as select public.bogota_date(now()) as today;
grant select on fx to public;

insert into auth.users (id, email)
select pg_temp.uid(v.id), 'mine-' || v.id || '@test.local'
from (values ('aa'), ('c1'), ('c2'), ('c3'), ('b1'), ('b2'), ('b3'), ('b4'), ('b5')) as v (id);

insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number, is_minor)
select u.id,
       (case left(v.key, 1) when 'a' then 'admin' when 'c' then 'coach' else 'athlete' end)::public.app_role,
       'mine' || v.key, 'Nombre', 'Apellido', 'CC', '72000' || row_number() over (order by v.key), false
from auth.users u
cross join lateral (select right(u.id::text, 2) as key) v
where u.email like 'mine-%@test.local';

insert into public.groups (id, name, discipline_id, modality, level, coach_id)
select pg_temp.uid(v.id), v.name, d.id, v.modality::public.modality, v.level, pg_temp.uid(v.coach)
from (values
  ('d1', 'G1', 'Gimnasia artística', 'competitive', 3, 'c1'),
  ('d2', 'G2', 'Gimnasia artística', 'competitive', 3, 'c2'),
  ('d3', 'G3', 'Gimnasia artística', 'competitive', 3, 'c3'),
  ('d4', 'G4', 'Porras', 'recreational', null, 'c1'),
  ('d5', 'G5', 'Porras', 'recreational', null, 'c2')
) as v (id, name, discipline, modality, level, coach)
join public.disciplines d on d.name = v.discipline;

insert into public.schedules (group_id, weekday, starts_at, ends_at, created_at)
select g.id, day, case when g.name in ('G1', 'G2', 'G3') then '16:00'::time else '18:00'::time end,
       case when g.name in ('G1', 'G2', 'G3') then '18:00'::time else '20:00'::time end, now() - interval '70 days'
from public.groups g cross join generate_series(1, 7) as day
where g.id in (pg_temp.uid('d1'), pg_temp.uid('d2'), pg_temp.uid('d3'), pg_temp.uid('d4'), pg_temp.uid('d5'));

insert into public.athlete_group_memberships (athlete_id, group_id, from_date, to_date)
select pg_temp.uid(v.athlete), pg_temp.uid(v.grp), fx.today - 60, fx.today + v.ends
from fx cross join (values
  ('b1', 'd1', null::integer), ('b1', 'd5', null), ('b2', 'd2', null), ('b3', 'd1', -1), ('b4', 'd1', null), ('b5', 'd1', null)
) as v (athlete, grp, ends);

insert into public.personal_data (profile_id, phone, address, emergency_name, emergency_phone)
select p.id, '3000000001', 'Calle 1', 'Contacto', '3000000000'
from public.profiles p where p.username in ('mineb1', 'mineb2', 'mineb3', 'mineb4');
insert into public.health_data (profile_id, eps, allergies)
select p.id, 'EPS', 'Penicilina' from public.profiles p where p.username in ('mineb1', 'mineb2', 'mineb3', 'mineb4');

insert into public.attendance (mark_id, athlete_id, group_id, group_name, class_date, starts_at, ends_at, counts_on, status, marked_at, marked_by)
select gen_random_uuid(), pg_temp.uid('b1'), pg_temp.uid(v.grp), v.name, fx.today, v.starts_at::time, v.ends_at::time, fx.today,
       'present'::public.attendance_status, now(), pg_temp.uid(v.coach)
from fx cross join (values ('d1', 'G1', '16:00', '18:00', 'c1'), ('d5', 'G5', '18:00', '20:00', 'c2')) as v (grp, name, starts_at, ends_at, coach);

insert into public.monthly_charges (athlete_id, period, kind, classes_included, total_cop)
select pg_temp.uid('b1'), date_trunc('month', fx.today)::date, 'manual_prorated', 12, 100000 from fx;

update public.profiles set status = 'inactive', status_reason_kind = 'other', status_reason = 'Prueba'
where username in ('mineb4', 'minec3');

-- What the list and the profile ask for: the athletes of the groups the coach leads today.
create function pg_temp.roster(p_coach text) returns table (athlete text, grp text, emergency text, allergies text)
language sql stable as $$
  select right(p.id::text, 2), g.name, d.emergency_phone, h.allergies
  from public.athlete_group_memberships m
  join public.groups g on g.id = m.group_id and g.coach_id = pg_temp.uid(p_coach)
  join public.profiles p on p.id = m.athlete_id and p.status = 'active'
  left join public.personal_data d on d.profile_id = p.id
  left join public.health_data h on h.profile_id = p.id
  cross join fx
  where m.from_date <= fx.today and (m.to_date is null or m.to_date >= fx.today)
  order by 1, 2;
$$;
create function pg_temp.month_of(p_athlete text) returns jsonb language sql stable as $$
  select public.athlete_attendance(pg_temp.uid(p_athlete), fx.today) from fx;
$$;
create function pg_temp.month_groups(p_athlete text) returns text[] language sql stable as $$
  select array_agg(distinct c ->> 'groupName' order by c ->> 'groupName')
  from jsonb_array_elements(pg_temp.month_of(p_athlete) -> 'classes') c;
$$;
grant execute on function pg_temp.uid(text), pg_temp.act_as(text), pg_temp.roster(text), pg_temp.month_of(text), pg_temp.month_groups(text) to public;

-- ---------------------------------------------------------------------------
-- The list and the profile
-- ---------------------------------------------------------------------------

set local role authenticated;
select pg_temp.act_as('c1');
select results_eq(
  $$select * from pg_temp.roster('c1')$$,
  $$values ('b1', 'G1', '3000000000', 'Penicilina'), ('b5', 'G1', null, null)$$,
  'C1: her active athletes of today, with their emergency contact and health, also the one without data'
);
select is_empty($$select * from pg_temp.roster('c2')$$, 'C1: asking for the groups of C2 gives nothing');
select is_empty($$select 1 from public.health_data where profile_id = pg_temp.uid('b2')$$, 'C1: no health data of an athlete of C2');
select is_empty($$select 1 from public.personal_data where profile_id = pg_temp.uid('b2')$$, 'C1: nor her emergency contact');
select is_empty($$select 1 from public.profiles where id = pg_temp.uid('b2')$$, 'C1: nor her name');
select is_empty($$select 1 from public.health_data where profile_id = pg_temp.uid('b3')$$, 'C1: no health data of the one who left yesterday');
select is_empty($$select 1 from public.health_data where profile_id = pg_temp.uid('b4')$$, 'C1: no health data of an inactive account');
select is_empty($$select * from public.monthly_charges$$, 'C1: no payments, not even of her athletes');
update public.health_data set allergies = 'Cambiada' where profile_id = pg_temp.uid('b1');
select is((select allergies from public.health_data where profile_id = pg_temp.uid('b1')), 'Penicilina', 'C1: reads the health data and cannot change it');
update public.personal_data set emergency_phone = '3999999999' where profile_id = pg_temp.uid('b1');
select is((select emergency_phone from public.personal_data where profile_id = pg_temp.uid('b1')), '3000000000', 'C1: nor the emergency contact');

select pg_temp.act_as('c2');
select results_eq(
  $$select athlete, grp from pg_temp.roster('c2')$$, $$values ('b1', 'G5'), ('b2', 'G2')$$,
  'C2: an athlete with two coaches is of both, each one with her own group'
);

select pg_temp.act_as('c3');
select is_empty($$select * from pg_temp.roster('c3')$$, 'C3: an inactive coach has no athletes');

select pg_temp.act_as('b1');
select is_empty($$select 1 from public.health_data where profile_id <> pg_temp.uid('b1')$$, 'U1: no health data of the others');

-- ---------------------------------------------------------------------------
-- Her attendance
-- ---------------------------------------------------------------------------

select pg_temp.act_as('c1');
select is(pg_temp.month_groups('b1'), array['G1'], 'C1: only the classes of the group she leads');
select is(
  (select c ->> 'status' from fx, jsonb_array_elements(pg_temp.month_of('b1') -> 'classes') c where c ->> 'date' = fx.today::text),
  'present', 'C1: with the marks'
);
select is(pg_temp.month_of('b1') -> 'paidClasses', 'null'::jsonb, 'C1: never how many classes she pays');
select is(pg_temp.month_groups('b5'), array['G1'], 'C1: classes nobody marked are there too');
select throws_ok($$select pg_temp.month_of('b2')$$, '42501', null, 'C1: not of an athlete of C2');
select throws_ok($$select pg_temp.month_of('b3')$$, '42501', null, 'C1: not of the one who left yesterday');
select throws_ok($$select pg_temp.month_of('b4')$$, '42501', null, 'C1: not of an inactive account');
select throws_ok(
  $$select public.athlete_attendance(gen_random_uuid(), (select today from fx))$$, '42501', null,
  'C1: an unknown id answers the same as an athlete of somebody else'
);

select pg_temp.act_as('c2');
select is(pg_temp.month_groups('b1'), array['G5'], 'C2: the same athlete, only the classes of her group');

select pg_temp.act_as('c3');
select throws_ok($$select pg_temp.month_of('b1')$$, '42501', null, 'C3: an inactive coach reads no attendance');
select pg_temp.act_as('b1');
select throws_ok($$select pg_temp.month_of('b1')$$, '42501', null, 'U1: nor does the athlete, as before');

select pg_temp.act_as('aa');
select is(pg_temp.month_groups('b1'), array['G1', 'G5'], 'A: every group, as before');
select is(pg_temp.month_of('b1') -> 'paidClasses', '12'::jsonb, 'A: and the classes she pays');
select lives_ok($$select pg_temp.month_of('b3')$$, 'A: also of who has no group today');

reset role;
select ok(not has_function_privilege('anon', 'public.athlete_attendance(uuid, date)', 'execute'), 'anon cannot execute it');

select * from finish();
rollback;
