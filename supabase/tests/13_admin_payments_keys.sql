-- P4 / S4 (ADR-0012, ADR-0034, ADR-0037, docs L61): only an active admin confirms,
-- rejects or manually confirms a payment and writes Bre-B keys; deleting several keys in
-- one statement that would leave no active key fails as a whole.
begin;
create extension if not exists pgtap with schema extensions;

select plan(12);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000041aa', 'p4-admin@test.local'),
  ('00000000-0000-0000-0000-0000000041ab', 'p4-admin-off@test.local'),
  ('00000000-0000-0000-0000-0000000041bb', 'p4-athlete@test.local'),
  ('00000000-0000-0000-0000-0000000041cc', 'p4-coach@test.local');

insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number) values
  ('00000000-0000-0000-0000-0000000041aa', 'admin', 'p4admin', 'Ada', 'Admin', 'CC', '7701'),
  ('00000000-0000-0000-0000-0000000041ab', 'admin', 'p4adminoff', 'Ana', 'Inactiva', 'CC', '7702'),
  ('00000000-0000-0000-0000-0000000041bb', 'athlete', 'p4athlete', 'Bea', 'Atleta', 'TI', '9701'),
  ('00000000-0000-0000-0000-0000000041cc', 'coach', 'p4coach', 'Carla', 'Coach', 'CC', '8701');

update public.profiles set status = 'inactive', status_reason_kind = 'other', status_reason = 'Prueba'
where id = '00000000-0000-0000-0000-0000000041ab';

insert into public.enrollments (athlete_id, discipline_id, modality, level)
select '00000000-0000-0000-0000-0000000041bb', d.id, 'competitive', 3
from public.disciplines d where d.name = 'Gimnasia artística';

insert into public.packages (id, discipline_id, modality, level, name, classes_per_month, price_cop)
select '00000000-0000-0000-0000-0000000041dd', d.id, 'competitive', 3, 'P4 prueba N3', 12, 200000
from public.disciplines d where d.name = 'Gimnasia artística';

insert into public.plan_selections (athlete_id, package_id, personalized_qty, effective_month) values
  ('00000000-0000-0000-0000-0000000041bb', '00000000-0000-0000-0000-0000000041dd', 0, '2032-01-01');
select public.create_monthly_charges('2032-01-01');

create temp table pay as
select p.id as payment_id from public.payments p
join public.monthly_charges c on c.id = p.charge_id
where c.athlete_id = '00000000-0000-0000-0000-0000000041bb' and c.period = '2032-01-01';
grant select on pay to public;

-- Keys: two active test keys, every other key inactive, one inactive test key.
insert into public.breb_keys (label, key) values ('A', '@p4a'), ('B', '@p4b');
update public.breb_keys set active = false where key not in ('@p4a', '@p4b');
insert into public.breb_keys (label, key, active) values ('C', '@p4c', false);

-- ---------------------------------------------------------------------------
-- Non-admins cannot act on payments
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000041cc","role":"authenticated"}';
select throws_ok($$select public.reject_payment((select payment_id from pay), 'x')$$, '42501', null, 'coach cannot reject');
select throws_ok($$select public.confirm_manual_payment((select payment_id from pay), 'x')$$, '42501', null, 'coach cannot confirm manually');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000041bb","role":"authenticated"}';
select throws_ok($$select public.confirm_manual_payment((select payment_id from pay), 'x')$$, '42501', null, 'athlete cannot confirm manually');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000041ab","role":"authenticated"}';
select throws_ok($$select public.confirm_manual_payment((select payment_id from pay), 'x')$$, '42501', null, 'inactive admin cannot confirm manually');
reset role;

select is((select status::text from public.payments where id = (select payment_id from pay)), 'pending', 'the payment is unchanged');

-- ---------------------------------------------------------------------------
-- Non-admins cannot write keys
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000041bb","role":"authenticated"}';
select throws_ok($$insert into public.breb_keys (key) values ('@p4x')$$, '42501', null, 'athlete cannot add a key');
update public.breb_keys set account_holder = 'Hack' where key = '@p4a';
delete from public.breb_keys where key = '@p4b';
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000041cc","role":"authenticated"}';
select throws_ok($$insert into public.breb_keys (key) values ('@p4y')$$, '42501', null, 'coach cannot add a key');
delete from public.breb_keys where key = '@p4a';
reset role;

select results_eq(
  $$select key, account_holder from public.breb_keys where key in ('@p4a', '@p4b') order by key$$,
  $$values ('@p4a'::text, null::text), ('@p4b'::text, null::text)$$,
  'athlete and coach updates and deletes change nothing'
);

-- ---------------------------------------------------------------------------
-- Admin multi-delete keeps at least one active key
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000041aa","role":"authenticated"}';
select throws_ok(
  $$delete from public.breb_keys where key in ('@p4a', '@p4b', '@p4c')$$,
  'P0001', null, 'deleting every active key in one statement fails'
);
select is((select count(*)::int from public.breb_keys where key in ('@p4a', '@p4b', '@p4c')), 3, 'and removes nothing');
select lives_ok($$delete from public.breb_keys where key in ('@p4a', '@p4c')$$, 'deleting while one active key remains works');
reset role;

select is((select count(*)::int from public.breb_keys where active), 1, 'one active key remains');

select * from finish();
rollback;
