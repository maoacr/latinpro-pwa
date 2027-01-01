-- ADR-0007, ADR-0015, ADR-0036, L97: an admin lets another one go and brings her back, corrects
-- her document, and opens the accounts that failed attempts locked. There is always an active admin.
begin;
create extension if not exists pgtap with schema extensions;

select plan(80);

-- Only the admins of this test count.
delete from public.profiles where role = 'admin';
delete from public.login_attempts;

create function pg_temp.id(p text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000040' || p)::uuid;
$$;
insert into auth.users (id, email, encrypted_password)
select pg_temp.id(x.id), 'acc-' || x.id || '@test.local', extensions.crypt('4000' || x.id, extensions.gen_salt('bf', 4))
from (values ('a1'), ('a2'), ('a3'), ('c1'), ('b1'), ('b2')) as x (id);
insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number) values
  (pg_temp.id('a1'), 'admin', 'accada', 'Ada', 'Uno', 'CC', '400001'),
  (pg_temp.id('a2'), 'admin', 'accbea', 'Bea', 'Dos', 'CC', '400002'),
  (pg_temp.id('c1'), 'coach', 'acccoach', 'Carla', 'Coach', 'CC', '400004'),
  (pg_temp.id('b1'), 'athlete', 'acceva', 'Eva', 'Uno', 'TI', '400005'),
  (pg_temp.id('b2'), 'athlete', 'accluz', 'Luz', 'Dos', 'TI', '400006');
insert into auth.sessions (id, user_id)
select gen_random_uuid(), u.id from auth.users u where u.email like 'acc-%@test.local';
insert into public.push_subscriptions (profile_id, endpoint, p256dh, auth)
select pg_temp.id('a2'), 'https://push.test/acc-a2', repeat('k', 87), repeat('a', 22);

