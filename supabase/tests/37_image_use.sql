-- Authorization of photos and videos (ADR-0040): who answers, who authorizes for a minor, what
-- counts as a yes, and who reads it.
begin;
create extension if not exists pgtap with schema extensions;

select plan(53);

--   aa = admin   c1 = coach with b1 in her group
--   b1 = minor whose guardian accepted   b2 = minor nobody accepted for   b3 = adult   b4 = inactive minor
insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000037' || v)::uuid, 'img-' || v || '@test.local'
from unnest(array['aa', 'c1', 'b1', 'b2', 'b3', 'b4']) v;
insert into public.profiles
  (id, role, username, first_name, first_surname, doc_type, doc_number, is_minor, status, status_reason_kind)
values
  ('00000000-0000-0000-0000-0000000037aa', 'admin', 'imgadmin', 'Ada', 'Admin', 'CC', '370001', false, 'active', null),
  ('00000000-0000-0000-0000-0000000037c1', 'coach', 'imgcoach', 'Carla', 'Coach', 'CC', '370002', false, 'active', null),
  ('00000000-0000-0000-0000-0000000037b1', 'athlete', 'imgbea', 'Bea', 'Uno', 'TI', '370003', true, 'active', null),
  ('00000000-0000-0000-0000-0000000037b2', 'athlete', 'imgeva', 'Eva', 'Dos', 'TI', '370004', true, 'active', null),
  ('00000000-0000-0000-0000-0000000037b3', 'athlete', 'imgines', 'Inés', 'Tres', 'CC', '370005', false, 'active', null),
  ('00000000-0000-0000-0000-0000000037b4', 'athlete', 'imgluz', 'Luz', 'Cuatro', 'TI', '370006', true, 'inactive', 'injury');

