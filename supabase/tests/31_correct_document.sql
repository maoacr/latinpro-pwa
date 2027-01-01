-- ADR-0007, ADR-0036, L86: the admin corrects a document; the number and the password change
-- together or not at all.
begin;
create extension if not exists pgtap with schema extensions;

select plan(47);

insert into auth.users (id, email, encrypted_password) values
  ('00000000-0000-0000-0000-0000000031aa', 'doc-admin@test.local', extensions.crypt('310001', extensions.gen_salt('bf', 4))),
  ('00000000-0000-0000-0000-0000000031ab', 'doc-admin2@test.local', extensions.crypt('310002', extensions.gen_salt('bf', 4))),
  ('00000000-0000-0000-0000-0000000031c1', 'doc-coach@test.local', extensions.crypt('310003', extensions.gen_salt('bf', 4))),
  ('00000000-0000-0000-0000-0000000031b1', 'doc-bea@test.local', extensions.crypt('310004', extensions.gen_salt('bf', 4))),
  ('00000000-0000-0000-0000-0000000031b2', 'doc-eva@test.local', extensions.crypt('310005', extensions.gen_salt('bf', 4)));
insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number, status, status_reason_kind) values
  ('00000000-0000-0000-0000-0000000031aa', 'admin', 'docadmin', 'Ada', 'Admin', 'CC', '310001', 'active', null),
  ('00000000-0000-0000-0000-0000000031ab', 'admin', 'docadmin2', 'Otra', 'Admin', 'CC', '310002', 'active', null),
  ('00000000-0000-0000-0000-0000000031c1', 'coach', 'doccoach', 'Carla', 'Coach', 'CC', '310003', 'active', null),
  ('00000000-0000-0000-0000-0000000031b1', 'athlete', 'docbea', 'Bea', 'Uno', 'RC', '310004', 'active', null),
  ('00000000-0000-0000-0000-0000000031b2', 'athlete', 'doceva', 'Eva', 'Dos', 'TI', '310005', 'retired', 'injury');
insert into auth.sessions (id, user_id)
select gen_random_uuid(), u.id from auth.users u where u.email like 'doc-%@test.local';
insert into public.login_attempts (username, success) select 'docbea', false from generate_series(1, 6);
insert into public.login_attempts (username, success) values ('docbea', true), ('doceva', false);

