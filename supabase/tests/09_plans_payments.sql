-- P1 / S1 plans, charges, payments and personalized credits (ADR-0009, 0012, 0013, 0014,
-- 0028, 0034, 0036, 0037): plan in force, the day-1 charge job with frozen prices, the
-- payment status machine with its guards and append-only events, the credits ledger with
-- returned credits usable in the same or next month, the private receipts bucket, RLS
-- (athlete own, admin all, coach none) and grants (anon none).
-- Owner answers (ADR-0037 L57): bought credits are written only when the payment is
-- confirmed; manual confirmation also from to_confirm; receipts limited by the
-- receipt_max_bytes setting. L58: a first plan chosen on days 1-5 applies to the current
-- month and is charged right away, after day 5 from next month; the admin creates a
-- manual first-month charge (classes, amount, group) for an athlete joining after day 5;
-- athlete_group_memberships.
begin;
create extension if not exists pgtap with schema extensions;

select plan(182);

-- ---------------------------------------------------------------------------
-- Fixtures (as the database owner)
--   A = active admin ...0a     C = coach ...c1
--   U = athlete, competitive level 3 ...b1
--   V = athlete, recreational ...b2
--   W = inactive athlete, competitive level 3 ...b3
--   X, Y, Z = new athletes (no plan yet), competitive level 3 ...b4, ...b5, ...b6
--   C2 = coach ...c2    G1 = C's group ...f1    G2 = C2's group ...f2
--   G3 = C's recreational group ...f3 (matches no enrollment of Z)
--   P3 = competitive level 3 package ...d3     PR = recreational package ...d4
--   T4 = active tier of 4 classes ...e4        T6 = inactive tier of 6 classes ...e6
-- ---------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'pay-admin@test.local'),
  ('00000000-0000-0000-0000-0000000000c1', 'pay-coach@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'pay-athlete1@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'pay-athlete2@test.local'),
  ('00000000-0000-0000-0000-0000000000b3', 'pay-athlete3@test.local'),
  ('00000000-0000-0000-0000-0000000000b4', 'pay-athlete4@test.local'),
  ('00000000-0000-0000-0000-0000000000b5', 'pay-athlete5@test.local'),
  ('00000000-0000-0000-0000-0000000000b6', 'pay-athlete6@test.local'),
  ('00000000-0000-0000-0000-0000000000c2', 'pay-coach2@test.local');

insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number) values
  ('00000000-0000-0000-0000-00000000000a', 'admin', 'payadmin', 'Ada', 'Admin', 'CC', '7401'),
  ('00000000-0000-0000-0000-0000000000c1', 'coach', 'paycoach', 'Carla', 'Coach', 'CC', '8401'),
  ('00000000-0000-0000-0000-0000000000b1', 'athlete', 'payathleteone', 'Ana', 'Uno', 'TI', '9401'),
  ('00000000-0000-0000-0000-0000000000b2', 'athlete', 'payathletetwo', 'Bea', 'Dos', 'TI', '9402'),
  ('00000000-0000-0000-0000-0000000000b3', 'athlete', 'payathletethree', 'Cris', 'Tres', 'TI', '9403'),
  ('00000000-0000-0000-0000-0000000000b4', 'athlete', 'payathletefour', 'Dora', 'Cuatro', 'TI', '9404'),
  ('00000000-0000-0000-0000-0000000000b5', 'athlete', 'payathletefive', 'Eva', 'Cinco', 'TI', '9405'),
  ('00000000-0000-0000-0000-0000000000b6', 'athlete', 'payathletesix', 'Flor', 'Seis', 'TI', '9406'),
  ('00000000-0000-0000-0000-0000000000c2', 'coach', 'paycoachtwo', 'Dina', 'Coach', 'CC', '8402');

update public.profiles set status = 'inactive', status_reason_kind = 'injury'
where id = '00000000-0000-0000-0000-0000000000b3';

insert into public.enrollments (athlete_id, discipline_id, modality, level)
select a.id, d.id, a.modality::public.modality, a.level
from public.disciplines d
cross join (values
  ('00000000-0000-0000-0000-0000000000b1'::uuid, 'competitive', 3::smallint),
  ('00000000-0000-0000-0000-0000000000b2'::uuid, 'recreational', null::smallint),
  ('00000000-0000-0000-0000-0000000000b3'::uuid, 'competitive', 3::smallint),
  ('00000000-0000-0000-0000-0000000000b4'::uuid, 'competitive', 3::smallint),
  ('00000000-0000-0000-0000-0000000000b5'::uuid, 'competitive', 3::smallint),
  ('00000000-0000-0000-0000-0000000000b6'::uuid, 'competitive', 3::smallint)
) as a (id, modality, level)
where d.name = 'Gimnasia artística';

insert into public.packages (id, discipline_id, modality, level, name, classes_per_month, price_cop)
select p.id, d.id, p.modality::public.modality, p.level, p.name, p.classes, p.price
from public.disciplines d
cross join (values
  ('00000000-0000-0000-0000-0000000000d3'::uuid, 'competitive', 3::smallint, 'Pagos prueba N3', 12, 200000),
  ('00000000-0000-0000-0000-0000000000d4'::uuid, 'recreational', null::smallint, 'Pagos prueba Recreativo', 8, 150000)
) as p (id, modality, level, name, classes, price)
where d.name = 'Gimnasia artística';

insert into public.groups (name, id, discipline_id, modality, level, coach_id)
select 'Grupo', g.id, d.id, 'competitive', 3, g.coach_id
from public.disciplines d
cross join (values
  ('00000000-0000-0000-0000-0000000000f1'::uuid, '00000000-0000-0000-0000-0000000000c1'::uuid),
  ('00000000-0000-0000-0000-0000000000f2'::uuid, '00000000-0000-0000-0000-0000000000c2'::uuid)
) as g (id, coach_id)
where d.name = 'Gimnasia artística';

insert into public.groups (name, id, discipline_id, modality, level, coach_id)
select 'Grupo', '00000000-0000-0000-0000-0000000000f3', d.id, 'recreational', null, '00000000-0000-0000-0000-0000000000c1'
from public.disciplines d
where d.name = 'Gimnasia artística';

insert into public.personalized_tiers (id, quantity, price_cop, active) values
  ('00000000-0000-0000-0000-0000000000e4', 4, 160000, true),
  ('00000000-0000-0000-0000-0000000000e6', 6, 200000, false);

update public.settings set value = '45000' where key = 'personalized_unit_price_cop';
update public.settings set value = '12' where key = 'receipt_retention_months';

create temp table fx as
select date_trunc('month', now() at time zone 'America/Bogota')::date as this_month,
       (date_trunc('month', now() at time zone 'America/Bogota') + interval '1 month')::date as next_month;
grant select on fx to public;

-- ---------------------------------------------------------------------------
-- Schema, grants and the cron job
-- ---------------------------------------------------------------------------

select has_table('public', 'plan_selections', 'plan_selections exists');
select has_table('public', 'monthly_charges', 'monthly_charges exists');
select has_table('public', 'payments', 'payments exists');
select has_table('public', 'payment_events', 'payment_events exists');
select has_table('public', 'personalized_credit_entries', 'personalized_credit_entries exists');
select has_table('public', 'athlete_group_memberships', 'athlete_group_memberships exists');