create function pg_temp.id(p text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000037' || p)::uuid;
$$;
create function pg_temp.login(p text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(p), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.document(p_version int default 1, p_kind text default 'image_use') returns uuid language sql security definer as $$
  select d.id from public.legal_documents d where d.kind = p_kind::public.legal_document_kind and d.version = p_version;
$$;
create function pg_temp.accept(p text, p_guardian text) returns void language sql as $$
  insert into public.consents (profile_id, legal_document_id, guardian_full_name, guardian_doc_type,
    guardian_doc_number, guardian_relationship, declaration_accepted)
  select pg_temp.id(p), pg_temp.document(1, k), p_guardian, 'CC', '99887766', 'Madre', p_guardian is not null
  from unnest(array['terms', 'data_policy']) k;
$$;
create function pg_temp.answer(p text, p_yes boolean, p_declared boolean default true, p_heard boolean default true, p_version int default 1)
returns void language sql as $$
  insert into public.image_authorizations (profile_id, legal_document_id, authorized, declaration_accepted, opinion_heard)
  values (pg_temp.id(p), pg_temp.document(p_version), p_yes, p_declared, p_heard);
$$;
create function pg_temp.state(p text) returns text language sql as $$
  select coalesce((select coalesce(s.authorized::text, 'none') from public.image_use_state(pg_temp.id(p)) s), 'no row');
$$;

select is((select count(*)::int from public.legal_documents where kind = 'image_use' and published_at <= now()), 1,
  'there is a published text');
select ok((select body like 'Texto provisional, pendiente de revisión legal.%' from public.legal_documents where kind = 'image_use'),
  'and it says that it is provisional');

set local role authenticated;

-- ---------------------------------------------------------------------------
-- Apart from the terms
-- ---------------------------------------------------------------------------

select pg_temp.login('b1');
select lives_ok($$select pg_temp.accept('b1', 'Marta Uno')$$, 'a guardian accepts the terms and the policy');
select is(public.current_consents_ok(pg_temp.id('b1')), true, 'which is enough to enter');
select is(pg_temp.state('b1'), 'none', 'and says nothing about her photos');
select throws_ok($$insert into public.consents (profile_id, legal_document_id, guardian_full_name, guardian_doc_type,
    guardian_doc_number, guardian_relationship, declaration_accepted)
  values (pg_temp.id('b1'), pg_temp.document(), 'Marta Uno', 'CC', '99887766', 'Madre', true)$$, '42501', null,
  'the authorization cannot be accepted as one more term');

-- ---------------------------------------------------------------------------
-- A minor
-- ---------------------------------------------------------------------------

select throws_ok($$select pg_temp.answer('b1', true, false, true)$$, '23514', null, 'a yes needs the guardian''s declaration');
select throws_ok($$select pg_temp.answer('b1', true, true, false)$$, '23514', null, 'and that she was heard');
select is(pg_temp.state('b1'), 'none', 'a refused yes saves nothing');
select lives_ok($$select pg_temp.answer('b1', false, false, false)$$, 'a no needs nothing');
select is(pg_temp.state('b1'), 'false', 'and counts');
select lives_ok($$select pg_temp.answer('b1', true)$$, 'the guardian authorizes later');
select is(pg_temp.state('b1'), 'true', 'the last answer counts');
select is((select c.guardian_full_name from public.image_authorizations a join public.consents c on c.id = a.guardian_consent_id
  where a.profile_id = pg_temp.id('b1')), 'Marta Uno', 'with the guardian who accepted the terms');
select is((select count(*)::int from public.image_authorizations where profile_id = pg_temp.id('b1') and guardian_consent_id is null), 1,
  'a no does not say that a guardian gave it');
select lives_ok($$insert into public.image_authorizations (profile_id, legal_document_id, authorized, declaration_accepted,
    opinion_heard, guardian_consent_id, answered_at)
  values (pg_temp.id('b1'), pg_temp.document(), false, true, true, 1, '2020-01-01')$$, 'she withdraws it');
select is((select a.guardian_consent_id is null and not a.declaration_accepted and a.answered_at = now()
  from public.image_authorizations a order by a.id desc limit 1), true,
  'the server writes who and when, whatever the call says');
select is(pg_temp.state('b1'), 'false', 'withdrawn');
select is((select count(*)::int from public.image_authorizations), 3, 'and the history stays');
select is((select s.withdrawn from public.image_use_state() s), true, 'with the mark that there was a yes before');

select throws_ok($$update public.image_authorizations set authorized = true$$, '42501', null, 'nobody changes an answer');
select throws_ok($$delete from public.image_authorizations$$, '42501', null, 'nor deletes it');

select pg_temp.login('b2');
select throws_ok($$select pg_temp.answer('b2', true)$$, '23514', null, 'nobody authorizes while no guardian accepted the terms');
select lives_ok($$select pg_temp.answer('b2', false)$$, 'a no is possible anyway');
select is((select s.withdrawn from public.image_use_state() s), false, 'a no without a yes before withdraws nothing');

-- ---------------------------------------------------------------------------
-- Only about herself, and only the text of today
-- ---------------------------------------------------------------------------

select throws_ok($$select pg_temp.answer('b1', false)$$, '42501', null, 'she does not answer for another athlete');
select is((select count(*)::int from public.image_authorizations where profile_id <> pg_temp.id('b2')), 0, 'nor reads her answers');
select is(pg_temp.state('b1'), 'no row', 'nor her state');
select throws_ok($$insert into public.image_authorizations (profile_id, legal_document_id, authorized)
  values (pg_temp.id('b2'), pg_temp.document(1, 'terms'), false)$$, '55000', null, 'the terms are not answered here');
select pg_temp.login('c1');
select throws_ok($$select pg_temp.answer('c1', true)$$, '23514', null, 'a coach is not asked');
select is((select count(*)::int from public.image_authorizations), 0, 'nor reads the answers');
select is((select count(*)::int from public.image_use_state()), 0, 'nor who authorized');
select pg_temp.login('b4');
select throws_ok($$select pg_temp.answer('b4', false)$$, '42501', null, 'an inactive athlete does not answer');

-- ---------------------------------------------------------------------------
-- An adult
-- ---------------------------------------------------------------------------

select pg_temp.login('b3');
select lives_ok($$select pg_temp.answer('b3', true, false, false)$$, 'an adult decides for herself');
select is(pg_temp.state('b3'), 'true', 'without a guardian');

-- ---------------------------------------------------------------------------
-- The admin
-- ---------------------------------------------------------------------------

select pg_temp.login('aa');
select throws_ok($$select pg_temp.answer('b1', true)$$, '42501', null, 'an admin never authorizes for anybody');
select is((select count(*)::int from public.image_authorizations a where a.profile_id = pg_temp.id('b1')), 3, 'and reads the history');
select results_eq(
  $$select right(s.athlete_id::text, 2), s.authorized from public.image_use_state() s
    where s.athlete_id::text like '%37b_' order by 1$$,
  $$values ('b1', false), ('b2', false), ('b3', true), ('b4', null)$$,
  'and what counts for each athlete, whatever her status');
reset role;
select ok(not has_function_privilege('anon', 'public.image_use_state(uuid)', 'execute'), 'nobody without a session does');
select ok(not has_table_privilege('anon', 'public.image_authorizations', 'select'), 'nor reads the table');

-- ---------------------------------------------------------------------------
-- When a yes stops counting
-- ---------------------------------------------------------------------------

update public.profiles set is_minor = true where id = pg_temp.id('b3');
select is(pg_temp.state('b3'), 'none', 'the yes of an adult does not count for a minor');
update public.profiles set is_minor = false where id = pg_temp.id('b3');
select is(pg_temp.state('b3'), 'true', 'until the mark is right again');

-- Her 18th birthday, with the mark of minor still there.
insert into public.personal_data (profile_id, birth_date) values (pg_temp.id('b1'), public.bogota_date(now()) - interval '18 years' + interval '1 day');
set local role authenticated;
select pg_temp.login('b1');
select lives_ok($$select pg_temp.answer('b1', true)$$, 'the day before she turns 18 her guardian still authorizes');
reset role;
select is(pg_temp.state('b1'), 'true', 'and it counts');
update public.personal_data set birth_date = birth_date - 1 where profile_id = pg_temp.id('b1');
select is(pg_temp.state('b1'), 'none', 'the day she turns 18 it does not');
set local role authenticated;
select throws_ok($$select pg_temp.answer('b1', true)$$, '23514', null, 'nobody says yes until the academy changes the mark');
reset role;
select is((select s.answered_by from public.image_use_state(pg_temp.id('b1')) s), 'academy', 'which is who has to act');
update public.profiles set is_minor = false where id = pg_temp.id('b1');
select is((select s.answered_by || pg_temp.state('b1') from public.image_use_state(pg_temp.id('b1')) s), 'athletenone', 'then she decides');
select pg_temp.login('aa');

insert into public.legal_documents (kind, version, title, body, published_at)
values ('image_use', 2, 'Autorización de fotos y videos', 'Texto dos', now() + interval '1 day');
select is(pg_temp.state('b3'), 'true', 'a text for tomorrow changes nothing today');
insert into public.legal_documents (kind, version, title, body, published_at)
values ('image_use', 3, 'Autorización de fotos y videos', 'Texto tres', now());
select is(pg_temp.state('b3'), 'none', 'a new text is asked again');
select is(public.current_consents_ok(pg_temp.id('b1')), true, 'and nobody is left out of the app for it');
set local role authenticated;
select pg_temp.login('b3');
select throws_ok($$select pg_temp.answer('b3', true)$$, '55000', null, 'the old text cannot be answered any more');
reset role;

-- ---------------------------------------------------------------------------
-- With the account
-- ---------------------------------------------------------------------------

delete from auth.users where id = pg_temp.id('b1');
select is((select count(*)::int from public.image_authorizations where profile_id = pg_temp.id('b1')), 0,
  'the answers go only with the account');

select * from finish();
rollback;
