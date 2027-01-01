-- Injuries and medical conditions (ADR-0022, L104): what health_data accepts, who writes and reads
-- it, what the audit keeps, and that what was written before stays.
begin;
create extension if not exists pgtap with schema extensions;

select plan(38);

--   aa = active admin   c1 = her coach   c2 = another coach
--   b1 = athlete born on 2014-03-14      b2 = athlete without a birth date yet
create function pg_temp.id(p text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000047' || p)::uuid;
$$;
create function pg_temp.login(p text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(p), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.today() returns date language sql as $$
  select (now() at time zone 'America/Bogota')::date;
$$;
-- Saves the injuries of the signed-in athlete.
create function pg_temp.save(p_injuries jsonb) returns void language sql as $$
  insert into public.health_data (profile_id, injuries) values ((select auth.uid()), p_injuries)
  on conflict (profile_id) do update set injuries = excluded.injuries;
$$;
create function pg_temp.injury(p_date text, p_name text default 'Esguince') returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('name', p_name, 'date', p_date));
$$;
create function pg_temp.last_audit(p text) returns text language sql security definer as $$
  select concat_ws(' ', right(l.actor_id::text, 2), l.action, l.details)
  from public.audit_log l where l.entity_id = pg_temp.id(p)::text order by l.id desc limit 1;
$$;

insert into auth.users (id, email)
select pg_temp.id(v), 'inj-' || v || '@test.local' from unnest(array['aa', 'c1', 'c2', 'b1', 'b2']) v;
insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number, is_minor)
select pg_temp.id(v.id), v.role::public.app_role, 'inj' || v.id, 'Nombre', 'Apellido', 'CC', '47000' || v.n, false
from (values ('aa', 'admin', 1), ('c1', 'coach', 2), ('c2', 'coach', 3), ('b1', 'athlete', 4), ('b2', 'athlete', 5)) v (id, role, n);
insert into public.personal_data (profile_id, birth_date) values (pg_temp.id('b1'), '2014-03-14');
-- What an athlete wrote before the questions.
insert into public.health_data (profile_id, conditions) values (pg_temp.id('b1'), 'Asma y un esguince');
insert into public.groups (id, name, discipline_id, levels, recreational, coach_id)
select pg_temp.id('d1'), 'Lesiones', d.id, '{3}'::smallint[], false, pg_temp.id('c1')
from public.disciplines d where d.name = 'Gimnasia artística';
insert into public.enrollments (athlete_id, discipline_id, modality, level)
select pg_temp.id('b1'), d.id, 'competitive', 3 from public.disciplines d where d.name = 'Gimnasia artística';
insert into public.athlete_group_memberships (athlete_id, group_id, from_date)
values (pg_temp.id('b1'), pg_temp.id('d1'), pg_temp.today() - 30);

-- ---------------------------------------------------------------------------
-- What was written before
-- ---------------------------------------------------------------------------
select results_eq(
  $$select conditions, injuries, medical_conditions from public.health_data where profile_id = pg_temp.id('b1')$$,
  $$values ('Asma y un esguince', null::jsonb, null::text)$$,
  'the old text stays, and nothing is sorted for her'
);

set local role authenticated;
select pg_temp.login('b1');

-- ---------------------------------------------------------------------------
-- What an injury is
-- ---------------------------------------------------------------------------
select lives_ok($$select pg_temp.save(pg_temp.injury('2024'))$$, 'only the year');
select is((select conditions from public.health_data), 'Asma y un esguince', 'and the old text is still there');
select lives_ok($$select pg_temp.save(null)$$, 'she takes them out');
select lives_ok($$select pg_temp.save(pg_temp.injury('2024-02'))$$, 'the month');
select lives_ok($$select pg_temp.save(pg_temp.injury('2024-02-29'))$$, 'the day');
select lives_ok($$select pg_temp.save(pg_temp.injury(pg_temp.today()::text))$$, 'today');
select lives_ok($$select pg_temp.save(pg_temp.injury('2014'))$$, 'the year she was born');
select lives_ok($$select pg_temp.save(pg_temp.injury('2014-03-14'))$$, 'the day she was born');
select lives_ok($$select pg_temp.save(pg_temp.injury('2024') || pg_temp.injury('2025-01', 'Fractura'))$$, 'more than one');

