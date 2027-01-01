-- ADR-0009, ADR-0013, ADR-0039 (L98): who is told that a new price changes what she pays, from
-- when, and one notice with how it ended for what changes within a few minutes.
begin;
create extension if not exists pgtap with schema extensions;

select plan(39);

insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000098' || k)::uuid, 'pcn-' || k || '@test.local'
from unnest(array['aa', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'c1']) k;
insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number) values
  ('00000000-0000-0000-0000-0000000098aa', 'admin', 'pcnadmin', 'Ada', 'Admin', 'CC', '980001'),
  ('00000000-0000-0000-0000-0000000098b1', 'athlete', 'pcnana', 'Ana', 'Uno', 'TI', '980002'),
  ('00000000-0000-0000-0000-0000000098b2', 'athlete', 'pcnbea', 'Bea', 'Dos', 'TI', '980003'),
  ('00000000-0000-0000-0000-0000000098b3', 'athlete', 'pcncata', 'Cata', 'Tres', 'TI', '980004'),
  ('00000000-0000-0000-0000-0000000098b4', 'athlete', 'pcndana', 'Dana', 'Cuatro', 'TI', '980005'),
  ('00000000-0000-0000-0000-0000000098b5', 'athlete', 'pcneva', 'Eva', 'Cinco', 'TI', '980006'),
  ('00000000-0000-0000-0000-0000000098b6', 'athlete', 'pcnfe', 'Fe', 'Seis', 'TI', '980007'),
  ('00000000-0000-0000-0000-0000000098b7', 'athlete', 'pcngala', 'Gala', 'Siete', 'TI', '980008'),
  ('00000000-0000-0000-0000-0000000098c1', 'coach', 'pcncoach', 'Cora', 'Coach', 'CC', '980009');

create function pg_temp.who(k text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000098' || k)::uuid;
$$;
create function pg_temp.month(p_ahead integer) returns date language sql stable as $$
  select (public.bogota_month(now()) + make_interval(months => p_ahead))::date;
$$;
-- "ana 180000>190000" of what waits, in thousands; "+1" when it starts a month later.
create function pg_temp.waiting() returns text language sql security definer as $$
  select coalesce(string_agg(
    substr(p.username, 4) || ' ' || (n.data ->> 'wasCop')::int / 1000 || '>' || (n.data ->> 'totalCop')::int / 1000
    || case when (n.data ->> 'from')::date = pg_temp.month(1) then '' else ' from ' || (n.data ->> 'from') end,
    ', ' order by p.username, n.data ->> 'from'), 'nobody')
  from public.notices n join public.profiles p on p.id = n.profile_id
  where n.kind = 'plan_price_changed' and n.push_status = 'pending';
$$;
-- The phone took what waits, some time ago.
create function pg_temp.send() returns void language sql security definer as $$
  update public.notices set push_status = 'sent', created_at = now() - interval '1 hour' where push_status = 'pending';
$$;
create function pg_temp.unit(p integer) returns void language sql as $$
  update public.settings set value = to_jsonb(p) where key = 'personalized_unit_price_cop';
$$;
create function pg_temp.package(k text, p integer) returns void language sql as $$
  update public.packages set price_cop = p where id = pg_temp.who(k);
$$;

delete from public.personalized_tiers;
select pg_temp.unit(45000);
insert into public.packages (id, discipline_id, modality, level, name, classes_per_month, price_cop)
select pg_temp.who(x.k), d.id, 'competitive', 2, 'Paquete ' || x.k, x.classes, x.price
from public.disciplines d, (values ('d1', 97, 180000), ('d2', 98, 240000)) x (k, classes, price)
where d.name = 'Gimnasia artística';
insert into public.enrollments (athlete_id, discipline_id, modality, level)
select pg_temp.who('b1'), d.id, 'competitive', 2 from public.disciplines d where d.name = 'Gimnasia artística';
insert into public.personalized_tiers (quantity, price_cop) values (4, 160000);

-- ana: the package alone. bea: and 2 classes. cata: and the bundle of 4. dana: today the
-- package alone, from next month the other one with 3 classes. eva: as bea, but inactive.
-- fe: no plan. gala: as bea, and next month already has its charge.
insert into public.plan_selections (athlete_id, package_id, personalized_qty, effective_month)
select pg_temp.who(a), pg_temp.who(k), q, pg_temp.month(m)
from (values ('b1', 'd1', 0, -2), ('b2', 'd1', 2, 0), ('b3', 'd1', 4, 0), ('b4', 'd1', 0, 0), ('b4', 'd2', 3, 1),
             ('b5', 'd1', 2, 0), ('b7', 'd1', 2, 0)) s (a, k, q, m);
update public.profiles set status = 'inactive', status_reason_kind = 'injury' where username = 'pcneva';
insert into public.monthly_charges (athlete_id, period, kind, classes_included, total_cop)
values (pg_temp.who('b7'), pg_temp.month(1), 'manual_prorated', 3, 50000);

select is(pg_temp.waiting(), 'nobody', 'choosing a plan, or a bundle that was there before, tells nobody');

set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.who('aa'), 'role', 'authenticated')::text, true);

