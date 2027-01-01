-- Expired receipts (ADR-0014, ADR-0028): only the files past their own date, never one in review,
-- with the payment and its history intact, once, and by nobody but the job.
begin;
create extension if not exists pgtap with schema extensions;

select plan(43);

insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000043' || k)::uuid, 'retention-' || k || '@test.local'
from unnest(array['aa', 'b1', 'b2']) k;
insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number, is_minor) values
  ('00000000-0000-0000-0000-0000000043aa', 'admin', 'retentionadmin', 'Ada', 'Admin', 'CC', '430001', false),
  ('00000000-0000-0000-0000-0000000043b1', 'athlete', 'retentionone', 'Bea', 'Atleta', 'TI', '430002', true),
  ('00000000-0000-0000-0000-0000000043b2', 'athlete', 'retentiontwo', 'Berta', 'Otra', 'TI', '430003', true);

create function pg_temp.id(k text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000043' || k)::uuid;
$$;
create function pg_temp.act_as(k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(k), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.file(name text, k text default 'b1') returns text language sql immutable as $$
  select pg_temp.id(k) || '/' || name || '.webp';
$$;
-- The names of this test that the job would delete.
create function pg_temp.expired() returns text language sql stable as $$
  select coalesce(string_agg(split_part(split_part(r.path, '/', 2), '.', 1), ' ' order by r.path), '-')
  from public.expired_receipts(null) r where r.path like '00000000-0000-0000-0000-0000000043%';
$$;
-- What Storage does when the app deletes a file.
create function pg_temp.delete_file(p_path text) returns void language sql as $$
  select set_config('storage.allow_delete_query', 'true', true);
  delete from storage.objects where bucket_id = 'receipts' and name = p_path;
$$;

insert into storage.objects (bucket_id, name, metadata)
select 'receipts', pg_temp.file(f), '{"mimetype": "image/webp", "size": 1000, "eTag": "\"x\""}'::jsonb
from unnest(array['old', 'recent', 'review', 'first', 'second', 'twice', 'before']) f;

-- A charge of every month from January 2031, with its pending payment.
create temp table fx (name text primary key, payment_id uuid);
grant select on fx to public;
do $$
declare
  v_name text;
  v_month date := '2031-01-01';
  v_charge uuid;
  v_payment uuid;
begin
  foreach v_name in array array['old', 'recent', 'review', 'replaced', 'twice-a', 'twice-b', 'before', 'none'] loop
    insert into public.monthly_charges (athlete_id, period, kind, classes_included, total_cop, note)
    values (pg_temp.id('b1'), v_month, 'manual_prorated', 3, 75000, 'Prueba') returning id into v_charge;
    insert into public.payments (charge_id) values (v_charge) returning id into v_payment;
    insert into fx values (v_name, v_payment);
    v_month := v_month + interval '1 month';
  end loop;
end;
$$;

create function pg_temp.payment(n text) returns uuid language sql stable as $$
  select payment_id from fx where name = n;
$$;
create function pg_temp.submit(n text, f text) returns void language sql as $$
  select pg_temp.act_as('b1');
  select public.submit_payment_receipt(pg_temp.payment(n), pg_temp.file(f), null, 'REF-' || n);
$$;
-- Moves the date of a receipt, as if time had passed.
create function pg_temp.expires(f text, p_at timestamptz) returns void language plpgsql as $$
begin
  alter table public.payment_events disable trigger payment_events_no_update_delete;
  update public.payment_events set receipt_expires_at = p_at where receipt_path = pg_temp.file(f) and action = 'receipt_submitted';
  alter table public.payment_events enable trigger payment_events_no_update_delete;
  update public.payments set receipt_expires_at = p_at where receipt_path = pg_temp.file(f);
end;
$$;

-- ---------------------------------------------------------------------------
-- Who
-- ---------------------------------------------------------------------------

select ok(not has_function_privilege(r, f, 'execute'), r || ' cannot execute ' || f)
from unnest(array['anon', 'authenticated']) r,
  unnest(array[
    'public.expired_receipts(integer)', 'public.settle_deleted_receipts(text[])',
    'public.run_receipt_retention()', 'public.call_app(text)'
  ]) f;
select ok(has_function_privilege('service_role', f, 'execute'), 'the app executes ' || f)
from unnest(array['public.expired_receipts(integer)', 'public.settle_deleted_receipts(text[])']) f;
select is((select schedule from cron.job where jobname = 'receipt-retention'), '43 * * * *', 'the job runs every hour');

-- ---------------------------------------------------------------------------
-- Each receipt keeps its own date
-- ---------------------------------------------------------------------------

update public.settings set value = '6' where key = 'receipt_retention_months';
select pg_temp.submit('old', 'old');
update public.settings set value = '24' where key = 'receipt_retention_months';
select pg_temp.submit('recent', 'recent');
select results_eq(
  $$select e.receipt_expires_at = now() + interval '6 months', p.receipt_expires_at = e.receipt_expires_at
    from public.payment_events e join public.payments p on p.id = e.payment_id
    where e.action = 'receipt_submitted' and p.id = pg_temp.payment('old')$$,
  $$values (true, true)$$, 'the submission keeps the date, and the setting only counts for the next ones'
);
select is(
  (select receipt_expires_at from public.payments where id = pg_temp.payment('recent')), now() + interval '24 months',
  'which get the new one'
);
select pg_temp.act_as('aa');
select public.confirm_payment(pg_temp.payment(n)) from unnest(array['old', 'recent']) n;
select is(
  (select count(*)::integer from public.payment_events where action = 'confirmed' and receipt_expires_at is not null
    and payment_id = pg_temp.payment('old')), 0, 'only the submission has it'
);
select is(pg_temp.expired(), '-', 'nothing expired yet');

-- ---------------------------------------------------------------------------
-- What expires
-- ---------------------------------------------------------------------------

select pg_temp.expires('old', now() + interval '1 second');
select is(pg_temp.expired(), '-', 'a second before its date it stays');
select pg_temp.expires('old', now());
select is(pg_temp.expired(), 'old', 'at its date it goes, and only that one');

select pg_temp.submit('review', 'review');
select pg_temp.expires('review', now() - interval '1 year');
select is(pg_temp.expired(), 'old', 'one still to confirm waits for the admin');

-- Rejected and replaced: each file has its own date.
select pg_temp.submit('replaced', 'first');
select pg_temp.act_as('aa');
select public.reject_payment(pg_temp.payment('replaced'), 'Ilegible');
select pg_temp.expires('first', now() - interval '1 day');
select is(pg_temp.expired(), 'first old', 'a rejected one expires too');
select pg_temp.submit('replaced', 'second');
select is(pg_temp.expired(), 'first old', 'also after another receipt takes its place, which stays');

-- The same file in two payments.
select pg_temp.submit('twice-a', 'twice');
select pg_temp.expires('twice', now() - interval '1 day');
select pg_temp.submit('twice-b', 'twice');
select pg_temp.act_as('aa');
select public.confirm_payment(pg_temp.payment(n)) from unnest(array['twice-a', 'twice-b']) n;
select is(pg_temp.expired(), 'first old', 'a file used twice waits for its last date');

-- Submitted before the submissions kept their date.
select pg_temp.submit('before', 'before');
select pg_temp.act_as('aa');
select public.reject_payment(pg_temp.payment('before'), 'Ilegible');
select pg_temp.expires('before', null);
select is(pg_temp.expired(), 'first old', 'without a date nothing is deleted');
update public.payments set receipt_expires_at = now() - interval '1 day' where id = pg_temp.payment('before');
select is(pg_temp.expired(), 'before first old', 'an earlier receipt uses the date of its payment');
update public.payments set receipt_path = pg_temp.file('recent') where id = pg_temp.payment('before');
select is(pg_temp.expired(), 'first old', 'and, once replaced, the longest time there is');
update public.payments set receipt_path = pg_temp.file('before'), receipt_expires_at = now() + interval '1 year'
where id = pg_temp.payment('before');

select is((select count(*)::integer from public.expired_receipts(1)), 1, 'the app takes them in groups');

-- ---------------------------------------------------------------------------
-- Recording it
-- ---------------------------------------------------------------------------

create temp table kept as
select p.id, to_jsonb(p) - 'receipt_deleted_at' - 'updated_at' as payment, to_jsonb(c) as charge
from public.payments p join public.monthly_charges c on c.id = p.charge_id where p.athlete_id = pg_temp.id('b1');
create temp table kept_events as
select e.* from public.payment_events e join fx on fx.payment_id = e.payment_id;
select set_config('request.jwt.claims', '', true);

select is(public.settle_deleted_receipts(array[pg_temp.file('old')]), 0, 'a file that is still there was not deleted');
select pg_temp.delete_file(pg_temp.file(f)) from unnest(array['old', 'review']) f;
select is(
  public.settle_deleted_receipts(array[pg_temp.file('old'), pg_temp.file('review'), pg_temp.file('recent'), 'x/y.pdf']), 1,
  'it marks the one that expired and is gone, whatever it is asked'
);
select results_eq(
  $$select fx.name from public.payments p join fx on fx.payment_id = p.id where p.receipt_deleted_at is not null$$,
  $$values ('old')$$, 'the payment says that its receipt was deleted'
);
select is(pg_temp.expired(), 'first', 'and it leaves the list');
select is(public.settle_deleted_receipts(array[pg_temp.file('old')]), 0, 'a second time changes nothing');

select pg_temp.delete_file(pg_temp.file('first'));
select is(public.settle_deleted_receipts(array[pg_temp.file('first')]), 1, 'a replaced one is recorded too');
select is(
  (select receipt_deleted_at from public.payments where id = pg_temp.payment('replaced')), null,
  'without touching the receipt that took its place'
);
select is(pg_temp.expired(), '-', 'nothing is left to delete');

select results_eq(
  $$select fx.name, e.from_status::text, e.to_status::text, e.receipt_path, e.actor_id
    from public.payment_events e join fx on fx.payment_id = e.payment_id where e.action = 'receipt_deleted' order by e.id$$,
  $$values ('old', 'confirmed', 'confirmed', pg_temp.file('old'), null::uuid),
           ('replaced', 'to_confirm', 'to_confirm', pg_temp.file('first'), null)$$,
  'the history of each payment has its deletion once, by the system'
);
select results_eq(
  $$select entity_id, details ->> 'athlete_id', actor_id from public.audit_log where action = 'payment.receipt_deleted' order by id$$,
  $$values (pg_temp.payment('old')::text, pg_temp.id('b1')::text, null::uuid), (pg_temp.payment('replaced')::text, pg_temp.id('b1')::text, null)$$,
  'and so does the record of changes'
);

-- ---------------------------------------------------------------------------
-- What stays
-- ---------------------------------------------------------------------------

select results_eq(
  $$select p.id, to_jsonb(p) - 'receipt_deleted_at' - 'updated_at', to_jsonb(c)
    from public.payments p join public.monthly_charges c on c.id = p.charge_id where p.athlete_id = pg_temp.id('b1') order by p.id$$,
  $$select id, payment, charge from kept order by id$$, 'the payments and their charges are the same, with the reference and the amount'
);
select is_empty(
  $$select to_jsonb(k) from kept_events k except select to_jsonb(e) from public.payment_events e$$, 'their history too'
);
select is(
  (select count(*)::integer from storage.objects where bucket_id = 'receipts' and name like pg_temp.id('b1') || '/%'), 4,
  'and the other files'
);
set local role authenticated;
select pg_temp.act_as('b1');
select is(
  (select status::text || ' ' || (receipt_deleted_at is not null) from public.payments where id = pg_temp.payment('old')),
  'confirmed true', 'she still sees her payment confirmed, and that its receipt is gone'
);
reset role;

-- ---------------------------------------------------------------------------
-- The job calls the app only with something to delete, and where the app said
-- ---------------------------------------------------------------------------

select set_config('request.jwt.claims', '', true);
delete from net.http_request_queue;
delete from vault.secrets where name = 'notice_sender';
select pg_temp.expires('recent', now() - interval '1 day');
select public.run_receipt_retention();
select is((select count(*)::integer from net.http_request_queue), 0, 'before the app connects it does nothing');
select public.connect_notice_sender('https://app.test/api/avisos', 'a-secret-of-the-tests');
select public.run_receipt_retention();
select results_eq(
  $$select url, headers ->> 'Authorization' from net.http_request_queue$$,
  $$values ('https://app.test/api/pagos/limpieza', 'Bearer a-secret-of-the-tests')$$, 'then it calls its route with the secret'
);
delete from net.http_request_queue;
select pg_temp.expires('recent', now() + interval '1 day');
select public.run_receipt_retention();
select is((select count(*)::integer from net.http_request_queue), 0, 'without expired receipts it does not call');
insert into storage.objects (bucket_id, name, created_at) values ('documents', pg_temp.id('b1') || '/x.pdf', now() - interval '1 day');
select public.run_document_cleanup();
select is(
  (select url from net.http_request_queue), 'https://app.test/api/documentos/limpieza', 'the cleanup of documents calls its own'
);

select * from finish();
rollback;
