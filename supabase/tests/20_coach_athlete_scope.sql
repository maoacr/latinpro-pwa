-- What a coach reads of the athletes (ADR-0036): profile, contact, health and level
-- history of the ones who are in one of her groups today, never of the rest of the level.
begin;
create extension if not exists pgtap with schema extensions;

select plan(27);

-- ---------------------------------------------------------------------------
-- Fixtures (as the database owner). Every athlete and group is competitive level 3.
--   A  = active admin                                      ...71aa
--   C1 = coach of G1    C2 = coach of G2                   ...71c1, 71c2
--   C3 = inactive coach of G3                              ...71c3
--   U1 = in G1                                             ...71b1
--   U2 = in G2                                             ...71b2
--   U3 = in no group                                       ...71b3
--   U4 = left G1 yesterday                                 ...71b4
--   U5 = her last day in G1 is today                       ...71b5
--   U6 = starts in G1 tomorrow                             ...71b6
--   U7 = in G1, inactive account                           ...71b7
--   U8 = in G3                                             ...71b8
-- ---------------------------------------------------------------------------

create function pg_temp.uid(p_id text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000071' || p_id)::uuid;
$$;
create function pg_temp.act_as(p_id text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.uid(p_id), 'role', 'authenticated')::text, true);
$$;
-- Last two characters of the athletes the current user reads in each table.
create function pg_temp.reads(p_table text) returns text[] language plpgsql as $$
declare
  v_ids text[];
begin
  execute case p_table
    when 'profiles' then
      $q$select array_agg(right(id::text, 2) order by id) from public.profiles where role = 'athlete'$q$
    when 'enrollment_level_history' then
      $q$select array_agg(distinct right(public.enrollment_athlete_id(enrollment_id)::text, 2)) from public.enrollment_level_history$q$
    else
      format('select array_agg(right(profile_id::text, 2) order by profile_id) from public.%I', p_table)
  end into v_ids;
  return coalesce(v_ids, '{}');
end;
$$;
grant execute on function pg_temp.uid(text), pg_temp.act_as(text), pg_temp.reads(text) to public;

insert into auth.users (id, email)
select pg_temp.uid(v.id), 'scope-' || v.id || '@test.local'
from (values ('aa'), ('c1'), ('c2'), ('c3'), ('b1'), ('b2'), ('b3'), ('b4'), ('b5'), ('b6'), ('b7'), ('b8')) as v (id);

insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number, is_minor)
select u.id,
       (case left(v.key, 1) when 'a' then 'admin' when 'c' then 'coach' else 'athlete' end)::public.app_role,
       'scope' || v.key, 'Nombre', 'Apellido', 'CC', '71000' || row_number() over (order by v.key), false
from auth.users u
cross join lateral (select right(u.id::text, 2) as key) v
where u.email like 'scope-%@test.local';

insert into public.enrollments (athlete_id, discipline_id, modality, level)
select p.id, d.id, 'competitive', 3
from public.profiles p, public.disciplines d
where p.username like 'scopeb%' and d.name = 'Gimnasia artística';

insert into public.groups (id, name, discipline_id, levels, recreational, coach_id)
select pg_temp.uid(v.id), v.name, d.id, '{3}'::smallint[], false, pg_temp.uid(v.coach)
from public.disciplines d
cross join (values ('d1', 'G1', 'c1'), ('d2', 'G2', 'c2'), ('d3', 'G3', 'c3')) as v (id, name, coach)
where d.name = 'Gimnasia artística';

insert into public.athlete_group_memberships (athlete_id, group_id, from_date, to_date)
select pg_temp.uid(v.athlete), pg_temp.uid(v.grp), t.today + v.starts, t.today + v.ends
from (select (now() at time zone 'America/Bogota')::date as today) t
cross join (values
  ('b1', 'd1', -30, null),
  ('b2', 'd2', -30, null),
  ('b4', 'd1', -30, -1),
  ('b5', 'd1', -30, 0),
  ('b6', 'd1', 1, null),
  ('b7', 'd1', -30, null),
  ('b8', 'd3', -30, null)
) as v (athlete, grp, starts, ends);

insert into public.personal_data (profile_id, address, emergency_name, emergency_phone)
select p.id, 'Calle 1', 'Contacto', '3000000000' from public.profiles p where p.username like 'scopeb%';
insert into public.health_data (profile_id, eps, allergies)
select p.id, 'EPS', 'Ninguna' from public.profiles p where p.username like 'scopeb%';
insert into public.guardians (athlete_id, full_name, relationship, phone, is_primary)
values (pg_temp.uid('b1'), 'Acudiente', 'Madre', '3000000000', true);