select is_empty(
  $$select table_name, privilege_type from information_schema.role_table_grants
    where grantee = 'anon' and table_schema = 'public'
      and table_name in ('plan_selections', 'monthly_charges', 'payments', 'payment_events',
                         'personalized_credit_entries', 'athlete_group_memberships')$$,
  'anon has no privilege on the payment tables'
);
select ok(
  has_table_privilege('authenticated', 'public.monthly_charges', 'select')
  and not has_table_privilege('authenticated', 'public.monthly_charges', 'insert')
  and not has_table_privilege('authenticated', 'public.monthly_charges', 'update')
  and has_table_privilege('authenticated', 'public.payments', 'select')
  and not has_table_privilege('authenticated', 'public.payments', 'insert')
  and not has_table_privilege('authenticated', 'public.payments', 'update')
  and not has_table_privilege('authenticated', 'public.payments', 'delete')
  and has_table_privilege('authenticated', 'public.payment_events', 'select')
  and not has_table_privilege('authenticated', 'public.payment_events', 'insert'),
  'authenticated only reads charges, payments and events (writes go through the functions)'
);
select is(
  (select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relrowsecurity
     and c.relname in ('plan_selections', 'monthly_charges', 'payments', 'payment_events',
                       'personalized_credit_entries', 'athlete_group_memberships')),
  6, 'RLS is enabled on the six payment and membership tables'
);
select ok(
  has_function_privilege('service_role', 'public.create_monthly_charges(date)', 'execute')
  and not has_function_privilege('authenticated', 'public.create_monthly_charges(date)', 'execute')
  and not has_function_privilege('anon', 'public.create_monthly_charges(date)', 'execute'),
  'only service_role executes create_monthly_charges'
);
select ok(
  has_function_privilege('authenticated', 'public.choose_plan(uuid, integer)', 'execute')
  and has_function_privilege('authenticated', 'public.submit_payment_receipt(uuid, text)', 'execute')
  and has_function_privilege('authenticated', 'public.confirm_payment(uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.reject_payment(uuid, text)', 'execute')
  and has_function_privilege('authenticated', 'public.confirm_manual_payment(uuid, text)', 'execute')
  and has_function_privilege('authenticated', 'public.create_manual_first_month_charge(uuid, date, integer, integer, text, uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.plan_in_force(uuid, date)', 'execute')
  and has_function_privilege('authenticated', 'public.personalized_credit_balance(uuid, date)', 'execute')
  and has_function_privilege('service_role', 'public.confirm_payment(uuid)', 'execute')
  and has_function_privilege('service_role', 'public.personalized_credit_balance(uuid, date)', 'execute'),
  'authenticated and service_role execute the plan, payment and credit functions (they check the caller)'
);
select ok(
  not has_function_privilege('anon', 'public.choose_plan(uuid, integer)', 'execute')
  and not has_function_privilege('anon', 'public.submit_payment_receipt(uuid, text)', 'execute')
  and not has_function_privilege('anon', 'public.confirm_payment(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.reject_payment(uuid, text)', 'execute')
  and not has_function_privilege('anon', 'public.confirm_manual_payment(uuid, text)', 'execute')
  and not has_function_privilege('anon', 'public.create_manual_first_month_charge(uuid, date, integer, integer, text, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.plan_in_force(uuid, date)', 'execute')
  and not has_function_privilege('anon', 'public.personalized_credit_balance(uuid, date)', 'execute')
  and not has_function_privilege('anon', 'public.bogota_month(timestamptz)', 'execute'),
  'anon executes none of them'
);
select ok(
  not has_function_privilege('authenticated', 'public.choose_plan_at(uuid, integer, timestamptz)', 'execute')
  and not has_function_privilege('anon', 'public.choose_plan_at(uuid, integer, timestamptz)', 'execute')
  and not has_function_privilege('authenticated', 'public.create_plan_charge(uuid, date)', 'execute')
  and not has_function_privilege('anon', 'public.create_plan_charge(uuid, date)', 'execute')
  and not has_function_privilege('authenticated',
    'public.create_manual_first_month_charge_at(uuid, date, integer, integer, text, uuid, timestamptz)', 'execute')
  and not has_function_privilege('anon',
    'public.create_manual_first_month_charge_at(uuid, date, integer, integer, text, uuid, timestamptz)', 'execute'),
  'the internal choose_plan_at, create_plan_charge and create_manual_first_month_charge_at are not callable by clients'
);
select results_eq(
  $$select schedule, command, active from cron.job where jobname = 'create-monthly-charges'$$,
  $$values ('5 5 1 * *'::text, 'select public.create_monthly_charges(public.bogota_month(now()))'::text, true)$$,
  'the charge job runs on day 1 at 05:05 UTC (00:05 America/Bogota), once'
);
select results_eq(
  $$select public, allowed_mime_types, file_size_limit from storage.buckets where id = 'receipts'$$,
  $$values (false, array['image/webp', 'image/jpeg', 'image/png', 'application/pdf']::text[], 5242880::bigint)$$,
  'the receipts bucket is private, accepts images and PDF only, with a 5 MB hard ceiling'
);
select results_eq(
  $$select key, value, is_public from public.settings
    where key in ('receipt_max_bytes', 'document_max_bytes') order by key$$,
  $$values ('document_max_bytes'::text, '10485760'::jsonb, true), ('receipt_max_bytes', '5242880'::jsonb, true)$$,
  'file size settings default to 5 MB receipts and 10 MB documents, readable by authenticated'
);
select is(
  public.bogota_month('2030-02-01 03:00:00+00'::timestamptz), '2030-01-01'::date,
  'bogota_month uses the Bogotá date (03:00 UTC on Feb 1 is still January)'
);

-- ---------------------------------------------------------------------------
-- Plan in force
-- ---------------------------------------------------------------------------

insert into public.plan_selections (athlete_id, package_id, personalized_qty, effective_month) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000d3', 0, '2030-01-01'),
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000d3', 4, '2030-03-01'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000d4', 3, '2030-01-01'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000d4', 6, '2030-04-01'),
  ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000d3', 0, '2030-01-01');

select ok(
  (public.plan_in_force('00000000-0000-0000-0000-0000000000b1', '2029-12-01')).id is null,
  'no plan is in force before the first selection'
);
select is(
  (public.plan_in_force('00000000-0000-0000-0000-0000000000b1', '2030-02-01')).personalized_qty, 0,
  'the January selection carries over to February'
);
select is(
  (public.plan_in_force('00000000-0000-0000-0000-0000000000b1', '2030-03-15')).personalized_qty, 4,
  'the March selection is in force from March (any day of the month)'
);
select throws_ok(
  $$insert into public.plan_selections (athlete_id, package_id, personalized_qty, effective_month)
    values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000d3', 0, '2030-02-15')$$,
  '23514', null, 'effective_month must be the first day of a month'
);
select throws_ok(
  $$insert into public.plan_selections (athlete_id, package_id, personalized_qty, effective_month)
    values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000d3', -1, '2030-05-01')$$,
  '23514', null, 'personalized_qty cannot be negative'
);
select throws_ok(
  $$insert into public.plan_selections (athlete_id, package_id, personalized_qty, effective_month)
    values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000d3', 0, '2030-05-01')$$,
  '23514', null, 'only athletes have a plan'
);

-- ---------------------------------------------------------------------------
-- Monthly charges: idempotent, prices frozen
-- ---------------------------------------------------------------------------

set local role service_role;
select is(
  public.create_monthly_charges('2030-01-01'), 2,
  'January: one charge per active athlete with a plan in force (the inactive athlete is skipped)'
);
reset role;

select results_eq(
  $$select package_name, package_classes_per_month, package_price_cop, personalized_qty,
           personalized_unit_price_cop, personalized_tier_id, personalized_amount_cop, total_cop
    from public.monthly_charges
    where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-01-01'$$,
  $$values ('Pagos prueba N3'::text, 12, 200000, 0, 45000, null::uuid, 0, 200000)$$,
  'U January: package snapshot, no personalized classes'
);
select results_eq(
  $$select package_price_cop, personalized_qty, personalized_tier_id, personalized_amount_cop, total_cop
    from public.monthly_charges
    where athlete_id = '00000000-0000-0000-0000-0000000000b2' and period = '2030-01-01'$$,
  $$values (150000, 3, null::uuid, 135000, 285000)$$,
  'V January: 3 personalized classes without a matching tier = unit price x 3'
);

set local role service_role;
select is(public.create_monthly_charges('2030-01-01'), 0, 'a second run creates nothing (idempotent)');
reset role;

select is(
  (select count(*)::int from public.monthly_charges
   where period = '2030-01-01' and athlete_id in ('00000000-0000-0000-0000-0000000000b1',
     '00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000b3')),
  2, 'still one charge per athlete and month'
);

