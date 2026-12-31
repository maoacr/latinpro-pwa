-- P5 (ADR-0037 L59, L64): automatic first-month charge of an athlete who joins after
-- payment_due_end_day (package price / classes per month x classes left in her group's
-- schedule from her join date to month end, capped at the package), her group
-- (set_athlete_group) and the admin's adjustment with a required reason.
begin;
create extension if not exists pgtap with schema extensions;

select plan(98);

-- ---------------------------------------------------------------------------
-- Fixtures
--   A = active admin ...61aa   AX = inactive admin ...61ab   C = coach ...61cc
--   Athletes ...6101 to ...6132, recreational; ...6120 also competitive level 2
--   Groups (recreational): TT = Tue + Thu ...62a1, MWF = Mon + Wed + Fri ...62a2,
--     SUN = Sunday ...62a3, NONE = no schedule ...62a4;  L2 = level 2, Sat x2 ...62a5
--   Packages (recreational): P8 = 8 classes 180.000 ...6308, P12 = 12 classes 245.000 ...6312;
--     PL2 = level 2, 8 classes 200.000 ...6302
-- Calendar: 2031-01-01 is a Wednesday, 2031-02-01 a Saturday, 2032 is a leap year.
-- ---------------------------------------------------------------------------

create function pg_temp.athlete(p_number integer) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-00000000' || p_number)::uuid;
$$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000061aa', 'p5-admin@test.local'),
  ('00000000-0000-0000-0000-0000000061ab', 'p5-admin-off@test.local'),
  ('00000000-0000-0000-0000-0000000061cc', 'p5-coach@test.local');
insert into auth.users (id, email)
select pg_temp.athlete(n), 'p5-athlete-' || n || '@test.local' from generate_series(6101, 6132) n;

insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number) values
  ('00000000-0000-0000-0000-0000000061aa', 'admin', 'pfiveadmin', 'Ada', 'Admin', 'CC', '610001'),
  ('00000000-0000-0000-0000-0000000061ab', 'admin', 'pfiveadminoff', 'Ana', 'Inactiva', 'CC', '610002'),
  ('00000000-0000-0000-0000-0000000061cc', 'coach', 'pfivecoach', 'Carla', 'Coach', 'CC', '610003');
insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number)
select pg_temp.athlete(n), 'athlete', 'pfiveathlete' || n, 'Bea', 'Atleta', 'TI', '61' || n
from generate_series(6101, 6132) n;
update public.profiles set status = 'inactive', status_reason_kind = 'other', status_reason = 'Prueba'
where id = '00000000-0000-0000-0000-0000000061ab';

insert into public.enrollments (athlete_id, discipline_id, modality)
select pg_temp.athlete(n), d.id, 'recreational'
from generate_series(6101, 6132) n, public.disciplines d where d.name = 'Gimnasia artística';
insert into public.enrollments (athlete_id, discipline_id, modality, level)
select pg_temp.athlete(6120), d.id, 'competitive', 2 from public.disciplines d where d.name = 'Gimnasia artística';

insert into public.packages (id, discipline_id, modality, level, name, classes_per_month, price_cop)
select p.id, d.id, p.modality::public.modality, p.level, p.name, p.classes, p.price
from public.disciplines d
cross join (values
  ('00000000-0000-0000-0000-000000006308'::uuid, 'recreational', null::smallint, 'P5 ocho', 8, 180000),
  ('00000000-0000-0000-0000-000000006312'::uuid, 'recreational', null::smallint, 'P5 doce', 12, 245000),
  ('00000000-0000-0000-0000-000000006302'::uuid, 'competitive', 2::smallint, 'P5 nivel dos', 8, 200000)
) as p (id, modality, level, name, classes, price)
where d.name = 'Gimnasia artística';

insert into public.groups (id, name, discipline_id, levels, recreational, coach_id)
select g.id, g.name, d.id, g.levels::smallint[], g.recreational, '00000000-0000-0000-0000-0000000061cc'
from public.disciplines d
cross join (values
  ('00000000-0000-0000-0000-0000000062a1'::uuid, 'Mar y jue', '{}'::smallint[], true),
  ('00000000-0000-0000-0000-0000000062a2'::uuid, 'Lun, mié y vie', '{}'::smallint[], true),
  ('00000000-0000-0000-0000-0000000062a3'::uuid, 'Domingo', '{}'::smallint[], true),
  ('00000000-0000-0000-0000-0000000062a4'::uuid, 'Sin horario', '{}'::smallint[], true),
  ('00000000-0000-0000-0000-0000000062a5'::uuid, 'Nivel 2 doble', '{2}'::smallint[], false)
) as g (id, name, levels, recreational)
where d.name = 'Gimnasia artística';