select throws_ok(format('select pg_temp.save(%L)', v.injuries), '23514', 'health_data: an injury is not valid', v.why)
from (values
  ('{"name": "Esguince", "date": "2024"}', 'refused: not a list'),
  ('[]', 'refused: an empty list, because none is null'),
  ('"Esguince"', 'refused: a text'),
  ('["Esguince"]', 'refused: an injury without its parts'),
  ('[{"name": "Esguince"}]', 'refused: without a date'),
  ('[{"date": "2024"}]', 'refused: without a name'),
  ('[{"name": "  ", "date": "2024"}]', 'refused: an empty name'),
  ('[{"name": "Esguince", "date": 2024}]', 'refused: a date that is a number'),
  ('[{"name": "Esguince", "date": "2024", "note": "x"}]', 'refused: anything else in it'),
  ('[{"name": "Esguince", "date": "2024"}, null]', 'refused: one of them is nothing'),
  ('[{"name": "Esguince", "date": "2024-13"}]', 'refused: month 13'),
  ('[{"name": "Esguince", "date": "2023-02-29"}]', 'refused: a day that did not exist'),
  ('[{"name": "Esguince", "date": "marzo"}]', 'refused: a date in words'),
  ('[{"name": "Esguince", "date": "2013"}]', 'refused: the year before she was born'),
  ('[{"name": "Esguince", "date": "2014-02"}]', 'refused: the month before'),
  ('[{"name": "Esguince", "date": "2014-03-13"}]', 'refused: the day before')
) as v (injuries, why);
select throws_ok($$select pg_temp.save(pg_temp.injury((pg_temp.today() + 1)::text))$$, '23514', null, 'refused: tomorrow');
select throws_ok($$select pg_temp.save(pg_temp.injury('2024', repeat('x', 121)))$$, '23514', null, 'refused: a name too long');
select throws_ok(
  $$select pg_temp.save((select jsonb_agg(jsonb_build_object('name', 'Golpe', 'date', '2024')) from generate_series(1, 21)))$$,
  '23514', null, 'refused: more than 20'
);

-- ---------------------------------------------------------------------------
-- Medical conditions
-- ---------------------------------------------------------------------------
select lives_ok($$update public.health_data set medical_conditions = 'Asma', conditions = null$$, 'she moves the old text to its question');
select is(pg_temp.last_audit('b1'), 'b1 health_data.updated {"fields": ["conditions", "medical_conditions"]}', 'the audit says which fields, never what they say');
select throws_ok($$update public.health_data set medical_conditions = ' '$$, '23514', null, 'it is never blank');

-- ---------------------------------------------------------------------------
-- Who reads and writes
-- ---------------------------------------------------------------------------
select pg_temp.login('c1');
select is((select jsonb_array_length(injuries) from public.health_data), 2, 'her coach reads them');
update public.health_data set injuries = null;
select pg_temp.login('aa');
select is((select jsonb_array_length(injuries) from public.health_data), 2, 'the coach changed nothing, and the admin reads them');
update public.health_data set injuries = null;
select pg_temp.login('c2');
select is_empty($$select injuries from public.health_data$$, 'another coach reads nothing');
reset role;
select is((select jsonb_array_length(injuries) from public.health_data where profile_id = pg_temp.id('b1')), 2, 'the admin changed nothing either');

-- Her birth date is corrected later: what she does not touch is not checked again.
update public.personal_data set birth_date = '2024-06-01' where profile_id = pg_temp.id('b1');
select lives_ok($$update public.health_data set allergies = 'Polen' where profile_id = pg_temp.id('b1')$$, 'an older injury does not block the other answers');

delete from auth.users where id = pg_temp.id('b1');
select is_empty($$select 1 from public.health_data where profile_id = pg_temp.id('b1')$$, 'deleting the account deletes them');

select * from finish();
rollback;