-- ---------------------------------------------------------------------------
-- The price of a class
-- ---------------------------------------------------------------------------

select pg_temp.unit(50000);
select is(pg_temp.waiting(), format('bea 270>280, dana 375>390, gala 270>280 from %s', pg_temp.month(2)),
  'the price of a class: who pays by the class, with the plan of next month, and not the inactive one');
select is((select count(*)::integer from public.notices), 0, 'the admin reads none');
reset role;
select is((select count(*)::integer from public.notices where push_after = now() + interval '5 minutes'), 3, 'the phone waits five minutes');
select is(public.claim_notices(), '[]', 'so nothing goes out yet');
select is(
  (select data from public.notices where profile_id = pg_temp.who('b2')),
  jsonb_build_object('from', pg_temp.month(1), 'wasCop', 270000, 'totalCop', 280000),
  'its facts: from which month, what she paid and what she will pay');
update public.notices set read_at = now(), push_after = now() + interval '1 minute';
set local role authenticated;

-- ---------------------------------------------------------------------------
-- Several changes, one notice
-- ---------------------------------------------------------------------------

select pg_temp.package('d1', 190000);
select is(pg_temp.waiting(), format('ana 180>190, bea 270>290, cata 340>350, dana 375>390, gala 270>290 from %s', pg_temp.month(2)),
  'the package too: one notice each, from the first total to the last');
reset role;
select is((select count(*)::integer from public.notices where profile_id = pg_temp.who('b2') and read_at is null and push_after = now() + interval '5 minutes'),
  1, 'which is new again, and waits from the last change');
select is((select count(*)::integer from public.notices where profile_id = pg_temp.who('b4') and read_at is not null), 1,
  'who the second change does not reach is not told again');
set local role authenticated;
select pg_temp.unit(45000);
select is(pg_temp.waiting(), format('ana 180>190, bea 270>280, cata 340>350, gala 270>280 from %s', pg_temp.month(2)),
  'back to the old price of a class: dana pays the same as before and has no notice');
select pg_temp.package('d1', 180000);
select is(pg_temp.waiting(), 'nobody', 'all back to how it was: nobody is told');

select pg_temp.package('d1', 189998);
select pg_temp.unit(40001);
select is(pg_temp.waiting(), 'ana 180>189, cata 340>349, dana 375>360',
  'one price goes up and the other down by the same: bea pays what she paid and has no notice');
select pg_temp.package('d1', 189998);
select pg_temp.unit(40001);
update public.packages set name = 'Otro nombre', active = false where id = pg_temp.who('d1');
reset role;
select is((select count(*)::integer from public.notices), 3, 'the same price saved again, a new name or a package no longer offered are not news');
update public.packages set active = true where id = pg_temp.who('d1');
set local role authenticated;
select pg_temp.package('d1', 180000);
select pg_temp.unit(45000);
select is(pg_temp.waiting(), 'nobody', 'and back again');

-- ---------------------------------------------------------------------------
-- Bundles
-- ---------------------------------------------------------------------------

insert into public.personalized_tiers (quantity, price_cop) values (2, 80000);
select is(pg_temp.waiting(), format('bea 270>260, gala 270>260 from %s', pg_temp.month(2)), 'a new bundle of her quantity: she pays less');
update public.personalized_tiers set quantity = 3 where quantity = 2;
select is(pg_temp.waiting(), 'dana 375>320', 'moved to another quantity: the first ones pay as before, and the others less');
update public.personalized_tiers set active = false where quantity = 3;
select is(pg_temp.waiting(), 'nobody', 'deactivated before it went out: nobody');
update public.personalized_tiers set price_cop = 70000 where quantity = 3;
select is(pg_temp.waiting(), 'nobody', 'an inactive bundle is not charged');
update public.personalized_tiers set price_cop = 170000 where quantity = 4;
select is(pg_temp.waiting(), 'cata 340>350', 'the price of a bundle: who has it');
select pg_temp.unit(46000);
select is(pg_temp.waiting(), format('bea 270>272, cata 340>350, dana 375>378, gala 270>272 from %s', pg_temp.month(2)),
  'and the price of a class does not reach her');