insert into public.schedules (group_id, weekday, starts_at, ends_at) values
  ('00000000-0000-0000-0000-0000000062a1', 2, '16:00', '17:30'),
  ('00000000-0000-0000-0000-0000000062a1', 4, '16:00', '17:30'),
  ('00000000-0000-0000-0000-0000000062a2', 1, '16:00', '17:30'),
  ('00000000-0000-0000-0000-0000000062a2', 3, '16:00', '17:30'),
  ('00000000-0000-0000-0000-0000000062a2', 5, '16:00', '17:30'),
  ('00000000-0000-0000-0000-0000000062a3', 7, '09:00', '10:30'),
  ('00000000-0000-0000-0000-0000000062a5', 6, '08:00', '09:30'),
  ('00000000-0000-0000-0000-0000000062a5', 6, '10:00', '11:30');

update public.settings set value = '5' where key = 'payment_due_end_day';
update public.settings set value = '45000' where key = 'personalized_unit_price_cop';

-- The internal *_at functions run as the owner with the caller's claims.
create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.join_group(p_number integer, p_group text, p_at timestamptz) returns void language plpgsql as $$
begin
  perform pg_temp.act_as('00000000-0000-0000-0000-0000000061aa');
  perform public.set_athlete_group_at(
    pg_temp.athlete(p_number), ('00000000-0000-0000-0000-0000000062' || p_group)::uuid, p_at
  );
end;
$$;
create function pg_temp.choose(p_number integer, p_package text, p_qty integer, p_at timestamptz) returns date
language plpgsql as $$
begin
  perform pg_temp.act_as(pg_temp.athlete(p_number));
  return (public.choose_plan_at(('00000000-0000-0000-0000-00000000' || p_package)::uuid, p_qty, p_at)).effective_month;
end;
$$;
-- "kind classes total" of her charge for a month; null without a charge.
create function pg_temp.charge(p_number integer, p_period date) returns text language sql as $$
  select concat_ws(' ', c.kind, coalesce(c.classes_included::text, '-'), c.total_cop)
  from public.monthly_charges c where c.athlete_id = pg_temp.athlete(p_number) and c.period = p_period;
$$;

-- ---------------------------------------------------------------------------
-- Amount (same cases as src/lib/payments/first-month.test.ts)
-- ---------------------------------------------------------------------------

select is(public.prorated_amount_cop(180000, 8, 5), 112500, 'amount: 5 of 8 classes of 180.000');
select is(public.prorated_amount_cop(245000, 12, 5), 102083, 'amount: 102.083,33 rounds down to the peso');
select is(public.prorated_amount_cop(200000, 12, 7), 116667, 'amount: 116.666,67 rounds up to the peso');
select is(public.prorated_amount_cop(100001, 2, 1), 50001, 'amount: half a peso rounds up');
select is(public.prorated_amount_cop(180000, 8, 8), 180000, 'amount: every class is the full price');
select is(public.prorated_amount_cop(180000, 8, 13), 180000, 'amount: never more than the package');

-- ---------------------------------------------------------------------------
-- Classes left: months of 28, 29, 30 and 31 days, first and last day included
-- ---------------------------------------------------------------------------

select results_eq(
  $$select public.group_sessions_between(('00000000-0000-0000-0000-0000000062' || g)::uuid, f, t)
    from (values
      ('a1', date '2031-01-06', date '2031-01-31', 1), ('a2', '2031-01-06', '2031-01-31', 2),
      ('a1', '2031-02-06', '2031-02-28', 3), ('a1', '2031-02-01', '2031-02-28', 4),
      ('a1', '2032-02-06', '2032-02-29', 5), ('a3', '2032-02-29', '2032-02-29', 6),
      ('a1', '2031-04-06', '2031-04-30', 7), ('a2', '2031-04-30', '2031-04-30', 8),
      ('a1', '2031-01-31', '2031-01-31', 9), ('a2', '2031-01-31', '2031-01-31', 10),
      ('a5', '2031-01-06', '2031-01-31', 11), ('a4', '2031-01-06', '2031-01-31', 12)
    ) as c (g, f, t, n) order by n$$,
  $$values (8), (12), (7), (8), (6), (1), (7), (1), (0), (1), (6), (0)$$,
  'classes between two dates, both included; two slots on a day are two classes; no schedule is 0'
);

