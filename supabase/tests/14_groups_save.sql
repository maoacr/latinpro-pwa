-- G2 (ADR-0010, ADR-0036): a group has a name and save_group writes the group and its
-- weekly slots together, for active admins only. Deleting a group takes its slots and
-- memberships with it and keeps the charges.
begin;
create extension if not exists pgtap with schema extensions;

select plan(31);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000051aa', 'g2-admin@test.local'),
  ('00000000-0000-0000-0000-0000000051ab', 'g2-admin-off@test.local'),
  ('00000000-0000-0000-0000-0000000051bb', 'g2-athlete@test.local'),
  ('00000000-0000-0000-0000-0000000051c1', 'g2-coach@test.local'),
  ('00000000-0000-0000-0000-0000000051c2', 'g2-coach-off@test.local');

insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number) values
  ('00000000-0000-0000-0000-0000000051aa', 'admin', 'g2admin', 'Ada', 'Admin', 'CC', '510001'),
  ('00000000-0000-0000-0000-0000000051ab', 'admin', 'g2adminoff', 'Ana', 'Inactiva', 'CC', '510002'),
  ('00000000-0000-0000-0000-0000000051bb', 'athlete', 'g2athlete', 'Bea', 'Atleta', 'TI', '510003'),
  ('00000000-0000-0000-0000-0000000051c1', 'coach', 'g2coach', 'Carla', 'Coach', 'CC', '510004'),
  ('00000000-0000-0000-0000-0000000051c2', 'coach', 'g2coachoff', 'Celia', 'Coach', 'CC', '510005');

update public.profiles set status = 'inactive', status_reason_kind = 'other', status_reason = 'Prueba'
where id in ('00000000-0000-0000-0000-0000000051ab', '00000000-0000-0000-0000-0000000051c2');

create temp table fx as
select
  (select id from public.disciplines where name = 'Gimnasia artística') as gym,
  (select id from public.disciplines where name = 'Porras') as cheer,
  '00000000-0000-0000-0000-0000000051c1'::uuid as coach,
  '00000000-0000-0000-0000-0000000051c2'::uuid as coach_off,
  '[{"weekday":1,"starts_at":"16:00","ends_at":"17:30"},{"weekday":3,"starts_at":"16:00","ends_at":"17:30"}]'::jsonb as slots;
update public.disciplines set active = false where name = 'Porras';
create temp table saved (id uuid);
create temp table kept (id uuid);
grant select on fx to public;
grant select, insert on saved, kept to public;

-- ---------------------------------------------------------------------------
-- Name and grants
-- ---------------------------------------------------------------------------

select col_not_null('public', 'groups', 'name', 'groups.name is required');
select throws_ok(
  $$insert into public.groups (name, discipline_id, modality, level, coach_id)
    select '   ', gym, 'competitive', 2, coach from fx$$,
  '23514', null, 'a blank name is rejected'
);
select throws_ok(
  $$insert into public.groups (name, discipline_id, modality, level, coach_id)
    select repeat('a', 61), gym, 'competitive', 2, coach from fx$$,
  '23514', null, 'a name over 60 characters is rejected'
);
select ok(
  not has_function_privilege('anon', 'public.save_group(text, uuid, public.modality, uuid, jsonb, smallint, uuid, uuid[])', 'execute'),
  'anon cannot execute save_group'
);
select ok(
  has_function_privilege('authenticated', 'public.save_group(text, uuid, public.modality, uuid, jsonb, smallint, uuid, uuid[])', 'execute'),
  'authenticated can execute save_group'
);

-- ---------------------------------------------------------------------------
-- Only active admins
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000051bb","role":"authenticated"}';
select throws_ok($$select public.save_group('X', gym, 'competitive', coach, slots, 2::smallint) from fx$$, '42501', null, 'athlete cannot save a group');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000051c1","role":"authenticated"}';
select throws_ok($$select public.save_group('X', gym, 'competitive', coach, slots, 2::smallint) from fx$$, '42501', null, 'coach cannot save a group');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000051ab","role":"authenticated"}';
select throws_ok($$select public.save_group('X', gym, 'competitive', coach, slots, 2::smallint) from fx$$, '42501', null, 'inactive admin cannot save a group');

-- ---------------------------------------------------------------------------
-- Create
-- ---------------------------------------------------------------------------

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000051aa","role":"authenticated"}';
select lives_ok(
  $$insert into saved select (public.save_group('  Nivel 2 tarde ', gym, 'competitive', coach, slots, 2::smallint) ->> 'id')::uuid from fx$$,
  'admin creates a group'
);
select is((select g.name from public.groups g join saved using (id)), 'Nivel 2 tarde', 'the name is trimmed');
select results_eq(
  $$select weekday::integer, starts_at::text, ends_at::text from public.schedules s join saved on saved.id = s.group_id order by weekday$$,
  $$values (1, '16:00:00', '17:30:00'), (3, '16:00:00', '17:30:00')$$,
  'its weekly slots are saved'
);
select is(
  (select count(*)::integer from public.audit_log a join saved on a.entity_id = saved.id::text where a.entity = 'groups'),
  1, 'the creation is audited'
);

