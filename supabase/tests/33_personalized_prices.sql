-- The admin changes the price of a personalized class and its bundles (ADR-0009, ADR-0037,
-- log L93): who writes, the limits, bundles that are always cheaper, charges that keep their
-- price, and how many athletes a change reaches.
begin;
create extension if not exists pgtap with schema extensions;

select plan(27);

insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000000' || n)::uuid, n || '@test.local'
from unnest(array['a1', 'c1', 'f1', 'f2', 'f3', 'f4']) n;

insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number, is_minor) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin', 'pricesadmin', 'Ada', 'Admin', 'CC', '93001', false),
  ('00000000-0000-0000-0000-0000000000c1', 'coach', 'pricescoach', 'Cora', 'Coach', 'CC', '93002', false),
  ('00000000-0000-0000-0000-0000000000f1', 'athlete', 'pricesone', 'Una', 'Uno', 'TI', '93003', true),
  ('00000000-0000-0000-0000-0000000000f2', 'athlete', 'pricestwo', 'Dos', 'Dos', 'TI', '93004', true),
  ('00000000-0000-0000-0000-0000000000f3', 'athlete', 'pricesthree', 'Tres', 'Tres', 'TI', '93005', true),
  ('00000000-0000-0000-0000-0000000000f4', 'athlete', 'pricesfour', 'Cuatro', 'Cuatro', 'TI', '93006', true);

delete from public.personalized_tiers;
update public.settings set value = '45000' where key = 'personalized_unit_price_cop';

insert into public.packages (id, discipline_id, modality, level, name, classes_per_month, price_cop)
select '00000000-0000-0000-0000-0000000000b1', id, 'competitive', 2, 'Paquete de precios', 97, 180000
from public.disciplines where name = 'Gimnasia artística';

-- f1: 4 classes since last month. f2: 4 today and 6 from next month. f3: 4, but inactive.
-- f4: without personalized classes.
insert into public.plan_selections (athlete_id, package_id, personalized_qty, effective_month)
select a::uuid, '00000000-0000-0000-0000-0000000000b1', q, (public.bogota_month(now()) + make_interval(months => m))::date
from (values
  ('00000000-0000-0000-0000-0000000000f1', 4, -1),
  ('00000000-0000-0000-0000-0000000000f2', 4, 0),
  ('00000000-0000-0000-0000-0000000000f2', 6, 1),
  ('00000000-0000-0000-0000-0000000000f3', 4, 0),
  ('00000000-0000-0000-0000-0000000000f4', 0, 0)
) as s (a, q, m);
update public.profiles set status = 'inactive', status_reason = 'injury'
where id = '00000000-0000-0000-0000-0000000000f3';

-- ---------------------------------------------------------------------------
-- Who writes
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}';

select throws_ok(
  'insert into public.personalized_tiers (quantity, price_cop) values (4, 10000)',
  '42501', null, 'athlete: cannot create a bundle'
);
update public.settings set value = '1' where key = 'personalized_unit_price_cop';
select is(
  (select value from public.settings where key = 'personalized_unit_price_cop'), '45000'::jsonb,
  'athlete: cannot change the unit price'
);
select throws_ok(
  'select * from public.personalized_quantities_next_month()',
  '42501', null, 'athlete: cannot read how many athletes chose each quantity'
);

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
select throws_ok(
  'insert into public.personalized_tiers (quantity, price_cop) values (4, 10000)',
  '42501', null, 'coach: cannot create a bundle'
);
select throws_ok(
  'select * from public.personalized_quantities_next_month()',
  '42501', null, 'coach: cannot read how many athletes chose each quantity'
);

reset role;
select ok(
  not has_function_privilege('anon', 'public.personalized_quantities_next_month()', 'execute'),
  'anon: cannot call it'
);

-- ---------------------------------------------------------------------------
-- Bundles
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select lives_ok(
  'insert into public.personalized_tiers (quantity, price_cop) values (4, 160000)',
  'admin: creates a bundle that is cheaper than its classes'
);
select throws_ok(
  'insert into public.personalized_tiers (quantity, price_cop) values (4, 150000)',
  '23505', null, 'one bundle for each quantity'
);
select throws_ok(
  'insert into public.personalized_tiers (quantity, price_cop) values (6, 270000)',
  '23514', 'personalized_prices: a bundle of 6 classes must cost less than 270000',
  'a bundle that costs the same as its classes is refused'
);
select throws_ok(
  'insert into public.personalized_tiers (quantity, price_cop) values (100, 100000)',
  '23514', null, 'at most 99 classes, as the athlete can choose'
);
select throws_ok(
  'insert into public.personalized_tiers (quantity, price_cop) values (2147483647, 100000)',
  '23514', null, 'a quantity without sense is refused by the limit, not by an overflow'
);
select lives_ok(
  'insert into public.personalized_tiers (quantity, price_cop, active) values (6, 300000, false)',
  'an inactive bundle is not offered, so its price is free'
);
select throws_ok(
  'update public.personalized_tiers set active = true where quantity = 6',
  '23514', null, 'it cannot come back while it is not cheaper'
);

