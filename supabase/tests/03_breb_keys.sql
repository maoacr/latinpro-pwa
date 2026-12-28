-- S6 / ADR-0034: the last active Bre-B key cannot be deleted or deactivated, so
-- athletes always have a way to pay.
begin;
create extension if not exists pgtap with schema extensions;

select plan(12);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@test.local');
insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number) values
  ('00000000-0000-0000-0000-00000000000a', 'admin', 'adminone', 'Ada', 'Admin', 'CC', '7001');

-- Only the seeded key exists: even the owner cannot remove or deactivate it.
select throws_ok(
  $$delete from public.breb_keys where key = '@3232940600'$$,
  'P0001', 'breb_keys: at least one active Bre-B key is required',
  'owner: the last active key cannot be deleted'
);
select throws_ok(
  $$update public.breb_keys set active = false where key = '@3232940600'$$,
  'P0001', 'breb_keys: at least one active Bre-B key is required',
  'owner: the last active key cannot be deactivated'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';

select throws_ok(
  $$delete from public.breb_keys where key = '@3232940600'$$,
  'P0001', 'breb_keys: at least one active Bre-B key is required',
  'admin: the last active key cannot be deleted'
);
select throws_ok(
  $$insert into public.breb_keys (key) values ('@3232940600')$$,
  '23505', null, 'admin: keys are unique'
);
select throws_ok(
  $$insert into public.breb_keys (key) values ('  ')$$,
  '23514', null, 'admin: key cannot be blank'
);
select lives_ok(
  $$insert into public.breb_keys (key) values ('@nueva')$$,
  'admin: adds a second key (label optional)'
);
select is(
  (select active from public.breb_keys where key = '@nueva'), true,
  'admin: new keys are active by default'
);
select lives_ok(
  $$update public.breb_keys set active = false where key = '@3232940600'$$,
  'admin: deactivates a key while another stays active'
);
select throws_ok(
  $$update public.breb_keys set active = false where key = '@nueva'$$,
  'P0001', 'breb_keys: at least one active Bre-B key is required',
  'admin: the now-last active key cannot be deactivated'
);
select lives_ok(
  $$delete from public.breb_keys where key = '@3232940600'$$,
  'admin: deletes an inactive key'
);
select throws_ok(
  $$delete from public.breb_keys$$,
  'P0001', 'breb_keys: at least one active Bre-B key is required',
  'admin: deleting every key is rejected'
);
reset role;

select is(
  (select count(*)::int from public.audit_log
    where entity = 'breb_keys' and actor_id = '00000000-0000-0000-0000-00000000000a'),
  3,
  'admin Bre-B writes audited (insert, update, delete)'
);

select * from finish();
rollback;