-- ---------------------------------------------------------------------------
-- Joining after the due window
-- ---------------------------------------------------------------------------

select pg_temp.join_group(6101, 'a1', '2031-01-16 10:00:00-05');
select is(pg_temp.choose(6101, '6308', 0, '2031-01-16 11:00:00-05'), '2031-02-01'::date,
  'day 16: her package applies in full from next month');
select is(pg_temp.charge(6101, '2031-01-01'), 'prorated 5 112500', 'day 16: 5 classes left of 8 are charged now');
select results_eq(
  $$select package_id, package_name, package_classes_per_month, package_price_cop, personalized_qty,
           personalized_amount_cop, plan_selection_id, group_id, note, created_by
    from public.monthly_charges where athlete_id = pg_temp.athlete(6101)$$,
  $$values ('00000000-0000-0000-0000-000000006308'::uuid, 'P5 ocho'::text, 8, 180000, 0, 0, null::uuid,
            '00000000-0000-0000-0000-0000000062a1'::uuid, null::text, null::uuid)$$,
  'the charge freezes the package and keeps the group'
);
select results_eq(
  $$select p.status::text, p.manual, e.action
    from public.payments p join public.payment_events e on e.payment_id = p.id
    where p.athlete_id = pg_temp.athlete(6101)$$,
  $$values ('pending'::text, false, 'created'::text)$$,
  'with one pending payment and its creation event'
);

-- Repeated choices
select is(pg_temp.choose(6101, '6312', 2, '2031-01-20 11:00:00-05'), '2031-02-01'::date,
  'choosing again changes the plan of next month');
select is(pg_temp.charge(6101, '2031-01-01'), 'prorated 5 112500', 'and leaves the first-month charge as it was');
select is(pg_temp.choose(6101, '6312', 2, '2031-01-20 11:00:00-05'), '2031-02-01'::date, 'the same choice twice is accepted');
select is(
  (select count(*)::int from public.payments where athlete_id = pg_temp.athlete(6101)), 1,
  'repeated choices never add a charge or a payment'
);
update public.packages set price_cop = 999000 where id = '00000000-0000-0000-0000-000000006308';
select is(pg_temp.charge(6101, '2031-01-01'), 'prorated 5 112500', 'a new package price does not change the charge');
update public.packages set price_cop = 180000 where id = '00000000-0000-0000-0000-000000006308';
select public.create_monthly_charges('2031-01-01');
select is(pg_temp.charge(6101, '2031-01-01'), 'prorated 5 112500', 'the monthly job skips the month already charged');
select public.create_monthly_charges('2031-02-01');
select is(pg_temp.charge(6101, '2031-02-01'), 'plan - 335000',
  'on day 1 she is charged the full plan, with her 2 personalized classes');

-- Day 5, day 6 and the last day
select pg_temp.join_group(6102, 'a1', '2031-01-05 10:00:00-05');
select is(pg_temp.choose(6102, '6308', 0, '2031-01-05 11:00:00-05'), '2031-01-01'::date, 'day 5: applies this month');
select is(pg_temp.charge(6102, '2031-01-01'), 'plan - 180000', 'day 5: the full package is charged');
select pg_temp.join_group(6103, 'a1', '2031-01-06 10:00:00-05');
select is(pg_temp.choose(6103, '6312', 0, '2031-01-06 11:00:00-05'), '2031-02-01'::date, 'day 6: applies next month');
select is(pg_temp.charge(6103, '2031-01-01'), 'prorated 8 163333', 'day 6: 8 classes left of 12 are charged');
select pg_temp.join_group(6104, 'a2', '2031-01-31 10:00:00-05');
select is(pg_temp.choose(6104, '6308', 0, '2031-01-31 20:00:00-05'), '2031-02-01'::date, 'last day: applies next month');
select is(pg_temp.charge(6104, '2031-01-01'), 'prorated 1 22500', 'last day with a class: one class is charged');
select pg_temp.join_group(6105, 'a1', '2031-01-31 10:00:00-05');
select is(pg_temp.choose(6105, '6308', 0, '2031-01-31 11:00:00-05'), '2031-02-01'::date,
  'last day without a class: the choice still works');
