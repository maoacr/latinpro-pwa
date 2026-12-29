-- P3 / S3, docs L60 (ADR-0034): the athlete may add the payment date and the transfer
-- reference when she submits her receipt (both optional, stored with the payment and
-- replaced on every new submission); each Bre-B key has an optional account holder.
begin;
create extension if not exists pgtap with schema extensions;

select plan(19);

-- ---------------------------------------------------------------------------
-- Fixtures (as the database owner)
--   A = admin ...1a   U = athlete, competitive level 3 ...1b   V = another athlete ...2b
--   C = coach ...1c   P = package ...1d
-- ---------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000121a', 'rcpt-admin@test.local'),
  ('00000000-0000-0000-0000-00000000121b', 'rcpt-athlete@test.local'),
  ('00000000-0000-0000-0000-00000000122b', 'rcpt-athlete2@test.local'),
  ('00000000-0000-0000-0000-00000000121c', 'rcpt-coach@test.local');

insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number) values
  ('00000000-0000-0000-0000-00000000121a', 'admin', 'rcptadmin', 'Ada', 'Admin', 'CC', '7601'),
  ('00000000-0000-0000-0000-00000000121b', 'athlete', 'rcptathlete', 'Ana', 'Uno', 'TI', '9601'),
  ('00000000-0000-0000-0000-00000000122b', 'athlete', 'rcptathletetwo', 'Bea', 'Dos', 'TI', '9602'),
  ('00000000-0000-0000-0000-00000000121c', 'coach', 'rcptcoach', 'Carla', 'Coach', 'CC', '8601');

insert into public.enrollments (athlete_id, discipline_id, modality, level)
select '00000000-0000-0000-0000-00000000121b', d.id, 'competitive', 3
from public.disciplines d where d.name = 'Gimnasia artística';

insert into public.packages (id, discipline_id, modality, level, name, classes_per_month, price_cop)
select '00000000-0000-0000-0000-00000000121d', d.id, 'competitive', 3, 'Recibos prueba N3', 12, 200000
from public.disciplines d where d.name = 'Gimnasia artística';

insert into public.plan_selections (athlete_id, package_id, personalized_qty, effective_month) values
  ('00000000-0000-0000-0000-00000000121b', '00000000-0000-0000-0000-00000000121d', 0, '2030-01-01');

select public.create_monthly_charges('2030-01-01');

create temp table pay as
select p.id as payment_id
from public.monthly_charges c join public.payments p on p.charge_id = c.id
where c.athlete_id = '00000000-0000-0000-0000-00000000121b' and c.period = '2030-01-01';
grant select on pay to public;

insert into storage.objects (bucket_id, name, owner, metadata) values
  ('receipts', '00000000-0000-0000-0000-00000000121b/a.webp', '00000000-0000-0000-0000-00000000121b',
   '{"mimetype":"image/webp","size":1000,"eTag":"\"e-a\""}'),
  ('receipts', '00000000-0000-0000-0000-00000000121b/b.webp', '00000000-0000-0000-0000-00000000121b',
   '{"mimetype":"image/webp","size":1000,"eTag":"\"e-b\""}'),
  ('receipts', '00000000-0000-0000-0000-00000000121b/c.webp', '00000000-0000-0000-0000-00000000121b',
   '{"mimetype":"image/webp","size":1000,"eTag":"\"e-c\""}'),
  ('receipts', '00000000-0000-0000-0000-00000000122b/v.webp', '00000000-0000-0000-0000-00000000122b',
   '{"mimetype":"image/webp","size":1000,"eTag":"\"e-v\""}');

-- ---------------------------------------------------------------------------
-- Schema and privileges
-- ---------------------------------------------------------------------------

select has_column('public', 'payments', 'paid_on', 'payments has the optional payment date');
select has_column('public', 'payments', 'transfer_reference', 'payments has the optional transfer reference');
select has_column('public', 'breb_keys', 'account_holder', 'breb_keys has the optional account holder');
select ok(
  has_function_privilege('authenticated', 'public.submit_payment_receipt(uuid, text, date, text)', 'execute')
  and not has_function_privilege('anon', 'public.submit_payment_receipt(uuid, text, date, text)', 'execute')
  and has_function_privilege('authenticated', 'public.submit_payment_receipt(uuid, text)', 'execute'),
  'authenticated (not anon) executes both submit_payment_receipt signatures'
);

