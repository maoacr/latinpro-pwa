-- L65 (ADR-0008, ADR-0009): "Prenivel" is level 0, below level 1, and Porras is an active
-- discipline that trains as a single group, without modality nor levels.
begin;
create extension if not exists pgtap with schema extensions;

select plan(21);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000065aa', 'l65-admin@test.local'),
  ('00000000-0000-0000-0000-0000000065b1', 'l65-athlete-1@test.local'),
  ('00000000-0000-0000-0000-0000000065b2', 'l65-athlete-2@test.local'),
  ('00000000-0000-0000-0000-0000000065cc', 'l65-coach@test.local');

insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number) values
  ('00000000-0000-0000-0000-0000000065aa', 'admin', 'l65admin', 'Ada', 'Admin', 'CC', '650001'),
  ('00000000-0000-0000-0000-0000000065b1', 'athlete', 'l65athlete1', 'Bea', 'Atleta', 'TI', '650002'),
  ('00000000-0000-0000-0000-0000000065b2', 'athlete', 'l65athlete2', 'Eva', 'Atleta', 'TI', '650003'),
  ('00000000-0000-0000-0000-0000000065cc', 'coach', 'l65coach', 'Carla', 'Coach', 'CC', '650004');

create temp table fx as
select
  (select id from public.disciplines where name = 'Gimnasia artística') as gym,
  (select id from public.disciplines where name = 'Porras') as cheer,
  '00000000-0000-0000-0000-0000000065b1'::uuid as athlete,
  '00000000-0000-0000-0000-0000000065b2'::uuid as cheerleader,
  '00000000-0000-0000-0000-0000000065cc'::uuid as coach,
  '[{"weekday":2,"starts_at":"16:00","ends_at":"18:00"}]'::jsonb as prelevel_slots,
  '[{"weekday":2,"starts_at":"17:30","ends_at":"19:30"}]'::jsonb as cheer_slots;
grant select on fx to public;

-- ---------------------------------------------------------------------------
-- Disciplines
-- ---------------------------------------------------------------------------

select results_eq(
  'select name, active, has_levels from public.disciplines order by name',
  $$values ('Gimnasia artística'::text, true, true), ('Porras'::text, true, false)$$,
  'both disciplines are active and only gymnastics has levels'
);
select col_not_null('public', 'disciplines', 'has_levels', 'disciplines.has_levels is required');

-- ---------------------------------------------------------------------------
-- Prenivel: level 0 of gymnastics
-- ---------------------------------------------------------------------------

select lives_ok(
  $$insert into public.enrollments (athlete_id, discipline_id, modality, level) select athlete, gym, 'competitive', 0 from fx$$,
  'an athlete enrolls in Prenivel'
);
select is(
  (select h.level from public.enrollment_level_history h
   join public.enrollments e on e.id = h.enrollment_id, fx where e.athlete_id = fx.athlete),
  0::smallint, 'her level history starts in Prenivel'
);
select lives_ok(
  $$insert into public.packages (discipline_id, modality, level, name, classes_per_month, price_cop) select gym, 'competitive', 0, 'Prenivel 8', 8, 100000 from fx$$,
  'a package for Prenivel'
);
select throws_ok(
  $$insert into public.packages (discipline_id, modality, level, name, classes_per_month, price_cop) select gym, 'competitive', -1, 'X', 8, 100000 from fx$$,
  '23514', null, 'nothing below Prenivel'
);
select throws_ok(
  $$insert into public.packages (discipline_id, modality, level, name, classes_per_month, price_cop) select gym, 'competitive', 6, 'X', 8, 100000 from fx$$,
  '23514', null, 'nothing above level 5'
);
select throws_ok(
  $$insert into public.packages (discipline_id, modality, level, name, classes_per_month, price_cop) select gym, 'competitive', null, 'X', 8, 100000 from fx$$,
  '23514', null, 'competitive still needs a level'
);
select throws_ok(
  $$insert into public.packages (discipline_id, modality, level, name, classes_per_month, price_cop) select gym, 'recreational', 0, 'X', 8, 100000 from fx$$,
  '23514', null, 'recreational has no level, not even Prenivel'
);
select lives_ok(
  $$insert into public.enrollment_level_history (enrollment_id, modality, level, effective_from)
    select e.id, 'competitive', 1, current_date from public.enrollments e, fx where e.athlete_id = fx.athlete$$,
  'she moves from Prenivel to level 1'
);
select throws_ok(
  $$insert into public.enrollment_level_history (enrollment_id, modality, level, effective_from)
    select e.id, 'competitive', 6, current_date from public.enrollments e, fx where e.athlete_id = fx.athlete$$,
  '23514', null, 'the history keeps the same range'
);

-- ---------------------------------------------------------------------------
-- Porras: one group, no levels
-- ---------------------------------------------------------------------------

select lives_ok(
  $$insert into public.enrollments (athlete_id, discipline_id, modality, level) select cheerleader, cheer, 'recreational', null from fx$$,
  'an athlete enrolls in Porras'
);
select throws_ok(
  $$insert into public.enrollments (athlete_id, discipline_id, modality, level) select athlete, cheer, 'competitive', 1 from fx$$,
  '23514', null, 'Porras has no levels: enrollment'
);
select throws_ok(
  $$insert into public.packages (discipline_id, modality, level, name, classes_per_month, price_cop) select cheer, 'competitive', 1, 'X', 8, 100000 from fx$$,
  '23514', null, 'Porras has no levels: package'
);
select throws_ok(
  $$insert into public.groups (name, discipline_id, modality, level, coach_id) select 'X', cheer, 'competitive', 1, coach from fx$$,
  '23514', null, 'Porras has no levels: group'
);
select throws_ok(
  $$update public.enrollments e set modality = 'competitive', level = 1 from fx where e.athlete_id = fx.cheerleader$$,
  '23514', null, 'Porras has no levels: later change'
);
select throws_ok(
  $$insert into public.enrollment_level_history (enrollment_id, modality, level, effective_from)
    select e.id, 'competitive', 1, current_date + 30 from public.enrollments e, fx where e.athlete_id = fx.cheerleader$$,
  '23514', null, 'Porras has no levels: scheduled change, which would break the daily job'
);

-- ---------------------------------------------------------------------------
-- Groups, saved by an admin. One coach may lead several groups at the same time.
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000065aa","role":"authenticated"}';
select lives_ok(
  $$select public.save_group('Prenivel', gym, 'competitive', coach, prelevel_slots, 0::smallint) from fx$$,
  'the group of Prenivel'
);
select lives_ok(
  $$select public.save_group('Porras', cheer, 'recreational', coach, cheer_slots) from fx$$,
  'the group of Porras'
);
select lives_ok(
  $$select public.save_group('Nivel 1 Novato', gym, 'competitive', coach, prelevel_slots, 1::smallint) from fx$$,
  'the same coach leads another group at the same time'
);
select lives_ok(
  $$select public.save_group('Nivel 1 Avanzado', gym, 'competitive', coach, cheer_slots, 1::smallint) from fx$$,
  'two groups of level 1, each with its schedule'
);

select * from finish();
rollback;