reset role;
delete from public.personalized_tiers where quantity = 4;
select is((select (data ->> 'wasCop') || '>' || (data ->> 'totalCop') from public.notices where profile_id = pg_temp.who('b3')), '340000>364000',
  'deleted by hand: her four classes cost the price of a class each');
delete from public.notices;
insert into public.personalized_tiers (quantity, price_cop, active) values (5, 100000, false);
select is(pg_temp.waiting(), 'nobody', 'a bundle created inactive tells nobody');

-- ---------------------------------------------------------------------------
-- After it went out
-- ---------------------------------------------------------------------------

set local role authenticated;
select pg_temp.package('d1', 185000);
select is(pg_temp.waiting(), format('ana 180>185, bea 272>277, cata 364>369, gala 272>277 from %s', pg_temp.month(2)), 'a new price');
reset role;
select pg_temp.send();
set local role authenticated;
select pg_temp.package('d1', 180000);
select is(pg_temp.waiting(), format('ana 185>180, bea 277>272, cata 369>364, gala 277>272 from %s', pg_temp.month(2)),
  'undone when they already know: they are told of it');
reset role;
select is((select count(*)::integer from public.notices where push_status = 'sent'), 4, 'and the first notice stays');

-- ---------------------------------------------------------------------------
-- She changes her plan, or stops being active, while it waits
-- ---------------------------------------------------------------------------

set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.who('b1'), 'role', 'authenticated')::text, true);
select is((select string_agg(kind::text, ',') from public.notices), 'plan_price_changed,plan_price_changed', 'she reads hers at once');
select lives_ok(format('select public.choose_plan(%L, 1)', pg_temp.who('d1')), 'she changes her plan');
select is((select count(*)::integer from public.notices), 1, 'and the notice of the old one goes');
select lives_ok('select public.cancel_plan_change()', 'she cancels the change');
select is((select count(*)::integer from public.notices), 1, 'the one that went out stays');
reset role;
select is(pg_temp.waiting(), format('bea 277>272, cata 369>364, gala 277>272 from %s', pg_temp.month(2)), 'the ones of the others wait');

update public.profiles set status = 'inactive', status_reason_kind = 'injury' where username = 'pcncata';
update public.notices set push_after = now() - interval '1 minute' where push_status = 'pending';
insert into public.push_subscriptions (profile_id, endpoint, p256dh, auth)
values (pg_temp.who('b2'), 'https://push.test/bea', 'k', 'a'), (pg_temp.who('b3'), 'https://push.test/cata', 'k', 'a');
select is(
  (select string_agg(x ->> 'kind' || ' ' || (x ->> 'role') || ' ' || jsonb_array_length(x -> 'devices'), ',') from jsonb_array_elements(public.claim_notices()) x),
  'plan_price_changed athlete 1', 'after the wait, the phone of bea gets it');
select is((select push_status::text from public.notices where profile_id = pg_temp.who('b3') and push_status <> 'sent'), 'skipped', 'the one who stopped being active does not');
select is((select push_status::text from public.notices where profile_id = pg_temp.who('b7') and push_status <> 'sent'), 'no_device', 'and who has no phone on has it in the app');
select pg_temp.unit(45500);
select is(pg_temp.waiting(), format('bea 272>271, dana 378>376, gala 272>271 from %s', pg_temp.month(2)), 'changed while it is being sent: a new notice');

-- ---------------------------------------------------------------------------
-- It tells what is charged
-- ---------------------------------------------------------------------------

select is(
  (select count(*)::integer from public.notices n join public.monthly_charges c on c.athlete_id = n.profile_id and c.period = (n.data ->> 'from')::date),
  0, 'nobody has been charged yet');
select public.create_monthly_charges(pg_temp.month(1));
select public.create_monthly_charges(pg_temp.month(2));
select is(
  (select string_agg(substr(p.username, 4) || ' ' || (c.total_cop - (n.data ->> 'totalCop')::integer), ', ' order by p.username)
   from public.notices n
   join public.profiles p on p.id = n.profile_id
   join public.monthly_charges c on c.athlete_id = n.profile_id and c.period = (n.data ->> 'from')::date
   where n.push_status = 'pending'),
  'bea 0, dana 0, gala 0', 'the charge is the total of the notice');

set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.who('c1'), 'role', 'authenticated')::text, true);
select is((select count(*)::integer from public.notices), 0, 'a coach reads none of them');
select throws_ok($$select public.tell_plan_prices('{}')$$, '42501', null, 'and nobody writes them by hand');

select * from finish();
rollback;