-- ---------------------------------------------------------------------------
-- Validation leaves the payment unchanged
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000122b","role":"authenticated"}';
select throws_ok(
  $$select public.submit_payment_receipt((select payment_id from pay),
      '00000000-0000-0000-0000-00000000122b/v.webp', '2026-01-15', 'REF-AJENA')$$,
  'P0002', null, 'V: another athlete''s payment is not found (ownership before the details)'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000121c","role":"authenticated"}';
select throws_ok(
  $$select public.submit_payment_receipt((select payment_id from pay),
      '00000000-0000-0000-0000-00000000121b/a.webp', '2026-01-15', 'REF-COACH')$$,
  '42501', null, 'C: only the athlete submits her receipt with details'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000121b","role":"authenticated"}';
select throws_ok(
  $$select public.submit_payment_receipt((select payment_id from pay),
      '00000000-0000-0000-0000-00000000121b/a.webp',
      ((now() at time zone 'America/Bogota')::date + 1), null)$$,
  '23514', null, 'U: a payment date in the future is rejected'
);
select throws_ok(
  $$select public.submit_payment_receipt((select payment_id from pay),
      '00000000-0000-0000-0000-00000000121b/a.webp', null, repeat('x', 101))$$,
  '23514', null, 'U: a transfer reference longer than 100 characters is rejected'
);
reset role;

select results_eq(
  $$select status::text, receipt_path, paid_on, transfer_reference from public.payments
    where id = (select payment_id from pay)$$,
  $$values ('pending'::text, null::text, null::date, null::text)$$,
  'rejected submissions (other athlete, coach, bad details) leave the payment pending and without details'
);

-- ---------------------------------------------------------------------------
-- Submission with details; replaced on the next submission
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000121b","role":"authenticated"}';
select lives_ok(
  $$select public.submit_payment_receipt((select payment_id from pay),
      '00000000-0000-0000-0000-00000000121b/a.webp', '2026-01-15', '  REF-123  ')$$,
  'U: submits her receipt with payment date and reference'
);
reset role;

select results_eq(
  $$select status::text, paid_on, transfer_reference from public.payments
    where id = (select payment_id from pay)$$,
  $$values ('to_confirm'::text, '2026-01-15'::date, 'REF-123'::text)$$,
  'the payment date and the trimmed reference are stored'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000121a","role":"authenticated"}';
select lives_ok(
  $$select public.reject_payment((select payment_id from pay), 'No se ve la referencia')$$,
  'A: rejects the payment'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000121b","role":"authenticated"}';
select lives_ok(
  $$select public.submit_payment_receipt((select payment_id from pay),
      '00000000-0000-0000-0000-00000000121b/b.webp')$$,
  'U: the two-argument signature submits a new receipt without details'
);
reset role;

select results_eq(
  $$select status::text, receipt_path, paid_on, transfer_reference from public.payments
    where id = (select payment_id from pay)$$,
  $$values ('to_confirm'::text, '00000000-0000-0000-0000-00000000121b/b.webp'::text, null::date, null::text)$$,
  'a new submission without details clears the previous date and reference'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000121a","role":"authenticated"}';
select public.reject_payment((select payment_id from pay), 'Otra vez');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000121b","role":"authenticated"}';
select lives_ok(
  $$select public.submit_payment_receipt((select payment_id from pay),
      '00000000-0000-0000-0000-00000000121b/c.webp', null, '   ')$$,
  'U: submits a receipt with a blank reference'
);
reset role;

select is(
  (select transfer_reference from public.payments where id = (select payment_id from pay)),
  null,
  'a blank reference is stored as null'
);

-- ---------------------------------------------------------------------------
-- Bre-B key account holder
-- ---------------------------------------------------------------------------

select throws_ok(
  $$insert into public.breb_keys (label, key, account_holder) values ('X', '@rcpt-blank', '   ')$$,
  '23514', null, 'a blank account holder is rejected'
);

insert into public.breb_keys (label, key, account_holder) values ('Rcpt', '@rcpt-holder', 'Club Latin Pro');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000121b","role":"authenticated"}';
select results_eq(
  $$select account_holder from public.breb_keys where key = '@rcpt-holder'$$,
  $$values ('Club Latin Pro'::text)$$,
  'U: the athlete reads the account holder of an active key'
);
update public.breb_keys set account_holder = 'Hack' where key = '@rcpt-holder';
reset role;

select is(
  (select account_holder from public.breb_keys where key = '@rcpt-holder'),
  'Club Latin Pro',
  'U: the athlete cannot change a key'
);

select * from finish();
rollback;