select is(pg_temp.charge(6105, '2031-01-01'), null, 'last day without a class: nothing is charged');

-- Bogotá midnight (UTC-5)
select pg_temp.join_group(6106, 'a1', '2031-01-06 04:59:59+00');
select is(pg_temp.choose(6106, '6308', 0, '2031-01-06 04:59:59+00'), '2031-01-01'::date,
  '23:59:59 of day 5 in Bogotá is still day 5');
select pg_temp.join_group(6107, 'a1', '2031-01-06 05:00:00+00');
select is(pg_temp.choose(6107, '6308', 0, '2031-01-06 05:00:00+00'), '2031-02-01'::date,
  '00:00 of day 6 in Bogotá is day 6');
select pg_temp.join_group(6108, 'a2', '2031-02-01 04:59:59+00');
select is(pg_temp.choose(6108, '6308', 0, '2031-02-01 04:59:59+00'), '2031-02-01'::date,
  '23:59:59 of January 31 in Bogotá is still January');
select is(pg_temp.charge(6108, '2031-01-01'), 'prorated 1 22500', 'and January''s last class is charged');

-- Capped at the package (12 classes left, package of 8), February of 28 and 29 days
select pg_temp.join_group(6109, 'a2', '2031-01-06 10:00:00-05');
select pg_temp.choose(6109, '6308', 3, '2031-01-06 11:00:00-05');
select is(pg_temp.charge(6109, '2031-01-01'), 'prorated 8 180000',
  'more classes left than the package: the package, without the personalized classes');
select pg_temp.join_group(6110, 'a1', '2031-02-06 10:00:00-05');
select pg_temp.choose(6110, '6308', 0, '2031-02-06 11:00:00-05');
select is(pg_temp.charge(6110, '2031-02-01'), 'prorated 7 157500', 'February of 28 days');
select pg_temp.join_group(6111, 'a1', '2032-02-06 10:00:00-05');
select pg_temp.choose(6111, '6308', 0, '2032-02-06 11:00:00-05');
select is(pg_temp.charge(6111, '2032-02-01'), 'prorated 6 135000', 'February of 29 days');

-- The join date rules, not the day of the first login
select pg_temp.join_group(6112, 'a1', '2031-01-16 10:00:00-05');
select pg_temp.choose(6112, '6308', 0, '2031-01-28 11:00:00-05');
select is(pg_temp.charge(6112, '2031-01-01'), 'prorated 5 112500',
  'joined on day 16, first login on day 28: the 5 classes since she joined');
select pg_temp.join_group(6113, 'a1', '2031-01-03 10:00:00-05');
select is(pg_temp.choose(6113, '6308', 1, '2031-01-12 11:00:00-05'), '2031-01-01'::date,
  'joined on day 3, first login on day 12: applies this month');
select is(pg_temp.charge(6113, '2031-01-01'), 'plan - 225000', 'and pays the full plan (L58)');
select pg_temp.join_group(6114, 'a1', '2030-12-20 10:00:00-05');
select is(pg_temp.choose(6114, '6308', 0, '2031-01-12 11:00:00-05'), '2031-02-01'::date,
  'joined in an earlier month, first login after day 5: applies next month');
select is(pg_temp.charge(6114, '2030-12-01'), 'prorated 3 67500', 'and the 3 classes of the month she joined are charged (L64)');
select is(pg_temp.charge(6114, '2031-01-01'), null, 'but not the month she opens the app');

-- First login in a later month: the month she joined is charged, and only that one (L64)
select pg_temp.choose(6114, '6312', 0, '2031-01-20 11:00:00-05');
select is(pg_temp.charge(6114, '2030-12-01'), 'prorated 3 67500', 'choosing again leaves that charge as it was');
select is(
  (select count(*)::int from public.payments where athlete_id = pg_temp.athlete(6114)), 1,
  'and never adds another one'
);
select pg_temp.join_group(6121, 'a1', '2030-12-03 10:00:00-05');
select pg_temp.choose(6121, '6308', 2, '2031-01-12 11:00:00-05');
select is(pg_temp.charge(6121, '2030-12-01'), 'prorated 8 180000',
  'joined on day 3 of an earlier month: the full package of that month, without personalized classes');