-- Prices change after January.
update public.packages set price_cop = 999999 where id = '00000000-0000-0000-0000-0000000000d3';
update public.settings set value = '50000' where key = 'personalized_unit_price_cop';

set local role service_role;
select is(public.create_monthly_charges('2030-03-01'), 2, 'March charges are created');
select is(public.create_monthly_charges('2030-04-01'), 2, 'April charges are created');
reset role;

select results_eq(
  $$select package_price_cop, personalized_amount_cop, total_cop from public.monthly_charges
    where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-01-01'$$,
  $$values (200000, 0, 200000)$$,
  'the January charge keeps its frozen price after the package price changed'
);
select results_eq(
  $$select package_price_cop, personalized_qty, personalized_tier_id, personalized_amount_cop, total_cop
    from public.monthly_charges
    where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-03-01'$$,
  $$values (999999, 4, '00000000-0000-0000-0000-0000000000e4'::uuid, 160000, 1159999)$$,
  'U March: the current package price and the active tier with exactly 4 classes'
);
select results_eq(
  $$select personalized_unit_price_cop, personalized_amount_cop from public.monthly_charges
    where athlete_id = '00000000-0000-0000-0000-0000000000b2' and period = '2030-03-01'$$,
  $$values (50000, 150000)$$,
  'V March: the unit price configured when the charge is created'
);
select results_eq(
  $$select personalized_qty, personalized_tier_id, personalized_amount_cop from public.monthly_charges
    where athlete_id = '00000000-0000-0000-0000-0000000000b2' and period = '2030-04-01'$$,
  $$values (6, null::uuid, 300000)$$,
  'V April: an inactive tier is ignored (unit price x 6)'
);

set local role service_role;
select throws_ok(
  $$select public.create_monthly_charges('2030-01-15')$$,
  '22023', null, 'the period must be the first day of a month'
);
reset role;

