-- P2 / S2 cancel a scheduled plan change (ADR-0013, ADR-0036 direct plan change,
-- ADR-0037 L57): a change applies from next month and the athlete can cancel it before
-- it applies, keeping the plan in force. A first plan that is only scheduled (no plan in
-- force) is not a change and cannot be cancelled. Only the active athlete's own rows;
-- audited by the plan_selections audit trigger; clients call cancel_plan_change() only.
begin;
create extension if not exists pgtap with schema extensions;

select plan(17);

-- ---------------------------------------------------------------------------
-- Fixtures (as the database owner)
--   A = admin ...1a   C = coach ...1c
--   U = athlete with a plan in force and a scheduled change ...1b
--   V = athlete with a plan in force and a scheduled change (another athlete) ...2b
--   N = athlete whose first plan is only scheduled ...3b
--   I = inactive athlete with a scheduled change ...4b
--   P1, P2 = competitive level 2 packages ...1d, ...2d
-- ---------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000001a', 'chg-admin@test.local'),
  ('00000000-0000-0000-0000-00000000001c', 'chg-coach@test.local'),
  ('00000000-0000-0000-0000-00000000001b', 'chg-athlete1@test.local'),
  ('00000000-0000-0000-0000-00000000002b', 'chg-athlete2@test.local'),
  ('00000000-0000-0000-0000-00000000003b', 'chg-athlete3@test.local'),
  ('00000000-0000-0000-0000-00000000004b', 'chg-athlete4@test.local');

insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number) values
  ('00000000-0000-0000-0000-00000000001a', 'admin', 'chgadmin', 'Ada', 'Admin', 'CC', '7501'),
  ('00000000-0000-0000-0000-00000000001c', 'coach', 'chgcoach', 'Carla', 'Coach', 'CC', '8501'),
  ('00000000-0000-0000-0000-00000000001b', 'athlete', 'chgathleteone', 'Ana', 'Uno', 'TI', '9501'),
  ('00000000-0000-0000-0000-00000000002b', 'athlete', 'chgathletetwo', 'Bea', 'Dos', 'TI', '9502'),
  ('00000000-0000-0000-0000-00000000003b', 'athlete', 'chgathletethree', 'Cris', 'Tres', 'TI', '9503'),
  ('00000000-0000-0000-0000-00000000004b', 'athlete', 'chgathletefour', 'Dora', 'Cuatro', 'TI', '9504');

insert into public.enrollments (athlete_id, discipline_id, modality, level)
select a.id, d.id, 'competitive', 2
from public.disciplines d
cross join (values
  ('00000000-0000-0000-0000-00000000001b'::uuid),
  ('00000000-0000-0000-0000-00000000002b'::uuid),
  ('00000000-0000-0000-0000-00000000003b'::uuid),
  ('00000000-0000-0000-0000-00000000004b'::uuid)
) as a (id)
where d.name = 'Gimnasia artística';

insert into public.packages (id, discipline_id, modality, level, name, classes_per_month, price_cop)
select p.id, d.id, 'competitive', 2, p.name, p.classes, p.price
from public.disciplines d
cross join (values
  ('00000000-0000-0000-0000-00000000001d'::uuid, 'Cambio prueba 31', 31, 180000),
  ('00000000-0000-0000-0000-00000000002d'::uuid, 'Cambio prueba 33', 33, 240000)
) as p (id, name, classes, price)
where d.name = 'Gimnasia artística';

create temp table fx as
select public.bogota_month(now()) as this_month,
       (public.bogota_month(now()) + interval '1 month')::date as next_month;
grant select on fx to authenticated;

insert into public.plan_selections (athlete_id, package_id, personalized_qty, effective_month)
select s.athlete_id, s.package_id, s.qty, case when s.next then fx.next_month else fx.this_month end
from fx
cross join (values
  ('00000000-0000-0000-0000-00000000001b'::uuid, '00000000-0000-0000-0000-00000000001d'::uuid, 0, false),
  ('00000000-0000-0000-0000-00000000001b'::uuid, '00000000-0000-0000-0000-00000000002d'::uuid, 2, true),
  ('00000000-0000-0000-0000-00000000002b'::uuid, '00000000-0000-0000-0000-00000000001d'::uuid, 0, false),
  ('00000000-0000-0000-0000-00000000002b'::uuid, '00000000-0000-0000-0000-00000000002d'::uuid, 0, true),
  ('00000000-0000-0000-0000-00000000003b'::uuid, '00000000-0000-0000-0000-00000000001d'::uuid, 0, true),
  ('00000000-0000-0000-0000-00000000004b'::uuid, '00000000-0000-0000-0000-00000000001d'::uuid, 0, false),
  ('00000000-0000-0000-0000-00000000004b'::uuid, '00000000-0000-0000-0000-00000000002d'::uuid, 0, true)
) as s (athlete_id, package_id, qty, next);