select pg_temp.join_group(6122, 'a1', '2030-12-20 10:00:00-05');
select is(pg_temp.choose(6122, '6308', 0, '2031-01-04 11:00:00-05'), '2031-01-01'::date,
  'first login on days 1 to 5 of a later month: the plan applies this month');
select is(pg_temp.charge(6122, '2030-12-01'), 'prorated 3 67500', 'the month she joined is charged');
select is(pg_temp.charge(6122, '2031-01-01'), 'plan - 180000', 'and so is this month, in full (L58)');
select pg_temp.join_group(6123, 'a1', '2030-11-20 10:00:00-05');
select pg_temp.choose(6123, '6308', 0, '2031-01-12 11:00:00-05');
select is(pg_temp.charge(6123, '2030-11-01'), 'prorated 3 67500', 'joined two months ago: that month is charged');
select is(
  (select count(*)::int from public.monthly_charges where athlete_id = pg_temp.athlete(6123)), 1,
  'and the months after it are not'
);
select pg_temp.join_group(6124, 'a2', '2030-12-31 10:00:00-05');
select pg_temp.choose(6124, '6308', 0, '2031-01-12 11:00:00-05');
select is(pg_temp.charge(6124, '2030-12-01'), null, 'no classes left in the month she joined: nothing is charged');
select pg_temp.join_group(6125, 'a1', '2030-12-20 10:00:00-05');
select pg_temp.join_group(6125, 'a2', '2031-01-08 10:00:00-05');
select pg_temp.choose(6125, '6308', 0, '2031-01-12 11:00:00-05');
select is(pg_temp.charge(6125, '2030-12-01'), 'prorated 3 67500',
  'a later change of group: the month she joined counts the group she had then');

-- A first-month charge written by the admin, for any month, is never repeated
select pg_temp.join_group(6126, 'a1', '2030-12-20 10:00:00-05');
select public.create_manual_first_month_charge_at(
  pg_temp.athlete(6126), '2030-12-01', 2, 40000, null, null, '2030-12-28 10:00:00-05');
select pg_temp.choose(6126, '6308', 0, '2031-01-12 11:00:00-05');
select is(pg_temp.charge(6126, '2030-12-01'), 'manual_prorated 2 40000', 'the charge of the admin for that month stays');
select pg_temp.join_group(6127, 'a1', '2030-12-20 10:00:00-05');
select public.create_manual_first_month_charge_at(
  pg_temp.athlete(6127), '2031-01-01', 6, 135000, null, null, '2031-01-10 10:00:00-05');
select pg_temp.choose(6127, '6308', 0, '2031-01-12 11:00:00-05');
select is(pg_temp.charge(6127, '2030-12-01'), null,
  'with a charge of the admin for a later month nothing is added');

-- Due date: 5 days after the charge is created, in Bogotá (L64)
select results_eq(
  $$select distinct kind::text, due_on - (now() at time zone 'America/Bogota')::date
    from public.monthly_charges where athlete_id between pg_temp.athlete(6101) and pg_temp.athlete(6128) order by 1$$,
  $$values ('manual_prorated'::text, 5), ('plan', null), ('prorated', 5)$$,
  'a first-month charge is due 5 days after it is created; a monthly plan has no date of its own'
);
insert into public.monthly_charges (athlete_id, period, kind, classes_included, total_cop, created_at) values
  (pg_temp.athlete(6128), '2031-01-01', 'manual_prorated', 1, 1000, '2031-01-30 04:59:59+00'),
  (pg_temp.athlete(6128), '2031-02-01', 'manual_prorated', 1, 1000, '2031-01-30 05:00:00+00');
select results_eq(
  $$select due_on from public.monthly_charges where athlete_id = pg_temp.athlete(6128) order by period$$,
  $$values ('2031-02-03'::date), ('2031-02-04'::date)$$,
  'it counts from the Bogotá day and can fall in the next month'
);
select throws_ok(
  $$update public.monthly_charges set due_on = '2031-12-31' where athlete_id = pg_temp.athlete(6128)$$,
  '428C9', null, 'the due date cannot be written'
);