create function pg_temp.id(p text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000031' || p)::uuid;
$$;
create function pg_temp.login(p text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(p), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.fix(p text, p_type public.doc_type, p_number text) returns text language sql as $$
  select public.correct_document(pg_temp.id(p), p_type, p_number) ->> 'status';
$$;
create function pg_temp.document(p text) returns text language sql security definer as $$
  select x.doc_type || ' ' || x.doc_number from public.profiles x where x.id = pg_temp.id(p);
$$;
-- Whether she signs in with this password.
create function pg_temp.opens(p text, p_password text) returns boolean language sql security definer as $$
  select u.encrypted_password = extensions.crypt(p_password, u.encrypted_password) from auth.users u where u.id = pg_temp.id(p);
$$;
create function pg_temp.sessions(p text) returns integer language sql security definer as $$
  select count(*)::integer from auth.sessions s where s.user_id = pg_temp.id(p);
$$;
create function pg_temp.failures(p_username text) returns integer language sql security definer as $$
  select count(*)::integer from public.login_attempts l where l.username = p_username and not l.success and l.cleared_at is null;
$$;
create function pg_temp.audit(p text) returns setof text language sql security definer as $$
  select concat_ws(' ', right(l.actor_id::text, 2), l.action, l.details)
  from public.audit_log l where l.entity_id = pg_temp.id(p)::text order by l.at, l.id;
$$;

-- ---------------------------------------------------------------------------
-- Who may
-- ---------------------------------------------------------------------------
select ok(not has_function_privilege('anon', 'public.correct_document(uuid, public.doc_type, text)', 'execute'), 'anon cannot call it');
set local role authenticated;
select pg_temp.login('c1');
select throws_ok($$select pg_temp.fix('b1', 'TI', '310104')$$, '42501', null, 'a coach cannot correct a document');
select pg_temp.login('b1');
select throws_ok($$select pg_temp.fix('b1', 'TI', '310104')$$, '42501', null, 'an athlete cannot correct her own');

select pg_temp.login('aa');
select is(pg_temp.fix('ab', 'CC', '310001'), 'duplicate', 'the one of another admin follows the same rules (L97)');
select is(pg_temp.fix('aa', 'CC', '310102'), 'not_found', 'an admin does not correct her own (L97)');
select is(pg_temp.fix('ff', 'CC', '310102'), 'not_found', 'an unknown id');
select is(pg_temp.document('ab'), 'CC 310002', 'the other admin keeps her document');

-- ---------------------------------------------------------------------------
-- What is refused changes nothing, and never says the number
-- ---------------------------------------------------------------------------
select throws_ok($$select pg_temp.fix('b1', 'TI', '31 01 04')$$, '23514',
  'correct_document: a type and a number of 6 to 15 digits are required', 'only digits');
select throws_ok($$select pg_temp.fix('b1', 'TI', '31010')$$, '23514', null, 'fewer than 6 digits');
select throws_ok($$select pg_temp.fix('b1', 'TI', '3101041234567890')$$, '23514', null, 'more than 15 digits');
select throws_ok($$select pg_temp.fix('b1', 'TI', null)$$, '23514', null, 'no number');
select throws_ok($$select pg_temp.fix('b1', null, '310104')$$, '23514', null, 'no type');
select throws_ok($$select pg_temp.fix('c1', 'RC', '310103')$$, '23514',
  'correct_document: only an athlete can have an RC', 'a coach cannot have an RC');
select is(pg_temp.fix('b1', 'TI', '310005'), 'duplicate', 'another account has this type and number');
select is(pg_temp.document('b1'), 'RC 310004', 'the document is the same');
select ok(pg_temp.opens('b1', '310004'), 'the password is the same');
select is(pg_temp.sessions('b1'), 1, 'her session is open');
select is(pg_temp.failures('docbea'), 6, 'her failed attempts count');
select is_empty($$select pg_temp.audit('b1')$$, 'nothing to audit');

-- ---------------------------------------------------------------------------
-- Only the type: RC to TI with the same number
-- ---------------------------------------------------------------------------
select is(pg_temp.fix('b1', 'TI', '310004'), 'saved', 'she gets her TI, with the same number');
select is(pg_temp.document('b1'), 'TI 310004', 'the type changes');
select ok(pg_temp.opens('b1', '310004'), 'the password is the same number');
select is(pg_temp.sessions('b1'), 1, 'she stays signed in');
select results_eq($$select pg_temp.audit('b1')$$,
  array['aa athlete.document_corrected {"type": "TI", "previous_type": "RC", "number_changed": false}'],
  'who, and what kind of change');
select is(pg_temp.fix('b1', 'TI', '310004'), 'saved', 'sent again, it is saved');
select is((select count(*)::integer from pg_temp.audit('b1')), 1, 'and not audited twice');

-- ---------------------------------------------------------------------------
-- The number
-- ---------------------------------------------------------------------------
select is(pg_temp.fix('b1', 'TI', '310104'), 'saved', 'a mistyped number');
select is(pg_temp.document('b1'), 'TI 310104', 'the number changes');
select ok(pg_temp.opens('b1', '310104'), 'the new number is the password');
select ok(not pg_temp.opens('b1', '310004'), 'the old one is not');
select is(pg_temp.sessions('b1'), 0, 'her open sessions end');
select is(pg_temp.sessions('b2'), 1, 'and only hers');
select is(pg_temp.failures('docbea'), 0, 'her failed attempts stop counting');
select is(pg_temp.failures('doceva'), 1, 'and only hers');
reset role;
select is((select count(*)::integer from public.login_attempts where username = 'docbea'), 7, 'no attempt is deleted');
select is((select username from public.profiles where id = pg_temp.id('b1')), 'docbea', 'the username never changes');
select matches((select encrypted_password from auth.users where id = pg_temp.id('b1')), '^\$2a\$10\$', 'the hash of Supabase Auth');
select is_empty($$select 1 from public.audit_log where entity_id = pg_temp.id('b1')::text and details::text ~ '310'$$,
  'no number, old or new, in the audit');

set local role authenticated;
select is(pg_temp.fix('b2', 'CC', '310105'), 'saved', 'also of someone retired');
select is(pg_temp.fix('c1', 'TI', '310103'), 'saved', 'and of a coach');
select ok(pg_temp.document('c1') = 'TI 310103' and pg_temp.opens('c1', '310103'), 'with both changes at once');

-- ---------------------------------------------------------------------------
-- Only through the function
-- ---------------------------------------------------------------------------
select throws_ok($$update public.profiles set doc_number = '310999' where id = pg_temp.id('b1')$$, '42501',
  'profiles: the document only changes with correct_document()', 'an admin cannot change the number alone');
select throws_ok($$update public.profiles set doc_type = 'CC' where id = pg_temp.id('b1')$$, '42501', null, 'nor the type alone');
select lives_ok($$update public.profiles set first_name = 'Beatriz' where id = pg_temp.id('b1')$$, 'she still corrects the names');

-- ---------------------------------------------------------------------------
-- A failure halfway leaves the old number and the old password
-- ---------------------------------------------------------------------------
reset role;
create function pg_temp.fail() returns trigger language plpgsql as $$ begin raise exception 'falla de prueba'; end $$;
create trigger fail_audit before insert on public.audit_log for each row execute function pg_temp.fail();
set local role authenticated;
select throws_ok($$select pg_temp.fix('b1', 'CC', '310204')$$, 'P0001', 'falla de prueba', 'the last write fails');
reset role;
drop trigger fail_audit on public.audit_log;
set local role authenticated;
select ok(pg_temp.document('b1') = 'TI 310104' and pg_temp.opens('b1', '310104'), 'number and password are the ones of before');
select ok(pg_temp.fix('b1', 'CC', '310204') = 'saved' and pg_temp.document('b1') = 'CC 310204' and pg_temp.opens('b1', '310204'),
  'and trying again works');

select * from finish();
rollback;