update public.profiles set status = 'inactive', status_reason_kind = 'injury'
where id = '00000000-0000-0000-0000-00000000004b';

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------

select ok(
  has_function_privilege('authenticated', 'public.cancel_plan_change()', 'execute'),
  'authenticated can call cancel_plan_change()'
);
select ok(
  not has_function_privilege('anon', 'public.cancel_plan_change()', 'execute'),
  'anon cannot call cancel_plan_change()'
);
select ok(
  (select p.prosecdef from pg_proc p where p.oid = 'public.cancel_plan_change()'::regprocedure),
  'cancel_plan_change() is SECURITY DEFINER (athletes cannot delete plan_selections directly)'
);

-- ---------------------------------------------------------------------------
-- Only an active athlete
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000001a","role":"authenticated"}';
select throws_ok($$select public.cancel_plan_change()$$, '42501', null, 'an admin cannot use cancel_plan_change()');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000001c","role":"authenticated"}';
select throws_ok($$select public.cancel_plan_change()$$, '42501', null, 'a coach cannot use cancel_plan_change()');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000004b","role":"authenticated"}';
select throws_ok($$select public.cancel_plan_change()$$, '42501', null, 'an inactive athlete cannot cancel');
reset role;

select is(
  (select count(*)::int from public.plan_selections
   where athlete_id = '00000000-0000-0000-0000-00000000004b' and effective_month = (select next_month from fx)),
  1, 'a rejected call keeps the scheduled change'
);

-- ---------------------------------------------------------------------------
-- U cancels her scheduled change
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000001b","role":"authenticated"}';
select is(public.cancel_plan_change(), (select next_month from fx), 'U: returns the month of the cancelled change');
select is(
  (select count(*)::int from public.plan_selections
   where athlete_id = '00000000-0000-0000-0000-00000000001b' and effective_month = (select next_month from fx)),
  0, 'U: the scheduled change is gone'
);
select is(
  (public.plan_in_force('00000000-0000-0000-0000-00000000001b', (select next_month from fx))).package_id,
  '00000000-0000-0000-0000-00000000001d'::uuid, 'U: next month keeps the plan in force (it carries over)'
);
select throws_ok(
  $$select public.cancel_plan_change()$$, 'P0002', null, 'U: nothing left to cancel'
);
reset role;

select is(
  (select count(*)::int from public.plan_selections
   where athlete_id = '00000000-0000-0000-0000-00000000002b' and effective_month = (select next_month from fx)),
  1, 'V: another athlete''s scheduled change is untouched'
);
select is(
  (select count(*)::int from public.audit_log
   where entity = 'plan_selections' and action = 'delete'
     and actor_id = '00000000-0000-0000-0000-00000000001b'),
  1, 'U: the cancellation is audited with her as the actor'
);

-- ---------------------------------------------------------------------------
-- N: a first plan that is only scheduled is not a change
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000003b","role":"authenticated"}';
select throws_ok(
  $$select public.cancel_plan_change()$$, '23514', null,
  'N: a scheduled first plan (no plan in force) cannot be cancelled'
);
reset role;

select is(
  (select count(*)::int from public.plan_selections where athlete_id = '00000000-0000-0000-0000-00000000003b'),
  1, 'N: her scheduled first plan stays'
);

-- ---------------------------------------------------------------------------
-- The change can be made again after cancelling (choose_plan still applies next month)
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000001b","role":"authenticated"}';
select is(
  (public.choose_plan('00000000-0000-0000-0000-00000000002d', 1)).effective_month,
  (select next_month from fx), 'U: a new change after cancelling applies from next month'
);
select is(
  (select count(*)::int from public.plan_selections where athlete_id = '00000000-0000-0000-0000-00000000001b'),
  2, 'U: the plan in force and the new scheduled change'
);
reset role;

select * from finish();
rollback;