create function pg_temp.login(p text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(p), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.retire(p text, p_kind public.status_reason_kind default 'city_change', p_reason text default null)
returns text language sql as $$
  select public.retire_admin(pg_temp.id(p), p_kind, p_reason) ->> 'status';
$$;
create function pg_temp.reactivate(p text) returns text language sql as $$
  select public.reactivate_admin(pg_temp.id(p)) ->> 'status';
$$;
create function pg_temp.unlock(p text) returns text language sql as $$
  select public.unlock_account(pg_temp.id(p)) ->> 'status';
$$;
create function pg_temp.status(p text) returns text language sql security definer as $$
  select concat_ws(' ', x.status, x.status_reason_kind, x.status_reason) from public.profiles x where x.id = pg_temp.id(p);
$$;
create function pg_temp.sessions(p text) returns integer language sql security definer as $$
  select count(*)::integer from auth.sessions s where s.user_id = pg_temp.id(p);
$$;
create function pg_temp.devices(p text) returns integer language sql security definer as $$
  select count(*)::integer from public.push_subscriptions s where s.profile_id = pg_temp.id(p);
$$;
create function pg_temp.audit(p text) returns setof text language sql security definer as $$
  select concat_ws(' ', right(l.actor_id::text, 2), l.action, l.details)
  from public.audit_log l where l.entity_id = pg_temp.id(p)::text order by l.at, l.id;
$$;
-- `p_count` attempts, one each 10 seconds, the last one `p_ago` ago.
create function pg_temp.attempts(p_username text, p_count integer, p_ip inet default null, p_ago interval default '0', p_success boolean default false)
returns void language sql security definer as $$
  insert into public.login_attempts (username, ip, success, at)
  select p_username, p_ip, p_success, now() - p_ago - (n - 1) * interval '10 seconds' from generate_series(1, p_count) n;
$$;

-- ---------------------------------------------------------------------------
-- Who may
-- ---------------------------------------------------------------------------
select ok(not has_function_privilege('anon', f, 'execute'), 'anon cannot call ' || f)
from unnest(array[
  'public.retire_admin(uuid, public.status_reason_kind, text)', 'public.reactivate_admin(uuid)',
  'public.unlock_account(uuid)', 'public.account_lock(uuid)', 'public.locked_accounts()'
]) as f;
select ok(not has_function_privilege('authenticated', f, 'execute'), 'nobody calls ' || f || ' from the API')
from unnest(array['public.locked_usernames()', 'public.locked_networks()', 'public.lock_admins()']) as f;

set local role authenticated;
select pg_temp.login('c1');
select throws_ok($$select pg_temp.retire('a2')$$, '42501', null, 'a coach lets nobody go');
select throws_ok($$select pg_temp.reactivate('a2')$$, '42501', null, 'nor brings anybody back');
select throws_ok($$select pg_temp.unlock('b1')$$, '42501', null, 'nor opens an account');
select throws_ok($$select public.account_lock(pg_temp.id('b1'))$$, '42501', null, 'nor reads if it is locked');
select throws_ok($$select public.locked_accounts()$$, '42501', null, 'nor which ones are');
select pg_temp.login('b1');
select throws_ok($$select pg_temp.unlock('b1')$$, '42501', null, 'an athlete does not open her own account');

-- ---------------------------------------------------------------------------
-- Dar de baja
-- ---------------------------------------------------------------------------
select pg_temp.login('a1');
select throws_ok($$select pg_temp.retire('a2', null)$$, '23514', null, 'a reason is required');
select throws_ok($$select pg_temp.retire('a2', 'other', '  ')$$, '23514', null, '"Otro" says which');
select throws_ok($$select pg_temp.retire('a2', 'other', repeat('x', 301))$$, '23514', null, 'up to 300 characters');
select is(pg_temp.retire('a1'), 'self', 'nobody lets herself go');
select is(pg_temp.retire('c1'), 'not_found', 'a coach leaves with retire_coach()');
select is(pg_temp.retire('ff'), 'not_found', 'an unknown id');
select is_empty($$select pg_temp.audit('a2')$$, 'nothing happened yet');

select pg_temp.login('a2');
select ok(public.is_admin(), 'before, she is an admin');
select pg_temp.login('a1');
select is(pg_temp.retire('a2', 'other', ' Dejó la academia '), 'saved', 'she leaves, with a reason');
select is(pg_temp.status('a2'), 'retired other Dejó la academia', 'her account is out');
select is(pg_temp.sessions('a2'), 0, 'her sessions end');
select is(pg_temp.sessions('a1'), 1, 'and only hers');
select is(pg_temp.devices('a2'), 0, 'her phone gets no more notices');
select results_eq($$select pg_temp.audit('a2')$$,
  array['a1 admin.retired {"reason": "Dejó la academia", "reason_kind": "other", "previous_status": "active"}'], 'who did it, and why');
select is(pg_temp.retire('a2'), 'conflict', 'she is already out');

-- With a token that has not expired yet.
select pg_temp.login('a2');
select ok(not public.is_admin(), 'she is no longer an admin');
select is((select count(*)::integer from public.profiles), 1, 'she reads only her own row');
select throws_ok($$select pg_temp.retire('a1')$$, '42501', null, 'she cannot let anybody go');
select throws_ok($$select pg_temp.reactivate('a2')$$, '42501', null, 'nor bring herself back');

-- ---------------------------------------------------------------------------
-- There is always an active admin
-- ---------------------------------------------------------------------------
reset role;
select throws_ok($$update public.profiles set status = 'retired', status_reason_kind = 'injury' where id = pg_temp.id('a1')$$,
  '23514', 'profiles: the academy needs an active admin', 'the last one stays, whoever writes');
select throws_ok($$update public.profiles set role = 'coach' where id = pg_temp.id('a1')$$, '23514', null, 'also with another role');
select throws_ok($$update public.profiles set status = 'retired', status_reason_kind = 'injury' where role = 'admin'$$,
  '23514', null, 'and with all of them at once');
select is(pg_temp.status('a1'), 'active', 'she is still active');

-- ---------------------------------------------------------------------------
-- Reactivar
-- ---------------------------------------------------------------------------
set local role authenticated;
select pg_temp.login('a1');
select is(pg_temp.reactivate('a1'), 'conflict', 'she is already active');
select is(pg_temp.reactivate('c1'), 'not_found', 'only admins');
select is(pg_temp.reactivate('a2'), 'saved', 'she comes back');
select is(pg_temp.status('a2'), 'active', 'without a reason');
select is((select count(*)::integer from pg_temp.audit('a2')), 2, 'and it is audited');
select pg_temp.login('a2');
select ok(public.is_admin(), 'she is an admin again');

-- ---------------------------------------------------------------------------
-- Only through the functions
-- ---------------------------------------------------------------------------
select throws_ok($$update public.profiles set status = 'retired' where id = pg_temp.id('a1')$$, '42501',
  'profiles: an admin only changes with retire_admin() and reactivate_admin()', 'the API does not let an admin go');
select throws_ok($$update public.profiles set role = 'coach' where id = pg_temp.id('a1')$$, '42501', null, 'nor changes her role');
select throws_ok($$update public.profiles set role = 'admin' where id = pg_temp.id('c1')$$, '42501', null, 'nor makes an admin of a coach');
delete from public.profiles where id = pg_temp.id('a1');
select is(pg_temp.status('a1'), 'active', 'nor deletes one');
select throws_ok($$insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number)
  values (pg_temp.id('a3'), 'admin', 'acctres', 'Tres', 'Tres', 'CC', '400003')$$, '42501', null, 'nor creates one');
select lives_ok($$update public.profiles set status = 'retired', status_reason_kind = 'injury' where id = pg_temp.id('b2')$$,
  'an athlete changes as before');
select lives_ok($$update public.profiles set status = 'active', status_reason_kind = null where id = pg_temp.id('b2')$$, 'and comes back');