update public.profiles set status = 'inactive', status_reason_kind = 'other', status_reason = 'Prueba'
where username in ('scopeb7', 'scopec3');

-- ---------------------------------------------------------------------------
-- Two coaches of the same level
-- ---------------------------------------------------------------------------

select ok(not has_function_privilege('anon', 'public.coach_teaches_athlete(uuid)', 'execute'), 'anon cannot execute coach_teaches_athlete');
select ok(has_function_privilege('authenticated', 'public.coach_teaches_athlete(uuid)', 'execute'), 'authenticated can execute coach_teaches_athlete');

set local role authenticated;
select pg_temp.act_as('c1');
select is(pg_temp.reads('health_data'), array['b1', 'b5'], 'C1: health data only of who is in her group today');
select is(pg_temp.reads('personal_data'), array['b1', 'b5'], 'C1: contact and emergency data, the same athletes');
select is(pg_temp.reads('profiles'), array['b1', 'b5'], 'C1: names and documents, the same athletes');
select is(pg_temp.reads('enrollment_level_history'), array['b1', 'b5'], 'C1: level history, the same athletes');
select is_empty('select * from public.guardians', 'C1: no guardians, not even of her athletes');
select is(public.coach_teaches_athlete(pg_temp.uid('b2')), false, 'C1: does not teach an athlete of her level in the group of another coach');
select is(public.coach_teaches_athlete(pg_temp.uid('b3')), false, 'C1: does not teach an athlete of her level without a group');
select is(public.coach_teaches_athlete(pg_temp.uid('b4')), false, 'C1: stops teaching an athlete the day after she leaves');
select is(public.coach_teaches_athlete(pg_temp.uid('b6')), false, 'C1: does not teach an athlete before her first day');
select is(public.coach_teaches_athlete(pg_temp.uid('b7')), false, 'C1: does not teach an athlete with an inactive account');

select pg_temp.act_as('c2');
select is(pg_temp.reads('health_data'), array['b2'], 'C2: health data only of her group');
select is(pg_temp.reads('personal_data'), array['b2'], 'C2: contact data only of her group');
select is(pg_temp.reads('profiles'), array['b2'], 'C2: profiles only of her group');
select is(pg_temp.reads('enrollment_level_history'), array['b2'], 'C2: level history only of her group');

select pg_temp.act_as('c3');
select is(pg_temp.reads('health_data'), '{}'::text[], 'C3: an inactive coach reads no health data');
select is(pg_temp.reads('profiles'), '{}'::text[], 'C3: an inactive coach reads no athletes');

-- ---------------------------------------------------------------------------
-- The others keep what they had
-- ---------------------------------------------------------------------------

select pg_temp.act_as('b1');
select is(pg_temp.reads('health_data'), array['b1'], 'U1: reads only her own health data');
select is(pg_temp.reads('profiles'), array['b1'], 'U1: reads only her own profile');

select pg_temp.act_as('aa');
select is(
  pg_temp.reads('health_data'), array['b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8'],
  'A: reads the health data of every athlete, with or without a group'
);

-- ---------------------------------------------------------------------------
-- Changes of group and of coach
-- ---------------------------------------------------------------------------

select lives_ok(
  $$select public.set_athlete_group(pg_temp.uid('b1'), pg_temp.uid('d2'))$$, 'A: moves U1 to the group of C2'
);
select pg_temp.act_as('c1');
select is(pg_temp.reads('health_data'), array['b5'], 'C1: loses U1 the day she moves');
select pg_temp.act_as('c2');
select is(pg_temp.reads('health_data'), array['b1', 'b2'], 'C2: gains U1 the day she moves');

reset role;
update public.groups set coach_id = pg_temp.uid('c1') where id = pg_temp.uid('d2');
set local role authenticated;
select pg_temp.act_as('c2');
select is(pg_temp.reads('health_data'), '{}'::text[], 'C2: loses the group when it gets another coach');
select pg_temp.act_as('c1');
select is(pg_temp.reads('health_data'), array['b1', 'b2', 'b5'], 'C1: gains the athletes of a group she takes over');
select throws_ok(
  $$insert into public.athlete_group_memberships (athlete_id, group_id, from_date)
    values (pg_temp.uid('b3'), pg_temp.uid('d1'), current_date)$$,
  '42501', null, 'C1: cannot put an athlete in her group to read her data'
);

select * from finish();
rollback;