-- The admin changes the last day to pay from February 2032 on: each month keeps its own
insert into public.payment_due_days (from_month, last_day) values ('2032-02-01', 10);
select pg_temp.join_group(6129, 'a1', '2032-01-08 10:00:00-05');
select is(pg_temp.choose(6129, '6308', 0, '2032-01-08 11:00:00-05'), '2032-02-01'::date, 'day 8 of the month before the change: next month');
select is(pg_temp.charge(6129, '2032-01-01'), 'prorated 7 157500', 'and pays the classes left');
select pg_temp.join_group(6130, 'a1', '2032-02-08 10:00:00-05');
select is(pg_temp.choose(6130, '6308', 0, '2032-02-08 11:00:00-05'), '2032-02-01'::date, 'day 8 of a month with day 10: this month');
select is(pg_temp.charge(6130, '2032-02-01'), 'plan - 180000', 'and pays the full package');
select pg_temp.join_group(6131, 'a1', '2032-01-08 10:00:00-05');
select pg_temp.choose(6131, '6308', 0, '2032-02-12 11:00:00-05');
select is(pg_temp.charge(6131, '2032-01-01'), 'prorated 7 157500', 'joined before the change, first login after: the day of the month she joined');
select pg_temp.join_group(6132, 'a1', '2032-02-11 10:00:00-05');
select is(pg_temp.choose(6132, '6308', 0, '2032-02-11 11:00:00-05'), '2032-03-01'::date, 'day 11 is after the new day');
select is(pg_temp.charge(6132, '2032-02-01'), 'prorated 5 112500', 'and pays the classes left');
delete from public.payment_due_days;

-- Without a group (athletes from before this rule) or with a group without schedule
select is(pg_temp.choose(6115, '6308', 0, '2031-01-12 11:00:00-05'), '2031-02-01'::date, 'no group: applies next month');
select is(pg_temp.charge(6115, '2031-01-01'), null, 'no group: nothing is charged automatically');
select pg_temp.join_group(6116, 'a4', '2031-01-12 10:00:00-05');
select pg_temp.choose(6116, '6308', 0, '2031-01-12 11:00:00-05');
select is(pg_temp.charge(6116, '2031-01-01'), null, 'a group without schedule: nothing is charged automatically');

-- A change of group counts each group for its own days: 2 of TT (10 to 19) + 6 of MWF (20 to 31)
select pg_temp.join_group(6117, 'a1', '2031-01-10 10:00:00-05');
select pg_temp.join_group(6117, 'a2', '2031-01-20 10:00:00-05');
select results_eq(
  $$select group_id, from_date, to_date from public.athlete_group_memberships
    where athlete_id = pg_temp.athlete(6117) order by from_date$$,
  $$values ('00000000-0000-0000-0000-0000000062a1'::uuid, '2031-01-10'::date, '2031-01-19'::date),
           ('00000000-0000-0000-0000-0000000062a2'::uuid, '2031-01-20'::date, null::date)$$,
  'changing group ends the previous membership the day before'
);
select pg_temp.choose(6117, '6312', 0, '2031-01-21 11:00:00-05');
select is(pg_temp.charge(6117, '2031-01-01'), 'prorated 8 163333', 'a change of group counts the classes of both');

-- Two enrollments: the group of the package she picks; two slots on Saturdays
select pg_temp.join_group(6120, 'a1', '2031-01-16 10:00:00-05');
select pg_temp.join_group(6120, 'a5', '2031-01-16 10:00:00-05');
select is(
  (select count(*)::int from public.athlete_group_memberships
   where athlete_id = pg_temp.athlete(6120) and to_date is null),
  2, 'an athlete with two modalities has one group in each'
);
select pg_temp.choose(6120, '6302', 0, '2031-01-16 11:00:00-05');
select is(pg_temp.charge(6120, '2031-01-01'), 'prorated 4 100000', 'the group of the chosen package sets the classes');

-- ---------------------------------------------------------------------------
-- set_athlete_group
-- ---------------------------------------------------------------------------

select pg_temp.join_group(6118, 'a1', '2031-01-10 10:00:00-05');
select pg_temp.join_group(6118, 'a1', '2031-01-12 10:00:00-05');
select results_eq(
  $$select group_id, from_date, to_date, created_by from public.athlete_group_memberships
    where athlete_id = pg_temp.athlete(6118)$$,
  $$values ('00000000-0000-0000-0000-0000000062a1'::uuid, '2031-01-10'::date, null::date,
            '00000000-0000-0000-0000-0000000061aa'::uuid)$$,
  'the same group again changes nothing'
);
select pg_temp.join_group(6119, 'a1', '2031-01-10 10:00:00-05');
select pg_temp.join_group(6119, 'a2', '2031-01-10 18:00:00-05');
select results_eq(
  $$select group_id, from_date, to_date from public.athlete_group_memberships
    where athlete_id = pg_temp.athlete(6119)$$,
  $$values ('00000000-0000-0000-0000-0000000062a2'::uuid, '2031-01-10'::date, null::date)$$,
  'a group corrected the same day leaves no trace of the wrong one in her groups'
);