select throws_ok(
  $$update public.monthly_charges set total_cop = 1
    where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-01-01'$$,
  '42501', null, 'a charge cannot be changed once created (frozen)'
);
select is_empty(
  $$select c.id from public.monthly_charges c
    left join public.payments p on p.charge_id = c.id
    left join public.payment_events e on e.payment_id = p.id and e.action = 'created'
      and e.from_status is null and e.to_status = 'pending'
    where c.athlete_id in ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b2')
      and (p.id is null or p.status <> 'pending' or e.id is null)$$,
  'every charge has a pending payment with its creation event'
);
select is_empty(
  $$select id from public.personalized_credit_entries
    where athlete_id in ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b2')
      and kind = 'purchased'$$,
  'creating a charge writes no purchased credits (only a confirmed payment does)'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select throws_ok(
  $$select public.create_monthly_charges('2030-05-01')$$,
  '42501', null, 'A: an admin session cannot run the charge job'
);
reset role;

create temp table pay as
select c.athlete_id, c.period, p.id as payment_id
from public.monthly_charges c join public.payments p on p.charge_id = c.id
where c.athlete_id in ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b2');
grant select on pay to public;

-- Receipt files (as the owner; uploads through the policies are tested below).
insert into storage.objects (bucket_id, name, owner, metadata) values
  ('receipts', '00000000-0000-0000-0000-0000000000b1/2030-01-a.webp', '00000000-0000-0000-0000-0000000000b1',
   '{"mimetype":"image/webp","size":1234,"eTag":"\"etag-a\""}'),
  ('receipts', '00000000-0000-0000-0000-0000000000b1/2030-01-b.webp', '00000000-0000-0000-0000-0000000000b1',
   '{"mimetype":"image/webp","size":2345,"eTag":"\"etag-b\""}'),
  ('receipts', '00000000-0000-0000-0000-0000000000b2/2030-01.pdf', '00000000-0000-0000-0000-0000000000b2',
   '{"mimetype":"application/pdf","size":3456,"eTag":"\"etag-c\""}'),
  ('receipts', '00000000-0000-0000-0000-0000000000b1/2030-03.webp', '00000000-0000-0000-0000-0000000000b1',
   '{"mimetype":"image/webp","size":5242880,"eTag":"\"etag-d\""}'),
  ('receipts', '00000000-0000-0000-0000-0000000000b1/2030-03-big.webp', '00000000-0000-0000-0000-0000000000b1',
   '{"mimetype":"image/webp","size":5242881,"eTag":"\"etag-e\""}'),
  ('receipts', '00000000-0000-0000-0000-0000000000b2/2030-03.pdf', '00000000-0000-0000-0000-0000000000b2',
   '{"mimetype":"application/pdf","size":4567,"eTag":"\"etag-f\""}');

-- ---------------------------------------------------------------------------
-- Status transitions
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select throws_ok(
  $$select public.submit_payment_receipt(
      (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-01-01'),
      '00000000-0000-0000-0000-0000000000b1/2030-01-a.webp')$$,
  '42501', null, 'A: only the athlete submits her receipt'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select throws_ok(
  $$select public.submit_payment_receipt(
      (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-01-01'),
      '00000000-0000-0000-0000-0000000000b2/2030-01.pdf')$$,
  'P0002', null, 'V: another athlete''s payment is not found'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok(
  $$select public.confirm_payment(
      (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-01-01'))$$,
  '42501', null, 'U: an athlete cannot confirm'
);
select throws_ok(
  $$select public.submit_payment_receipt(
      (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-01-01'),
      '00000000-0000-0000-0000-0000000000b2/2030-01.pdf')$$,
  '23514', null, 'U: a receipt outside her own folder is rejected'
);
select throws_ok(
  $$select public.submit_payment_receipt(
      (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-01-01'),
      '00000000-0000-0000-0000-0000000000b1/missing.webp')$$,
  '23514', null, 'U: a receipt file that was not uploaded is rejected'
);
select lives_ok(
  $$select public.submit_payment_receipt(
      (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-01-01'),
      '00000000-0000-0000-0000-0000000000b1/2030-01-a.webp')$$,
  'U: submits her receipt (Pendiente -> Por confirmar)'
);
reset role;

select results_eq(
  $$select status::text, receipt_path, receipt_mime_type, receipt_size_bytes, receipt_checksum,
           submitted_at is not null, receipt_expires_at = submitted_at + interval '12 months'
    from public.payments
    where id = (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-01-01')$$,
  $$values ('to_confirm'::text, '00000000-0000-0000-0000-0000000000b1/2030-01-a.webp'::text, 'image/webp'::text,
            1234::bigint, '"etag-a"'::text, true, true)$$,
  'the receipt metadata, submission date and retention expiry are stored'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok(
  $$select public.submit_payment_receipt(
      (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-01-01'),
      '00000000-0000-0000-0000-0000000000b1/2030-01-b.webp')$$,
  '23514', null, 'U: a payment to confirm does not accept another receipt'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
select throws_ok(
  $$select public.confirm_payment(
      (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-01-01'))$$,
  '42501', null, 'C: a coach cannot confirm'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select throws_ok(
  $$select public.reject_payment(
      (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-01-01'), '  ')$$,
  '23514', null, 'A: rejecting requires a reason (blank)'
);
select throws_ok(
  $$select public.reject_payment(
      (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-01-01'), null)$$,
  '23514', null, 'A: rejecting requires a reason (null)'
);
reset role;

select is(
  (select status::text from public.payments
   where id = (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-01-01')),
  'to_confirm', 'failed rejections left the payment to confirm'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select lives_ok(
  $$select public.reject_payment(
      (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-01-01'),
      'Comprobante ilegible')$$,
  'A: rejects with a reason (Por confirmar -> Pendiente)'
);
reset role;

select results_eq(
  $$select status::text, rejection_reason from public.payments
    where id = (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-01-01')$$,
  $$values ('pending'::text, 'Comprobante ilegible'::text)$$,
  'the rejected payment is pending again and keeps the reason for the athlete'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select throws_ok(
  $$select public.confirm_payment(
      (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-01-01'))$$,
  '23514', null, 'A: a pending payment cannot be confirmed without a receipt (use the manual payment)'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select lives_ok(
  $$select public.submit_payment_receipt(
      (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-01-01'),
      '00000000-0000-0000-0000-0000000000b1/2030-01-b.webp')$$,
  'U: submits a new receipt after the rejection'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select lives_ok(
  $$select public.confirm_payment(
      (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-01-01'))$$,
  'A: confirms (Por confirmar -> Confirmado)'
);
reset role;

select results_eq(
  $$select status::text, manual, confirmed_by, confirmed_at is not null, rejection_reason
    from public.payments
    where id = (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-01-01')$$,
  $$values ('confirmed'::text, false, '00000000-0000-0000-0000-00000000000a'::uuid, true, null::text)$$,
  'the confirmation records the admin and the time'
);
select is_empty(
  $$select id from public.personalized_credit_entries
    where athlete_id = '00000000-0000-0000-0000-0000000000b1' and kind = 'purchased'$$,
  'confirming a charge without personalized classes writes no credits'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select throws_ok(
  $$select public.reject_payment(
      (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-01-01'), 'Tarde')$$,
  '23514', null, 'A: a confirmed payment cannot be rejected'
);
select throws_ok(
  $$select public.confirm_manual_payment(
      (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-01-01'), 'Efectivo')$$,
  '23514', null, 'A: a confirmed payment cannot be confirmed again manually'
);
select throws_ok(
  $$select public.confirm_payment('00000000-0000-0000-0000-0000000000ff')$$,
  'P0002', null, 'A: an unknown payment answers not found'
);
reset role;

select results_eq(
  $$select from_status::text, to_status::text, action, reason, receipt_path, actor_id
    from public.payment_events
    where payment_id = (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-01-01')
    order by id$$,
  $$values
    (null::text, 'pending'::text, 'created'::text, null::text, null::text, null::uuid),
    ('pending', 'to_confirm', 'receipt_submitted', null, '00000000-0000-0000-0000-0000000000b1/2030-01-a.webp',
     '00000000-0000-0000-0000-0000000000b1'::uuid),
    ('to_confirm', 'pending', 'rejected', 'Comprobante ilegible', '00000000-0000-0000-0000-0000000000b1/2030-01-a.webp',
     '00000000-0000-0000-0000-00000000000a'::uuid),
    ('pending', 'to_confirm', 'receipt_submitted', null, '00000000-0000-0000-0000-0000000000b1/2030-01-b.webp',
     '00000000-0000-0000-0000-0000000000b1'::uuid),
    ('to_confirm', 'confirmed', 'confirmed', null, '00000000-0000-0000-0000-0000000000b1/2030-01-b.webp',
     '00000000-0000-0000-0000-00000000000a'::uuid)$$,
  'every transition is recorded in payment_events (who, when, why)'
);
select results_eq(
  $$select action, actor_id from public.audit_log
    where entity = 'payments'
      and entity_id = (select payment_id::text from pay where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-01-01')
    order by id$$,
  $$values ('payment.receipt_submitted'::text, '00000000-0000-0000-0000-0000000000b1'::uuid),
           ('payment.rejected', '00000000-0000-0000-0000-00000000000a'::uuid),
           ('payment.receipt_submitted', '00000000-0000-0000-0000-0000000000b1'::uuid),
           ('payment.confirmed', '00000000-0000-0000-0000-00000000000a'::uuid)$$,
  'the transitions are also in the admin audit log'
);

-- Manual payment (no receipt).
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
select throws_ok(
  $$select public.confirm_manual_payment(
      (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b2' and period = '2030-01-01'), 'Efectivo')$$,
  '42501', null, 'C: a coach cannot register a manual payment'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select throws_ok(
  $$select public.confirm_manual_payment(
      (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b2' and period = '2030-01-01'), ' ')$$,
  '23514', null, 'A: a manual payment requires a note'
);
select lives_ok(
  $$select public.confirm_manual_payment(
      (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b2' and period = '2030-01-01'),
      'Pagó en efectivo en la sede')$$,
  'A: registers a manual payment with a note'
);
select throws_ok(
  $$update public.payments set status = 'pending'
    where id = (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b2' and period = '2030-01-01')$$,
  '42501', null, 'A: payments cannot be changed directly, only through the functions'
);
reset role;

select results_eq(
  $$select status::text, manual, manual_note, receipt_path, confirmed_by
    from public.payments
    where id = (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b2' and period = '2030-01-01')$$,
  $$values ('confirmed'::text, true, 'Pagó en efectivo en la sede'::text, null::text,
            '00000000-0000-0000-0000-00000000000a'::uuid)$$,
  'the manual payment is confirmed, flagged and keeps its note (no receipt)'
);
select results_eq(
  $$select period, quantity, charge_id = (select charge_id from public.payments
      where id = (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b2' and period = '2030-01-01'))
    from public.personalized_credit_entries
    where athlete_id = '00000000-0000-0000-0000-0000000000b2' and kind = 'purchased'$$,
  $$values ('2030-01-01'::date, 3, true)$$,
  'the manual confirmation writes the bought credits for the charge month'
);
select results_eq(
  $$select e.action, e.reason, e.actor_id, a.details ->> 'note'
    from public.payment_events e
    join public.audit_log a on a.entity = 'payments' and a.entity_id = e.payment_id::text
      and a.action = 'payment.manual_confirmed'
    where e.payment_id = (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b2' and period = '2030-01-01')
      and e.action = 'manual_confirmed'$$,
  $$values ('manual_confirmed'::text, 'Pagó en efectivo en la sede'::text,
            '00000000-0000-0000-0000-00000000000a'::uuid, 'Pagó en efectivo en la sede'::text)$$,
  'the manual payment is audited with who, when and why'
);
select throws_ok(
  $$update public.payment_events set reason = 'x'
    where payment_id = (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b2' and period = '2030-01-01')$$,
  '42501', null, 'payment_events cannot be updated (append-only)'
);
select throws_ok(
  $$delete from public.payment_events
    where payment_id = (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b2' and period = '2030-01-01')$$,
  '42501', null, 'payment_events cannot be deleted (append-only)'
);
select throws_ok(
  $$update public.payments set manual = true, manual_note = null
    where id = (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-03-01')$$,
  '23514', null, 'a manual payment without a note is rejected by the table too'
);

-- ---------------------------------------------------------------------------
-- RLS: athlete own, admin all, coach none
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is(
  (select array_agg(distinct athlete_id) from public.monthly_charges),
  array['00000000-0000-0000-0000-0000000000b1'::uuid], 'U reads only her charges'
);
select is(
  (select array_agg(distinct athlete_id) from public.payments),
  array['00000000-0000-0000-0000-0000000000b1'::uuid], 'U reads only her payments'
);
select is(
  (select count(*)::int from public.payment_events e
   where not exists (select 1 from pay where pay.payment_id = e.payment_id
                     and pay.athlete_id = '00000000-0000-0000-0000-0000000000b1')),
  0, 'U reads only the events of her payments'
);
select is(
  (select count(*)::int from public.payment_events), 7, 'U reads all the events of her payments'
);
select is(
  (select array_agg(distinct athlete_id) from public.plan_selections),
  array['00000000-0000-0000-0000-0000000000b1'::uuid], 'U reads only her plan selections'
);
select throws_ok(
  $$insert into public.plan_selections (athlete_id, package_id, personalized_qty, effective_month)
    values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000d3', 0, '2030-06-01')$$,
  '42501', null, 'U cannot write plan_selections directly (choose_plan only)'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
select is(
  (select count(*)::int from public.monthly_charges) + (select count(*)::int from public.payments)
  + (select count(*)::int from public.payment_events) + (select count(*)::int from public.plan_selections)
  + (select count(*)::int from public.personalized_credit_entries),
  0, 'C reads no charges, payments, events, plans or credits'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select is(
  (select count(*)::int from public.monthly_charges
   where athlete_id in ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b2')),
  6, 'A reads every athlete''s charges'
);
select is(
  (select count(*)::int from public.payments
   where athlete_id in ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b2')),
  6, 'A reads every athlete''s payments'
);
reset role;

set local role anon;
select throws_ok(
  'select count(*) from public.payments', '42501', null, 'anon cannot read payments'
);
reset role;

-- ---------------------------------------------------------------------------
-- Receipt size limit, manual confirmation of a receipt, credits on confirmation
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok(
  $$select public.submit_payment_receipt(
      (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-03-01'),
      '00000000-0000-0000-0000-0000000000b1/2030-03-big.webp')$$,
  '23514', 'submit_payment_receipt: the receipt is 5242881 bytes; the maximum is 5242880 bytes',
  'U: a receipt over receipt_max_bytes is rejected'
);
select is(
  (select status::text || coalesce(receipt_path, '-') from public.payments
   where id = (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-03-01')),
  'pending-', 'the oversized receipt left the payment pending without a receipt'
);
select lives_ok(
  $$select public.submit_payment_receipt(
      (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-03-01'),
      '00000000-0000-0000-0000-0000000000b1/2030-03.webp')$$,
  'U: a receipt of exactly receipt_max_bytes is accepted'
);
update public.settings set value = '1' where key = 'receipt_max_bytes';
select is(
  (select value from public.settings where key = 'receipt_max_bytes'), '5242880'::jsonb,
  'U: an athlete cannot change the file size settings'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select throws_ok(
  $$update public.settings set value = '0' where key = 'receipt_max_bytes'$$,
  '23514', null, 'A: a file size setting must be a positive integer'
);
select lives_ok(
  $$update public.settings set value = '4000' where key = 'receipt_max_bytes'$$,
  'A: changes the receipt size limit'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select throws_ok(
  $$select public.submit_payment_receipt(
      (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b2' and period = '2030-03-01'),
      '00000000-0000-0000-0000-0000000000b2/2030-03.pdf')$$,
  '23514', 'submit_payment_receipt: the receipt is 4567 bytes; the maximum is 4000 bytes',
  'V: the configured limit applies'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select lives_ok(
  $$update public.settings set value = '5242880' where key = 'receipt_max_bytes'$$,
  'A: restores the receipt size limit'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select lives_ok(
  $$select public.submit_payment_receipt(
      (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b2' and period = '2030-03-01'),
      '00000000-0000-0000-0000-0000000000b2/2030-03.pdf')$$,
  'V: submits her March receipt'
);
reset role;

select is_empty(
  $$select id from public.personalized_credit_entries
    where period = '2030-03-01' and kind = 'purchased'
      and athlete_id in ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b2')$$,
  'a payment to confirm writes no bought credits yet'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select lives_ok(
  $$select public.confirm_payment(
      (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b2' and period = '2030-03-01'))$$,
  'A: confirms V''s March payment'
);
select throws_ok(
  $$select public.confirm_manual_payment(
      (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-03-01'), '  ')$$,
  '23514', null, 'A: a manual confirmation of a receipt still requires a note'
);
select lives_ok(
  $$select public.confirm_manual_payment(
      (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-03-01'),
      'Confirmado con el extracto del banco')$$,
  'A: confirms manually a payment to confirm (Por confirmar -> Confirmado)'
);
reset role;

select results_eq(
  $$select status::text, manual, manual_note, receipt_path
    from public.payments
    where id = (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-03-01')$$,
  $$values ('confirmed'::text, true, 'Confirmado con el extracto del banco'::text,
            '00000000-0000-0000-0000-0000000000b1/2030-03.webp'::text)$$,
  'the manual confirmation keeps the submitted receipt'
);
select results_eq(
  $$select e.from_status::text, e.to_status::text, e.reason, e.receipt_path,
           a.details ->> 'note', a.details ->> 'receipt_path'
    from public.payment_events e
    join public.audit_log a on a.entity = 'payments' and a.entity_id = e.payment_id::text
      and a.action = 'payment.manual_confirmed'
    where e.payment_id = (select payment_id from pay where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = '2030-03-01')
      and e.action = 'manual_confirmed'$$,
  $$values ('to_confirm'::text, 'confirmed'::text, 'Confirmado con el extracto del banco'::text,
            '00000000-0000-0000-0000-0000000000b1/2030-03.webp'::text,
            'Confirmado con el extracto del banco'::text, '00000000-0000-0000-0000-0000000000b1/2030-03.webp'::text)$$,
  'the event and the audit log record both the note and the receipt'
);
select results_eq(
  $$select athlete_id, quantity from public.personalized_credit_entries
    where period = '2030-03-01' and kind = 'purchased'
      and athlete_id in ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b2')
    order by athlete_id$$,
  $$values ('00000000-0000-0000-0000-0000000000b1'::uuid, 4), ('00000000-0000-0000-0000-0000000000b2'::uuid, 3)$$,
  'confirming (normal or manual) writes the bought credits once, in the charge month'
);
select results_eq(
  $$select purchased, available
    from public.personalized_credit_balance('00000000-0000-0000-0000-0000000000b2', '2030-04-01')$$,
  $$values (0, 0)$$,
  'an unconfirmed April payment gives no available credits'
);

-- ---------------------------------------------------------------------------
-- choose_plan: a change of plan applies from next month
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok(
  $$select public.choose_plan('00000000-0000-0000-0000-0000000000d4', 0)$$,
  '23514', null, 'U: a package outside her modality and level is not available'
);
select throws_ok(
  $$select public.choose_plan('00000000-0000-0000-0000-0000000000d3', -1)$$,
  '23514', null, 'U: a negative personalized quantity is rejected'
);
select is(
  (public.choose_plan('00000000-0000-0000-0000-0000000000d3', 2)).effective_month,
  (select next_month from fx), 'U: a change of plan (she already has one) applies from next month'
);
select is(
  (select count(*)::int from public.monthly_charges
   where athlete_id = '00000000-0000-0000-0000-0000000000b1' and period = (select this_month from fx)),
  0, 'U: a change of plan creates no charge for the current month'
);
select is(
  (public.choose_plan('00000000-0000-0000-0000-0000000000d3', 5)).effective_month,
  (select next_month from fx), 'U: a later change applies from next month'
);
select is(
  (public.choose_plan('00000000-0000-0000-0000-0000000000d3', 1)).personalized_qty,
  1, 'U: changing again replaces the scheduled change'
);
select results_eq(
  $$select count(*)::int, max(personalized_qty) from public.plan_selections
    where effective_month = (select next_month from fx)$$,
  $$values (1, 1)$$,
  'U: one scheduled selection for next month, the latest choice'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
select throws_ok(
  $$select public.choose_plan('00000000-0000-0000-0000-0000000000d3', 0)$$,
  '42501', null, 'C: a coach cannot choose a plan'
);
reset role;

update public.packages set active = false where id = '00000000-0000-0000-0000-0000000000d3';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok(
  $$select public.choose_plan('00000000-0000-0000-0000-0000000000d3', 0)$$,
  '23514', null, 'U: an inactive package is not available'
);
reset role;
update public.packages set active = true where id = '00000000-0000-0000-0000-0000000000d3';

select results_eq(
  $$select action, actor_id from public.audit_log
    where entity = 'plan_selections' and actor_id = '00000000-0000-0000-0000-0000000000b1' order by id$$,
  $$values ('insert'::text, '00000000-0000-0000-0000-0000000000b1'::uuid),
           ('update', '00000000-0000-0000-0000-0000000000b1'::uuid),
           ('update', '00000000-0000-0000-0000-0000000000b1'::uuid)$$,
  'plan choices are audited with the athlete as actor'
);

-- ---------------------------------------------------------------------------
-- First plan and manual first-month charge (ADR-0037 L58). choose_plan_at is choose_plan
-- at a given instant (owner only), so the day of the month can be tested.
-- ---------------------------------------------------------------------------

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b4","role":"authenticated"}';
select is(
  (public.choose_plan_at('00000000-0000-0000-0000-0000000000d3', 4, '2031-05-06 04:30:00+00')).effective_month,
  '2031-05-01'::date, 'X: a first plan chosen on day 5 (23:30 Bogotá) applies to the current month'
);
select results_eq(
  $$select c.kind::text, c.period, c.package_name, c.personalized_qty, c.total_cop, p.status::text, e.action, e.actor_id
    from public.monthly_charges c
    join public.payments p on p.charge_id = c.id
    join public.payment_events e on e.payment_id = p.id
    where c.athlete_id = '00000000-0000-0000-0000-0000000000b4'$$,
  $$values ('plan'::text, '2031-05-01'::date, 'Pagos prueba N3'::text, 4, 1159999, 'pending'::text, 'created'::text,
            '00000000-0000-0000-0000-0000000000b4'::uuid)$$,
  'X: her current-month charge (frozen prices) and pending payment are created right away'
);
-- The first-plan cutoff is the setting payment_due_end_day (ADR-0036), not a fixed day 5.
update public.settings set value = '4' where key = 'payment_due_end_day';
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b5","role":"authenticated"}';
select is(
  (public.choose_plan_at('00000000-0000-0000-0000-0000000000d3', 0, '2031-05-06 04:30:00+00')).effective_month,
  '2031-06-01'::date, 'Y: with payment_due_end_day = 4, a first plan chosen on day 5 (23:30 Bogotá) applies from next month'
);
update public.settings set value = '5' where key = 'payment_due_end_day';
select is_empty(
  $$select id from public.monthly_charges where athlete_id = '00000000-0000-0000-0000-0000000000b5'$$,
  'Y: no charge until day 1 of next month'
);

-- create_manual_first_month_charge_at is create_manual_first_month_charge at a given
-- instant (owner only, like choose_plan_at): here May 10, 2031 at 12:00 Bogotá.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok(
  $$select public.create_manual_first_month_charge('00000000-0000-0000-0000-0000000000b6', (select this_month from fx), 5, 90000, 'Ingresó el 10', null)$$,
  '42501', null, 'U: an athlete cannot create a manual charge'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
select throws_ok(
  $$select public.create_manual_first_month_charge('00000000-0000-0000-0000-0000000000b6', (select this_month from fx), 5, 90000, 'Ingresó el 10', null)$$,
  '42501', null, 'C: a coach cannot create a manual charge'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select throws_ok(
  $$select public.create_manual_first_month_charge('00000000-0000-0000-0000-0000000000b6',
      ((select next_month from fx) + interval '1 month')::date, 5, 90000, null, null)$$,
  '23514', null, 'A: the period cannot be after next month (Bogotá, now)'
);
select throws_ok(
  $$select public.create_manual_first_month_charge('00000000-0000-0000-0000-0000000000b6',
      ((select this_month from fx) - interval '1 month')::date, 5, 90000, null, null)$$,
  '23514', null, 'A: the period cannot be before the current month (Bogotá, now)'
);
reset role;
select throws_ok(
  $$select public.create_manual_first_month_charge_at('00000000-0000-0000-0000-0000000000b6', '2031-05-10', 5, 90000, null, null,
      '2031-05-10 12:00:00-05')$$,
  '22023', null, 'A: the period must be the first day of a month'
);
select throws_ok(
  $$select public.create_manual_first_month_charge_at('00000000-0000-0000-0000-0000000000b6', '2031-04-01', 5, 90000, null, null,
      '2031-05-10 12:00:00-05')$$,
  '23514', 'create_manual_first_month_charge: period 2031-04-01 must be the current month (2031-05-01) or the next month (2031-06-01)',
  'A: a past month is rejected'
);
select throws_ok(
  $$select public.create_manual_first_month_charge_at('00000000-0000-0000-0000-0000000000b6', '2031-07-01', 5, 90000, null, null,
      '2031-05-10 12:00:00-05')$$,
  '23514', 'create_manual_first_month_charge: period 2031-07-01 must be the current month (2031-05-01) or the next month (2031-06-01)',
  'A: a month after next month is rejected'
);
select throws_ok(
  $$select public.create_manual_first_month_charge_at('00000000-0000-0000-0000-0000000000b6', '2031-06-01', 5, 0, null, null,
      '2031-05-10 12:00:00-05')$$,
  '23514', 'create_manual_first_month_charge: the amount must be more than 0',
  'A: next month is an allowed period (the call only fails on its amount)'
);
select throws_ok(
  $$select public.create_manual_first_month_charge_at('00000000-0000-0000-0000-0000000000b6', '2031-05-01', 0, 90000, null, null,
      '2031-05-10 12:00:00-05')$$,
  '23514', 'create_manual_first_month_charge: the number of classes must be more than 0',
  'A: the classes must be more than 0'
);
select throws_ok(
  $$select public.create_manual_first_month_charge_at('00000000-0000-0000-0000-0000000000b6', '2031-05-01', 5, 0, null, null,
      '2031-05-10 12:00:00-05')$$,
  '23514', 'create_manual_first_month_charge: the amount must be more than 0',
  'A: the amount must be more than 0'
);
select throws_ok(
  $$select public.create_manual_first_month_charge_at('00000000-0000-0000-0000-0000000000c1', '2031-05-01', 5, 90000, null, null,
      '2031-05-10 12:00:00-05')$$,
  '23514', null, 'A: a manual charge is only for an athlete'
);
select throws_ok(
  $$select public.create_manual_first_month_charge_at('00000000-0000-0000-0000-0000000000b3', '2031-05-01', 5, 90000, null, null,
      '2031-05-10 12:00:00-05')$$,
  '23514', 'create_manual_first_month_charge: athlete 00000000-0000-0000-0000-0000000000b3 is not active',
  'A: a manual charge is only for an active athlete'
);
select throws_ok(
  $$select public.create_manual_first_month_charge_at('00000000-0000-0000-0000-0000000000b6', '2031-05-01', 5, 90000, null,
      '00000000-0000-0000-0000-0000000000ff', '2031-05-10 12:00:00-05')$$,
  '23514', 'create_manual_first_month_charge: group 00000000-0000-0000-0000-0000000000ff not found',
  'A: the group must exist'
);
select throws_ok(
  $$select public.create_manual_first_month_charge_at('00000000-0000-0000-0000-0000000000b6', '2031-05-01', 5, 90000, null,
      '00000000-0000-0000-0000-0000000000f3', '2031-05-10 12:00:00-05')$$,
  '23514', 'create_manual_first_month_charge: group 00000000-0000-0000-0000-0000000000f3 does not match the discipline, '
    'modality and level of any enrollment of athlete 00000000-0000-0000-0000-0000000000b6',
  'A: the group must match one of the athlete''s enrollments'
);
select is_empty(
  $$select id from public.monthly_charges where athlete_id = '00000000-0000-0000-0000-0000000000b6'
       or (athlete_id = '00000000-0000-0000-0000-0000000000b3' and period = '2031-05-01')
    union all
    select id from public.athlete_group_memberships where athlete_id = '00000000-0000-0000-0000-0000000000b6'$$,
  'rejected manual charges leave no charge and no membership'
);
select lives_ok(
  $$select public.create_manual_first_month_charge_at('00000000-0000-0000-0000-0000000000b6', '2031-05-01', 5, 90000,
      '  Ingresó el 10  ', '00000000-0000-0000-0000-0000000000f1', '2031-05-10 12:00:00-05')$$,
  'A: creates Z''s manual first-month charge for the current month (5 classes, 90.000, group G1)'
);
select throws_ok(
  $$select public.create_manual_first_month_charge_at('00000000-0000-0000-0000-0000000000b6', '2031-05-01', 3, 50000, null, null,
      '2031-05-10 12:00:00-05')$$,
  '23505', 'create_manual_first_month_charge: athlete 00000000-0000-0000-0000-0000000000b6 already has a charge for 2031-05-01',
  'A: at most one charge per athlete and month'
);
select throws_ok(
  $$select public.create_manual_first_month_charge_at('00000000-0000-0000-0000-0000000000b4', '2031-05-01', 3, 50000, null, null,
      '2031-05-10 12:00:00-05')$$,
  '23505', null, 'A: not even when the month already has a plan charge'
);

select results_eq(
  $$select kind::text, package_id, package_name, personalized_qty, classes_included, total_cop, note, group_id, created_by
    from public.monthly_charges where athlete_id = '00000000-0000-0000-0000-0000000000b6'$$,
  $$values ('manual_prorated'::text, null::uuid, null::text, 0, 5, 90000, 'Ingresó el 10'::text,
            '00000000-0000-0000-0000-0000000000f1'::uuid, '00000000-0000-0000-0000-00000000000a'::uuid)$$,
  'the manual charge keeps the classes, amount, note and group set by the admin (no package snapshot)'
);
select results_eq(
  $$select p.status::text, p.manual, e.action, e.actor_id
    from public.payments p join public.payment_events e on e.payment_id = p.id
    where p.athlete_id = '00000000-0000-0000-0000-0000000000b6'$$,
  $$values ('pending'::text, false, 'created'::text, '00000000-0000-0000-0000-00000000000a'::uuid)$$,
  'its payment is pending, with its creation event by the admin'
);
select results_eq(
  $$select actor_id, details ->> 'athlete_id', details ->> 'period', details ->> 'classes_included',
           details ->> 'total_cop', details ->> 'group_id'
    from public.audit_log where entity = 'monthly_charges' and action = 'charge.manual_created'$$,
  $$values ('00000000-0000-0000-0000-00000000000a'::uuid, '00000000-0000-0000-0000-0000000000b6'::text, '2031-05-01'::text,
            '5'::text, '90000'::text, '00000000-0000-0000-0000-0000000000f1'::text)$$,
  'the manual charge is audited (who, athlete, month, classes, amount, group)'
);
select results_eq(
  $$select group_id, from_date, to_date, created_by from public.athlete_group_memberships
    where athlete_id = '00000000-0000-0000-0000-0000000000b6'$$,
  $$values ('00000000-0000-0000-0000-0000000000f1'::uuid, '2031-05-10'::date, null::date,
            '00000000-0000-0000-0000-00000000000a'::uuid)$$,
  'the manual charge adds Z to the chosen group from the day it was created'
);
select throws_ok(
  $$insert into public.monthly_charges (athlete_id, period, kind, package_id, package_name, package_classes_per_month,
      package_price_cop, personalized_unit_price_cop, classes_included, total_cop, note)
    values ('00000000-0000-0000-0000-0000000000b5', '2031-07-01', 'manual_prorated', '00000000-0000-0000-0000-0000000000d3',
            'x', 1, 1, 1, 5, 1, 'x')$$,
  '23514', null, 'a manual charge has no package snapshot (the row shape matches its kind)'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b6","role":"authenticated"}';
select results_eq(
  $$select c.kind::text, c.classes_included, c.total_cop, p.status::text
    from public.monthly_charges c join public.payments p on p.charge_id = c.id$$,
  $$values ('manual_prorated'::text, 5, 90000, 'pending'::text)$$,
  'Z sees her manual charge and its pending payment'
);
select results_eq(
  $$select athlete_id, group_id from public.athlete_group_memberships$$,
  $$values ('00000000-0000-0000-0000-0000000000b6'::uuid, '00000000-0000-0000-0000-0000000000f1'::uuid)$$,
  'Z reads her group membership'
);
select throws_ok(
  $$insert into public.athlete_group_memberships (athlete_id, group_id, from_date)
    values ('00000000-0000-0000-0000-0000000000b6', '00000000-0000-0000-0000-0000000000f2', '2031-05-01')$$,
  '42501', null, 'Z cannot write memberships'
);
reset role;
select is(
  (public.choose_plan_at('00000000-0000-0000-0000-0000000000d3', 0, '2031-05-03 12:00:00-05')).effective_month,
  '2031-06-01'::date, 'Z: with a charge for the month, even a first plan on day 3 applies from next month'
);
select is(
  (select count(*)::int from public.monthly_charges where athlete_id = '00000000-0000-0000-0000-0000000000b6'),
  1, 'Z: choosing her plan adds no second charge'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
select results_eq(
  $$select athlete_id from public.athlete_group_memberships$$,
  $$values ('00000000-0000-0000-0000-0000000000b6'::uuid)$$,
  'C reads the members of her groups'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}';
select is_empty($$select id from public.athlete_group_memberships$$, 'C2 reads no members of other coaches'' groups');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is_empty($$select id from public.athlete_group_memberships$$, 'U reads no other athlete''s memberships');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select lives_ok(
  $$insert into public.athlete_group_memberships (athlete_id, group_id, from_date)
    values ('00000000-0000-0000-0000-0000000000b4', '00000000-0000-0000-0000-0000000000f1', '2031-05-01')$$,
  'A adds X to a group'
);
select throws_ok(
  $$insert into public.athlete_group_memberships (athlete_id, group_id, from_date)
    values ('00000000-0000-0000-0000-0000000000b6', '00000000-0000-0000-0000-0000000000f1', '2031-06-01')$$,
  '23505', null, 'A: one active membership per athlete and group'
);
select lives_ok(
  $$update public.athlete_group_memberships set to_date = '2031-05-31'
    where athlete_id = '00000000-0000-0000-0000-0000000000b6'$$,
  'A ends Z''s membership'
);
select lives_ok(
  $$insert into public.athlete_group_memberships (athlete_id, group_id, from_date)
    values ('00000000-0000-0000-0000-0000000000b6', '00000000-0000-0000-0000-0000000000f1', '2031-07-01')$$,
  'A adds Z to the group again after it ended'
);
select throws_ok(
  $$insert into public.athlete_group_memberships (athlete_id, group_id, from_date)
    values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000f2', '2031-05-01')$$,
  '23514', null, 'A: only athletes are group members'
);
reset role;
select results_eq(
  $$select action, actor_id from public.audit_log where entity = 'athlete_group_memberships' order by id$$,
  $$values ('insert'::text, '00000000-0000-0000-0000-00000000000a'::uuid), ('insert', '00000000-0000-0000-0000-00000000000a'::uuid),
           ('update', '00000000-0000-0000-0000-00000000000a'::uuid), ('insert', '00000000-0000-0000-0000-00000000000a'::uuid)$$,
  'membership writes are audited with the admin as actor'
);

-- Day-1 job: an athlete with a charge for the month (manual or charged at her first plan)
-- is skipped; from next month everyone follows the normal flow.
insert into public.plan_selections (athlete_id, package_id, personalized_qty, effective_month)
values ('00000000-0000-0000-0000-0000000000b6', '00000000-0000-0000-0000-0000000000d3', 0, '2031-05-01');

set local role service_role;
select is(
  public.create_monthly_charges('2031-05-01'), 2,
  'May job: charges U and V only (X already charged, Y starts in June, Z has her manual charge)'
);
reset role;
select results_eq(
  $$select kind::text, total_cop from public.monthly_charges
    where athlete_id = '00000000-0000-0000-0000-0000000000b6' and period = '2031-05-01'$$,
  $$values ('manual_prorated'::text, 90000)$$,
  'the day-1 job leaves the manual charge untouched'
);
set local role service_role;
select is(public.create_monthly_charges('2031-06-01'), 5, 'June: the normal flow for every athlete with a plan');
reset role;
select results_eq(
  $$select kind::text, package_name, classes_included from public.monthly_charges
    where athlete_id = '00000000-0000-0000-0000-0000000000b6' and period = '2031-06-01'$$,
  $$values ('plan'::text, 'Pagos prueba N3'::text, null::integer)$$,
  'Z: from the next month her charge comes from her plan'
);

-- ---------------------------------------------------------------------------
-- Personalized credits ledger and availability across the month boundary
-- ---------------------------------------------------------------------------

insert into public.personalized_credit_entries (athlete_id, period, kind, quantity, reason) values
  ('00000000-0000-0000-0000-0000000000b2', '2031-01-01', 'purchased', 4, 'Compra de prueba'),
  ('00000000-0000-0000-0000-0000000000b2', '2032-01-01', 'purchased', 2, 'Compra de prueba');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select lives_ok(
  $$insert into public.personalized_credit_entries (athlete_id, period, kind, quantity)
    values ('00000000-0000-0000-0000-0000000000b2', '2031-01-01', 'scheduled', 4)$$,
  'A: schedules the 4 bought classes'
);
select throws_ok(
  $$insert into public.personalized_credit_entries (athlete_id, period, kind, quantity)
    values ('00000000-0000-0000-0000-0000000000b2', '2031-01-01', 'scheduled', 1)$$,
  '23514', null, 'A: cannot schedule without an available credit'
);
select throws_ok(
  $$insert into public.personalized_credit_entries (athlete_id, period, kind, quantity)
    values ('00000000-0000-0000-0000-0000000000b2', '2031-01-01', 'returned', 1)$$,
  '23514', null, 'A: a returned credit requires the cancellation reason'
);
select lives_ok(
  $$insert into public.personalized_credit_entries (athlete_id, period, kind, quantity, reason, class_session_id)
    values ('00000000-0000-0000-0000-0000000000b2', '2031-01-01', 'returned', 1, 'Clase cancelada por el club',
            '00000000-0000-0000-0000-000000000501')$$,
  'A: cancelling a class returns its credit'
);
select results_eq(
  $$select purchased, scheduled, returned, carried_in, available
    from public.personalized_credit_balance('00000000-0000-0000-0000-0000000000b2', '2031-01-01')$$,
  $$values (4, 4, 1, 0, 1)$$,
  'January: the returned credit is available'
);
select results_eq(
  $$select purchased, carried_in, available
    from public.personalized_credit_balance('00000000-0000-0000-0000-0000000000b2', '2031-02-01')$$,
  $$values (0, 1, 1)$$,
  'February: the returned credit is still usable the next month'
);
select results_eq(
  $$select carried_in, available
    from public.personalized_credit_balance('00000000-0000-0000-0000-0000000000b2', '2031-03-01')$$,
  $$values (0, 0)$$,
  'March: the returned credit is lost after the next month'
);
select throws_ok(
  $$insert into public.personalized_credit_entries (athlete_id, period, kind, quantity)
    values ('00000000-0000-0000-0000-0000000000b2', '2031-03-01', 'scheduled', 1)$$,
  '23514', null, 'A: the returned credit cannot be scheduled two months later'
);
select lives_ok(
  $$insert into public.personalized_credit_entries (athlete_id, period, kind, quantity)
    values ('00000000-0000-0000-0000-0000000000b2', '2031-02-01', 'scheduled', 1)$$,
  'A: reschedules the returned credit the next month'
);
select lives_ok(
  $$insert into public.personalized_credit_entries (athlete_id, period, kind, quantity, reason)
    values ('00000000-0000-0000-0000-0000000000b2', '2031-02-01', 'absence_lost', 1, 'No asistió')$$,
  'A: records the class lost to absence'
);
select results_eq(
  $$select scheduled, absence_lost, available
    from public.personalized_credit_balance('00000000-0000-0000-0000-0000000000b2', '2031-02-01')$$,
  $$values (1, 1, 0)$$,
  'February: the credit lost to absence is not returned'
);
select throws_ok(
  $$insert into public.personalized_credit_entries (athlete_id, period, kind, quantity, reason)
    values ('00000000-0000-0000-0000-0000000000b2', '2031-02-01', 'returned', 1, 'Cancelada')$$,
  '23514', null, 'A: cannot return more credits than classes scheduled (and not lost)'
);
select throws_ok(
  $$insert into public.personalized_credit_entries (athlete_id, period, kind, quantity)
    values ('00000000-0000-0000-0000-0000000000b2', '2031-02-01', 'purchased', 5)$$,
  '42501', null, 'A: purchased credits come only from a confirmed payment'
);
select throws_ok(
  $$update public.personalized_credit_entries set quantity = 9
    where athlete_id = '00000000-0000-0000-0000-0000000000b2'$$,
  '42501', null, 'A: ledger entries cannot be changed (append-only)'
);
-- Same-month reschedule: purchased 2, scheduled 2, returned 1, rescheduled 1.
select lives_ok(
  $$insert into public.personalized_credit_entries (athlete_id, period, kind, quantity, reason) values
      ('00000000-0000-0000-0000-0000000000b2', '2032-01-01', 'scheduled', 2, null),
      ('00000000-0000-0000-0000-0000000000b2', '2032-01-01', 'returned', 1, 'Clase cancelada'),
      ('00000000-0000-0000-0000-0000000000b2', '2032-01-01', 'scheduled', 1, null)$$,
  'A: reschedules a returned credit in the same month'
);
select results_eq(
  $$select (select available from public.personalized_credit_balance('00000000-0000-0000-0000-0000000000b2', '2032-01-01')),
           (select carried_in from public.personalized_credit_balance('00000000-0000-0000-0000-0000000000b2', '2032-02-01'))$$,
  $$values (0, 0)$$,
  'a returned credit used in the same month is not carried over'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select throws_ok(
  $$insert into public.personalized_credit_entries (athlete_id, period, kind, quantity)
    values ('00000000-0000-0000-0000-0000000000b2', '2030-03-01', 'scheduled', 1)$$,
  '42501', null, 'V: an athlete cannot write her ledger (even with available credits)'
);
select is(
  (select array_agg(distinct athlete_id) from public.personalized_credit_entries),
  array['00000000-0000-0000-0000-0000000000b2'::uuid], 'V reads only her credits'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select results_eq(
  $$select purchased, available
    from public.personalized_credit_balance('00000000-0000-0000-0000-0000000000b2', '2031-01-01')$$,
  $$values (0, 0)$$,
  'U does not see another athlete''s credit balance'
);
reset role;

-- ---------------------------------------------------------------------------
-- Receipts bucket policies
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select lives_ok(
  $$insert into storage.objects (bucket_id, name, owner_id)
    values ('receipts', '00000000-0000-0000-0000-0000000000b1/upload.webp', '00000000-0000-0000-0000-0000000000b1')$$,
  'U uploads to her own folder'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name, owner_id)
    values ('receipts', '00000000-0000-0000-0000-0000000000b2/upload.webp', '00000000-0000-0000-0000-0000000000b1')$$,
  '42501', null, 'U cannot upload to another athlete''s folder'
);
select is(
  (select array_agg(name order by name) from storage.objects where bucket_id = 'receipts'),
  array['00000000-0000-0000-0000-0000000000b1/2030-01-a.webp', '00000000-0000-0000-0000-0000000000b1/2030-01-b.webp',
        '00000000-0000-0000-0000-0000000000b1/2030-03-big.webp', '00000000-0000-0000-0000-0000000000b1/2030-03.webp',
        '00000000-0000-0000-0000-0000000000b1/upload.webp'],
  'U reads only her own receipts'
);
select is(
  (select count(*)::int from storage.objects where bucket_id = 'receipts' and name like '00000000-0000-0000-0000-0000000000b1/upload%'),
  1, 'the upload is stored'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
select is(
  (select count(*)::int from storage.objects where bucket_id = 'receipts'), 0, 'C reads no receipts'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name, owner_id)
    values ('receipts', '00000000-0000-0000-0000-0000000000c1/x.webp', '00000000-0000-0000-0000-0000000000c1')$$,
  '42501', null, 'C cannot upload receipts'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select is(
  (select count(*)::int from storage.objects where bucket_id = 'receipts'
     and name like '00000000-0000-0000-0000-0000000000b_/%'),
  7, 'A reads every receipt'
);
reset role;

set local role anon;
select is(
  (select count(*)::int from storage.objects where bucket_id = 'receipts'), 0, 'anon reads no receipts'
);
reset role;

select * from finish();
rollback;