-- ---------------------------------------------------------------------------
-- The document of another admin
-- ---------------------------------------------------------------------------
select is(public.correct_document(pg_temp.id('a2'), 'CC', '400102') ->> 'status', 'not_found', 'never her own');
select throws_ok($$select public.correct_document(pg_temp.id('a1'), 'RC', '400101')$$, '23514', null, 'an admin cannot have an RC');
select is(public.correct_document(pg_temp.id('a1'), 'CC', '400101') ->> 'status', 'saved', 'the one of another admin');
select is(pg_temp.sessions('a1'), 0, 'whose sessions end');
select results_eq($$select pg_temp.audit('a1')$$,
  array['a2 admin.document_corrected {"type": "CC", "previous_type": "CC", "number_changed": true}'], 'audited without the number');

-- ---------------------------------------------------------------------------
-- Locked accounts
-- ---------------------------------------------------------------------------
select pg_temp.login('a1');
create function pg_temp.lock(p text) returns jsonb language sql as $$ select public.account_lock(pg_temp.id(p)); $$;
select is(pg_temp.lock('b1'), '{"account": null, "network": null}', 'nobody tried');
select is(public.locked_accounts(), '{"accounts": [], "networks": {"count": 0, "until": null}}', 'nothing is locked');

select pg_temp.attempts('acceva', 4);
select is(pg_temp.lock('b1') -> 'account', 'null', '4 failures do not lock');
select is(pg_temp.unlock('b1'), 'open', 'so there is nothing to open');
select is_empty($$select pg_temp.audit('b1')$$, 'nor to audit');
select pg_temp.attempts('acceva', 2, null, '1 minute');
select is(pg_temp.lock('b1') -> 'account', jsonb_build_object('failures', 6, 'until', now() - interval '1 minute' + interval '15 minutes'),
  'the fifth most recent says until when');
select pg_temp.attempts('accluz', 5, null, '14 minutes 30 seconds');
select is(pg_temp.lock('b2') -> 'account', 'null', 'failures older than 15 minutes do not count');
select pg_temp.attempts('accluz', 4, null, '2 minutes');
select pg_temp.attempts('accluz', 1, null, '1 minute', true);
select pg_temp.attempts('accluz', 4);
select is(pg_temp.lock('b2') -> 'account', 'null', 'nor the ones before she signed in');
select pg_temp.attempts('acccoach', 5);
select pg_temp.attempts('accbea', 5, null, '30 seconds');
select pg_temp.attempts('nadie', 9);
select is(
  (select jsonb_agg(concat_ws(' ', a ->> 'role', a ->> 'name', a ->> 'failures')) from jsonb_array_elements(public.locked_accounts() -> 'accounts') a),
  '["coach Carla Coach 5", "athlete Eva Uno 6", "admin Bea Dos 5"]', 'of any role, the last to open first, and without names nobody has');

select is(pg_temp.unlock('ff'), 'not_found', 'an unknown id');
select is(pg_temp.unlock('b1'), 'saved', 'the admin opens it');
select is(pg_temp.lock('b1') -> 'account', 'null', 'it is open at once');
select results_eq($$select pg_temp.audit('b1')$$, array['a1 athlete.unlocked {"failed_attempts": 6}'], 'audited');
select is(pg_temp.unlock('c1') || ' ' || pg_temp.unlock('a2'), 'saved saved', 'also the one of a coach and of an admin');
select is(jsonb_array_length(public.locked_accounts() -> 'accounts'), 0, 'no account is locked');
reset role;
select is((select count(*)::integer from public.login_attempts where username = 'acceva'), 6, 'no attempt is deleted');
select is((select count(*)::integer from public.login_attempts where username = 'accluz' and cleared_at is not null), 0, 'and nobody else changes');

-- ---------------------------------------------------------------------------
-- Locked networks
-- ---------------------------------------------------------------------------
select pg_temp.attempts('acceva', 5, '203.0.113.7');
select pg_temp.attempts('accluz', 25, '203.0.113.7', '1 minute');
set local role authenticated;
select is(public.locked_accounts() #>> '{networks,count}', '1', '30 failures lock a network');
select ok(pg_temp.lock('b1') #>> '{network,until}' is not null and pg_temp.lock('b1') -> 'account' <> 'null',
  'who tried from it reads both');
select is(pg_temp.unlock('b1'), 'saved', 'opening the account');
select is(pg_temp.lock('b1') -> 'account', 'null', 'opens the account');
select is((pg_temp.lock('b1') #>> '{network,until}')::timestamptz, now() - interval '1 minute' - interval '240 seconds' + interval '15 minutes',
  'and the network stays locked until its thirtieth failure leaves');
select is(pg_temp.lock('c1') -> 'network', 'null', 'who did not try from it reads nothing');
select ok(public.locked_accounts()::text !~ '203' and pg_temp.lock('b1')::text !~ '203', 'the address of the network is not told');

-- The settings of the academy, not the defaults.
reset role;
update public.settings set value = '7' where key = 'lockout_user_max';
select pg_temp.attempts('acccoach', 6);
set local role authenticated;
select is(pg_temp.lock('c1') -> 'account', 'null', 'the limit of the settings');

select * from finish();
rollback;