select pg_temp.act_as('00000000-0000-0000-0000-0000000061aa');
set local role authenticated;
select throws_ok(
  $$select public.set_athlete_group('00000000-0000-0000-0000-000000006118', '00000000-0000-0000-0000-0000000062a5')$$,
  '23514', null, 'a group that matches no enrollment is refused'
);
select throws_ok(
  $$select public.set_athlete_group('00000000-0000-0000-0000-000000006118', '00000000-0000-0000-0000-0000000062ff')$$,
  'P0002', null, 'an unknown group is refused'
);
select throws_ok(
  $$select public.set_athlete_group('00000000-0000-0000-0000-0000000061cc', '00000000-0000-0000-0000-0000000062a1')$$,
  '23514', null, 'only athletes have a group'
);
select lives_ok(
  $$select public.set_athlete_group('00000000-0000-0000-0000-000000006115', '00000000-0000-0000-0000-0000000062a1')$$,
  'the admin gives a group to an athlete who had none'
);
select pg_temp.act_as('00000000-0000-0000-0000-000000006118');
select throws_ok(
  $$select public.set_athlete_group('00000000-0000-0000-0000-000000006118', '00000000-0000-0000-0000-0000000062a2')$$,
  '42501', null, 'an athlete cannot set her group'
);
select pg_temp.act_as('00000000-0000-0000-0000-0000000061ab');
select throws_ok(
  $$select public.set_athlete_group('00000000-0000-0000-0000-000000006118', '00000000-0000-0000-0000-0000000062a2')$$,
  '42501', null, 'an inactive admin cannot either'
);
reset role;
select is(
  (select from_date from public.athlete_group_memberships where athlete_id = pg_temp.athlete(6115)),
  (now() at time zone 'America/Bogota')::date, 'set_athlete_group starts today in Bogotá'
);

-- ---------------------------------------------------------------------------
-- adjust_first_month_charge
-- ---------------------------------------------------------------------------

create function pg_temp.adjust(p_number integer, p_period date, p_classes integer, p_amount integer, p_reason text)
returns text language sql as $$
  select concat_ws(' ', a.kind, a.classes_included, a.total_cop)
  from public.monthly_charges c
  cross join lateral public.adjust_first_month_charge(c.id, p_classes, p_amount, p_reason) a
  where c.athlete_id = ('00000000-0000-0000-0000-00000000' || p_number)::uuid and c.period = p_period;
$$;

select pg_temp.act_as('00000000-0000-0000-0000-0000000061aa');
set local role authenticated;
select throws_ok($$select pg_temp.adjust(6101, '2031-01-01', 4, 90000, '  ')$$, '23514', null, 'a reason is required');
select throws_ok($$select pg_temp.adjust(6101, '2031-01-01', 0, 90000, 'x')$$, '23514', null, 'classes must be more than 0');
select throws_ok($$select pg_temp.adjust(6101, '2031-01-01', 4, 0, 'x')$$, '23514', null, 'the amount must be more than 0');
select throws_ok($$select pg_temp.adjust(6101, '2031-01-01', 5, 112500, 'x')$$, '23514', null, 'something must change');
select throws_ok($$select pg_temp.adjust(6101, '2031-01-01', 4, 90000, repeat('a', 501))$$, '23514', null,
  'a reason over 500 characters is refused');
select throws_ok($$select pg_temp.adjust(6101, '2031-02-01', 4, 90000, 'x')$$, '23514', null,
  'a normal monthly charge cannot be adjusted');
select throws_ok(
  $$select public.adjust_first_month_charge('00000000-0000-0000-0000-0000000062ff', 4, 90000, 'x')$$,
  'P0002', null, 'an unknown charge is refused'
);
select is(pg_temp.adjust(6101, '2031-01-01', 4, 90000, ' Festivo el 23 '), 'prorated 4 90000',
  'the admin adjusts classes and amount');