select throws_ok($$select public.save_group('X', gym, 'competitive', coach, '[]'::jsonb, 2::smallint) from fx$$, '23514', null, 'no slots: rejected');
select throws_ok($$select public.save_group('X', gym, 'competitive', coach, null, 2::smallint) from fx$$, '23514', null, 'null slots: rejected');
select throws_ok($$select public.save_group('X', cheer, 'competitive', coach, slots, 2::smallint) from fx$$, '23514', null, 'inactive discipline: rejected');
select throws_ok($$select public.save_group('X', gym, 'competitive', coach_off, slots, 2::smallint) from fx$$, '23514', null, 'inactive coach: rejected');
select throws_ok($$select public.save_group('X', gym, 'competitive', coach, slots) from fx$$, '23514', null, 'competitive without level: rejected');
select throws_ok(
  $$select public.save_group('X', gym, 'recreational', coach, '[{"weekday":1,"starts_at":"16:00","ends_at":"17:30"},{"weekday":1,"starts_at":"17:00","ends_at":"18:00"}]') from fx$$,
  '23514', null, 'overlapping slots of the same group: rejected'
);
select lives_ok(
  $$select public.save_group('Doble', gym, 'recreational', coach, '[{"weekday":1,"starts_at":"08:00","ends_at":"09:00"},{"weekday":1,"starts_at":"09:00","ends_at":"10:00"}]') from fx$$,
  'consecutive slots on the same day are allowed'
);
select throws_ok(
  $$select public.save_group('Mal', gym, 'recreational', coach, '[{"weekday":1,"starts_at":"09:00","ends_at":"08:00"}]') from fx$$,
  '23514', null, 'a slot that ends before it starts: rejected'
);
select is((select count(*)::integer from public.groups where name in ('X', 'Mal')), 0, 'a rejected save leaves no group behind');

-- ---------------------------------------------------------------------------
-- Update: replaces the slots, keeping the rows that did not change
-- ---------------------------------------------------------------------------

insert into kept select s.id from public.schedules s join saved on saved.id = s.group_id where s.weekday = 1;
select lives_ok(
  $$select public.save_group('Nivel 3 tarde', gym, 'competitive', coach,
      '[{"weekday":1,"starts_at":"16:00","ends_at":"17:30"},{"weekday":6,"starts_at":"09:00","ends_at":"11:00"}]',
      3::smallint, saved.id) from fx, saved$$,
  'admin updates the group'
);
select results_eq(
  $$select weekday::integer, s.id in (select id from kept) from public.schedules s join saved on saved.id = s.group_id order by weekday$$,
  $$values (1, true), (6, false)$$,
  'the unchanged slot keeps its row, the removed one is gone and the new one is added'
);
select throws_ok(
  $$select public.save_group('X', gym, 'competitive', coach, slots, 2::smallint, '00000000-0000-0000-0000-000000005fff') from fx$$,
  'P0002', null, 'unknown group: reported'
);

-- ---------------------------------------------------------------------------
-- Delete
-- ---------------------------------------------------------------------------

insert into public.enrollments (athlete_id, discipline_id, modality, level)
select '00000000-0000-0000-0000-0000000051bb', gym, 'competitive', 3 from fx;
select lives_ok(
  $$select public.create_manual_first_month_charge(
      '00000000-0000-0000-0000-0000000051bb',
      date_trunc('month', now() at time zone 'America/Bogota')::date, 4, 80000, null, saved.id) from saved$$,
  'an athlete joins the group with a first-month charge'
);
reset role;
select throws_ok(
  $$update public.monthly_charges set group_id = null where athlete_id = '00000000-0000-0000-0000-0000000051bb'$$,
  '42501', null, 'a charge cannot be unlinked from a group that still exists'
);
select throws_ok(
  $$update public.monthly_charges set total_cop = 1 where athlete_id = '00000000-0000-0000-0000-0000000051bb'$$,
  '42501', null, 'the amount stays frozen'
);
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000051aa","role":"authenticated"}';
select lives_ok($$delete from public.groups g using saved where g.id = saved.id$$, 'admin deletes a group with athletes');
select is((select count(*)::integer from public.schedules s join saved on saved.id = s.group_id), 0, 'its slots are gone');
select is((select count(*)::integer from public.athlete_group_memberships m join saved on saved.id = m.group_id), 0, 'its memberships are gone');
select results_eq(
  $$select total_cop, group_id from public.monthly_charges where athlete_id = '00000000-0000-0000-0000-0000000051bb'$$,
  $$values (80000, null::uuid)$$,
  'the charge is kept, without the group'
);

select * from finish();
rollback;