-- ---------------------------------------------------------------------------
-- Unit price
-- ---------------------------------------------------------------------------

select throws_ok(
  $$update public.settings set value = '40000' where key = 'personalized_unit_price_cop'$$,
  '23514', 'personalized_prices: the bundle of 4 classes would not be cheaper',
  'the unit price cannot go below what an active bundle charges for each class'
);
select throws_ok(
  $$update public.settings set value = '1000001' where key = 'personalized_unit_price_cop'$$,
  '23514', null, 'the unit price has a ceiling'
);
select throws_ok(
  $$update public.settings set value = '45000.5' where key = 'personalized_unit_price_cop'$$,
  '23514', null, 'whole pesos only'
);
select lives_ok(
  $$update public.settings set value = '50000' where key = 'personalized_unit_price_cop'$$,
  'admin: raises the unit price'
);
select results_eq(
  $$select actor_id, details -> 'old' ->> 'value', details -> 'new' ->> 'value' from public.audit_log
    where entity = 'settings' and entity_id = 'personalized_unit_price_cop' order by id desc limit 1$$,
  $$values ('00000000-0000-0000-0000-0000000000a1'::uuid, '45000', '50000')$$,
  'the audit keeps who changed it, and both prices'
);

-- ---------------------------------------------------------------------------
-- Who a change reaches
-- ---------------------------------------------------------------------------

select results_eq(
  'select quantity, athletes from public.personalized_quantities_next_month()',
  'values (4, 1), (6, 1)',
  'counts the active athletes by the plan of next month'
);

-- ---------------------------------------------------------------------------
-- Charges
-- ---------------------------------------------------------------------------

reset role;
select public.create_plan_charge('00000000-0000-0000-0000-0000000000f1', public.bogota_month(now()));
select results_eq(
  $$select personalized_amount_cop, total_cop from public.monthly_charges where athlete_id = '00000000-0000-0000-0000-0000000000f1'$$,
  $$values (160000, 340000)$$, 'a charge takes the price of the bundle'
);

set local role authenticated;
update public.personalized_tiers set active = false where quantity = 4;
reset role;
select results_eq(
  $$select personalized_amount_cop, total_cop from public.monthly_charges where athlete_id = '00000000-0000-0000-0000-0000000000f1'$$,
  $$values (160000, 340000)$$, 'taking the bundle away does not touch the charge already created'
);
select is(
  (select (public.plan_in_force('00000000-0000-0000-0000-0000000000f1', public.bogota_month(now()))).personalized_qty),
  4, 'and she keeps the quantity she chose'
);
select public.create_plan_charge('00000000-0000-0000-0000-0000000000f1', (public.bogota_month(now()) + interval '1 month')::date);
select results_eq(
  $$select personalized_amount_cop, total_cop, personalized_tier_id from public.monthly_charges
    where athlete_id = '00000000-0000-0000-0000-0000000000f1' and period > public.bogota_month(now())$$,
  $$values (200000, 380000, null::uuid)$$, 'the next charge is the unit price of that day x quantity'
);

update public.settings set value = '60000' where key = 'personalized_unit_price_cop';
select is(
  (select sum(personalized_amount_cop)::integer from public.monthly_charges where athlete_id = '00000000-0000-0000-0000-0000000000f1'),
  360000, 'a new unit price does not touch them either'
);

-- ---------------------------------------------------------------------------
-- A plan can never ask for more classes than the app offers
-- ---------------------------------------------------------------------------

select throws_ok(
  $$update public.plan_selections set personalized_qty = 100 where athlete_id = '00000000-0000-0000-0000-0000000000f1'$$,
  '23514', null, 'a plan has at most 99 personalized classes'
);
select lives_ok(
  $$update public.plan_selections set personalized_qty = 99 where athlete_id = '00000000-0000-0000-0000-0000000000f1'$$,
  '99 is fine'
);
update public.settings set value = '1000000' where key = 'personalized_unit_price_cop';
update public.plan_selections set personalized_qty = 99 where athlete_id = '00000000-0000-0000-0000-0000000000f2';
select public.create_plan_charge('00000000-0000-0000-0000-0000000000f2', public.bogota_month(now()));
select is(
  (select personalized_amount_cop from public.monthly_charges where athlete_id = '00000000-0000-0000-0000-0000000000f2'),
  99000000, 'the highest price and quantity together still fit in a charge'
);

select * from finish();
rollback;