select is(pg_temp.adjust(6101, '2031-01-01', 4, 85000, 'Descuento'), 'prorated 4 85000', 'and only the amount');
select results_eq(
  $$select previous_classes, previous_total_cop, new_classes, new_total_cop, reason, actor_id
    from public.charge_adjustments order by id$$,
  $$values (5, 112500, 4, 90000, 'Festivo el 23'::text, '00000000-0000-0000-0000-0000000061aa'::uuid),
           (4, 90000, 4, 85000, 'Descuento', '00000000-0000-0000-0000-0000000061aa'::uuid)$$,
  'every adjustment keeps before, after, reason and who'
);
select results_eq(
  $$select actor_id, details -> 'old' ->> 'total_cop', details -> 'new' ->> 'total_cop', details ->> 'reason'
    from public.audit_log where action = 'charge.adjusted' order by id$$,
  $$values ('00000000-0000-0000-0000-0000000061aa'::uuid, '112500'::text, '90000'::text, 'Festivo el 23'::text),
           ('00000000-0000-0000-0000-0000000061aa'::uuid, '90000', '85000', 'Descuento')$$,
  'and is in the audit log'
);

select pg_temp.act_as('00000000-0000-0000-0000-000000006101');
select throws_ok(
  $$select public.adjust_first_month_charge((select id from public.monthly_charges where period = '2031-01-01'), 1, 1, 'x')$$,
  '42501', null, 'the athlete cannot adjust her charge'
);
select is((select count(*)::int from public.charge_adjustments), 0, 'nor read the reasons');
select results_eq(
  $$select classes_included, total_cop from public.monthly_charges where period = '2031-01-01'$$,
  $$values (4, 85000)$$, 'she sees the adjusted charge'
);
reset role;

select is(
  (select due_on from public.monthly_charges where athlete_id = pg_temp.athlete(6101) and period = '2031-01-01'),
  (now() at time zone 'America/Bogota')::date + 5, 'an adjustment does not move the due date'
);
select throws_ok(
  $$update public.monthly_charges set created_at = created_at + interval '9 days'
    where athlete_id = pg_temp.athlete(6101) and period = '2031-01-01'$$,
  '42501', null, 'nor can the creation date move it'
);
select throws_ok(
  $$update public.monthly_charges set total_cop = 1 where athlete_id = pg_temp.athlete(6101) and period = '2031-01-01'$$,
  '42501', null, 'a charge cannot be changed without an adjustment, not even by the owner'
);
select throws_ok(
  $$update public.charge_adjustments set reason = 'otro'$$, '42501', null, 'adjustments cannot be edited'
);

select pg_temp.act_as('00000000-0000-0000-0000-0000000061aa');
select public.confirm_manual_payment(
  (select p.id from public.payments p join public.monthly_charges c on c.id = p.charge_id
   where c.athlete_id = pg_temp.athlete(6101) and c.period = '2031-01-01'), 'Efectivo');
select throws_ok($$select pg_temp.adjust(6101, '2031-01-01', 3, 60000, 'Tarde')$$, '23514', null,
  'a paid charge cannot be adjusted');

delete from public.groups where id = '00000000-0000-0000-0000-0000000062a1';
select results_eq(
  $$select kind::text, group_id, total_cop from public.monthly_charges
    where athlete_id = pg_temp.athlete(6103) and period = '2031-01-01'$$,
  $$values ('prorated'::text, null::uuid, 163333)$$, 'deleting the group keeps the charge'
);

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

select ok(
  not has_function_privilege('authenticated', 'public.set_athlete_group_at(uuid, uuid, timestamptz)', 'execute')
  and not has_function_privilege('authenticated', 'public.choose_plan_at(uuid, integer, timestamptz)', 'execute')
  and not has_function_privilege('authenticated', 'public.create_prorated_charge(uuid, date, public.packages, uuid, integer)', 'execute')
  and not has_function_privilege('authenticated', 'public.first_month_attendance(uuid, uuid, public.modality, smallint, date)', 'execute')
  and not has_function_privilege('authenticated', 'public.group_sessions_between(uuid, date, date)', 'execute')
  and not has_function_privilege('anon', 'public.set_athlete_group(uuid, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.adjust_first_month_charge(uuid, integer, integer, text)', 'execute')
  and not has_table_privilege('anon', 'public.charge_adjustments', 'select')
  and not has_table_privilege('authenticated', 'public.charge_adjustments', 'insert'),
  'clients only reach set_athlete_group, adjust_first_month_charge and, to read, charge_adjustments'
);

select * from finish();
rollback;
