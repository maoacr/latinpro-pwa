-- S6 amendments: tiers are bundles (quantity >= 2) with an active flag; due window
-- start <= end; coaches read the profiles of the athletes of their groups.
begin;
create extension if not exists pgtap with schema extensions;

select plan(20);

-- ---------------------------------------------------------------------------
-- personalized_tiers: bundles only; active flag
-- ---------------------------------------------------------------------------

select has_column('public', 'personalized_tiers', 'active', 'tiers have an active flag');
select col_default_is('public', 'personalized_tiers', 'active', 'true', 'tiers are active by default');
select throws_ok(
  'insert into public.personalized_tiers (quantity, price_cop) values (1, 45000)',
  '23514', null, 'tier: a single class is not a bundle (setting personalized_unit_price_cop)'
);
select lives_ok(
  'insert into public.personalized_tiers (quantity, price_cop) values (2, 85000)',
  'tier: quantity 2 accepted'
);

-- ---------------------------------------------------------------------------
-- settings: payment_due_start_day <= payment_due_end_day
-- ---------------------------------------------------------------------------

select throws_ok(
  $$update public.settings set value = '6' where key = 'payment_due_start_day'$$,
  '23514', null, 'due window: start after end rejected'
);
select throws_ok(
  $$update public.settings set value = '0' where key = 'payment_due_end_day'$$,
  '23514', null, 'due window: end below 1 rejected'
);
select lives_ok(
  $$update public.settings set value = '1' where key = 'payment_due_end_day'$$,
  'due window: start equal to end accepted'
);
select throws_ok(
  $$update public.settings set value = '2' where key = 'payment_due_start_day'$$,
  '23514', null, 'due window: start after a lowered end rejected'
);
select lives_ok(
  $$update public.settings
    set value = case key when 'payment_due_start_day' then '10'::jsonb else '15'::jsonb end
    where key in ('payment_due_start_day', 'payment_due_end_day')$$,
  'due window: moving both days in one statement accepted'
);
select results_eq(
  $$select key, value from public.settings
    where key in ('payment_due_start_day', 'payment_due_end_day') order by key$$,
  $$values ('payment_due_end_day'::text, '15'::jsonb), ('payment_due_start_day', '10')$$,
  'due window: both days moved'
);

-- ---------------------------------------------------------------------------
-- profiles: coaches read the athletes of their groups
--   C1 coaches competitive 3; C2 coaches recreational
--   U1 competitive 3; U2 recreational; U3 competitive 4 (no group)
-- ---------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'coach1@test.local'),
  ('00000000-0000-0000-0000-0000000000c2', 'coach2@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'athlete1@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'athlete2@test.local'),
  ('00000000-0000-0000-0000-0000000000b3', 'athlete3@test.local');

insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number) values
  ('00000000-0000-0000-0000-0000000000c1', 'coach', 'coachone', 'Carla', 'Uno', 'CC', '8001'),
  ('00000000-0000-0000-0000-0000000000c2', 'coach', 'coachtwo', 'Clara', 'Dos', 'CC', '8002'),
  ('00000000-0000-0000-0000-0000000000b1', 'athlete', 'athleteone', 'Ana', 'Uno', 'TI', '9001'),
  ('00000000-0000-0000-0000-0000000000b2', 'athlete', 'athletetwo', 'Bea', 'Dos', 'TI', '9002'),
  ('00000000-0000-0000-0000-0000000000b3', 'athlete', 'athletethree', 'Cris', 'Tres', 'TI', '9003');

insert into public.enrollments (athlete_id, discipline_id, modality, level)
select v.athlete_id::uuid, d.id, v.modality::public.modality, v.level::smallint
from public.disciplines d
cross join (values
  ('00000000-0000-0000-0000-0000000000b1', 'competitive', 3),
  ('00000000-0000-0000-0000-0000000000b2', 'recreational', null),
  ('00000000-0000-0000-0000-0000000000b3', 'competitive', 4)
) as v (athlete_id, modality, level)
where d.name = 'Gimnasia artística';

insert into public.groups (name, discipline_id, modality, level, coach_id)
select 'Grupo', d.id, v.modality::public.modality, v.level::smallint, v.coach_id::uuid
from public.disciplines d
cross join (values
  ('competitive', 3, '00000000-0000-0000-0000-0000000000c1'),
  ('recreational', null, '00000000-0000-0000-0000-0000000000c2')
) as v (modality, level, coach_id)
where d.name = 'Gimnasia artística';

-- A coach reads the athletes of her groups, not everyone of the level.
insert into public.athlete_group_memberships (athlete_id, group_id, from_date)
select v.athlete_id::uuid, g.id, '2026-01-01'
from (values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000c2')
) as v (athlete_id, coach_id)
join public.groups g on g.coach_id = v.coach_id::uuid;

set local role authenticated;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
select results_eq(
  'select id from public.profiles order by username',
  $$values ('00000000-0000-0000-0000-0000000000b1'::uuid), ('00000000-0000-0000-0000-0000000000c1'::uuid)$$,
  'C1: reads her own profile and the athletes of her groups only'
);
select is_empty(
  $$select 1 from public.profiles where role = 'coach' and id <> '00000000-0000-0000-0000-0000000000c1'$$,
  'C1: does not read other coaches'
);
update public.profiles set first_name = 'Hack' where id = '00000000-0000-0000-0000-0000000000b1';

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}';
select results_eq(
  $$select id from public.profiles where role = 'athlete'$$,
  $$values ('00000000-0000-0000-0000-0000000000b2'::uuid)$$,
  'C2: reads the recreational athlete only'
);

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select results_eq(
  'select id from public.profiles',
  $$values ('00000000-0000-0000-0000-0000000000b1'::uuid)$$,
  'U1: still reads only her own profile'
);
select is_empty('select 1 from public.groups g where g.modality = $$recreational$$', 'U1: no group of another modality');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b3","role":"authenticated"}';
select is_empty('select * from public.groups', 'U3: no group for her level, none read');
select is_empty('select * from public.schedules', 'U3: no schedules read');
select is(
  (select count(*)::int from public.personalized_tiers), 1,
  'U3: reads active tiers'
);
reset role;

select is(
  (select first_name from public.profiles where id = '00000000-0000-0000-0000-0000000000b1'), 'Ana',
  'C1: cannot update an athlete profile'
);

-- inactive tiers are hidden from non-admins
update public.personalized_tiers set active = false where quantity = 2;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is_empty('select * from public.personalized_tiers', 'U1: inactive tiers hidden');
reset role;

select * from finish();
rollback;
