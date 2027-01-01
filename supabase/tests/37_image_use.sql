-- Authorization of photos and videos (ADR-0040): who answers, who authorizes for a minor, what
-- counts as a yes, and who reads it.
begin;
create extension if not exists pgtap with schema extensions;

select plan(82);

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
create function pg_temp.document(p_version int default 1, p_kind text default 'image_use_minor') returns uuid language sql security definer as $$
  select d.id from public.legal_documents d where d.kind = p_kind::public.legal_document_kind and d.version = p_version;
$$;
create function pg_temp.accept(p text, p_guardian text) returns void language sql security definer as $$
  insert into public.consents (profile_id, legal_document_id, guardian_full_name, guardian_doc_type,
    guardian_doc_number, guardian_relationship, declaration_accepted)
  select pg_temp.id(p), pg_temp.document(1, k), p_guardian, 'CC', '99887766', 'Madre', p_guardian is not null
  from unnest(array['terms', 'data_policy']) k;
$$;
-- The file that the server uploads before the answer, with a new name each time.
create function pg_temp.sign(p text) returns text language plpgsql security definer as $$
declare v_path text := pg_temp.id(p) || '/' || gen_random_uuid() || '-' || repeat('a', 64) || '.webp';
begin
  insert into storage.objects (bucket_id, name) values ('image-signatures', v_path);
  return v_path;
end;
$$;
create function pg_temp.answer(p text, p_yes boolean, p_declared boolean default true, p_heard boolean default true, p_version int default 1)
returns void language sql as $$
  insert into public.image_authorizations (profile_id, legal_document_id, authorized, declaration_accepted, opinion_heard,
    ip, user_agent, signature_path, signature_method)
  select pg_temp.id(p), pg_temp.document(p_version, case when i.is_minor then 'image_use_minor' else 'image_use_adult' end),
    p_yes, p_declared, p_heard,
    '203.0.113.9', 'Navegador', case when p_yes then pg_temp.sign(p) end, case when p_yes then 'drawn' end
  from (select coalesce((select is_minor from public.profiles where id = pg_temp.id(p)), true) as is_minor) i;
$$;
create function pg_temp.state(p text) returns text language sql as $$
  select coalesce((select coalesce(s.authorized::text, 'none') from public.image_use_state(pg_temp.id(p)) s), 'no row');
$$;

select is((select count(*)::int from public.legal_documents where kind::text like 'image_use%' and published_at <= now()), 2,
  'there is a published text for a minor and another for an adult');
select ok((select bool_and(body like 'Texto provisional, pendiente de revisión legal.%') from public.legal_documents where kind::text like 'image_use%'),
  'and both say that they are provisional');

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
select results_eq(
  $$select signer_name, signer_doc_type::text, signer_doc_number, signer_relationship, athlete_name, athlete_doc_type::text, athlete_doc_number
    from public.image_authorizations where authorized$$,
  $$values ('Marta Uno', 'CC', '99887766', 'Madre', 'Bea Uno', 'TI', '370003')$$,
  'what is signed keeps who signed and for whom, as they were that day');
select is((select c.guardian_full_name from public.image_authorizations a join public.consents c on c.id = a.guardian_consent_id
  where a.profile_id = pg_temp.id('b1')), 'Marta Uno', 'with the guardian who accepted the terms');
select is((select count(*)::int from public.image_authorizations where profile_id = pg_temp.id('b1') and guardian_consent_id is null), 1,
  'a no does not say that a guardian gave it');
select lives_ok($$insert into public.image_authorizations (profile_id, legal_document_id, authorized, declaration_accepted,
    opinion_heard, guardian_consent_id, answered_at, signature_path, signature_method, signer_name, evidence_sha256)
  values (pg_temp.id('b1'), pg_temp.document(), false, true, true, 1, '2020-01-01', 'x', 'drawn', 'Otra', 'x')$$, 'she withdraws it');
select is((select a.guardian_consent_id is null and not a.declaration_accepted and a.answered_at = now()
    and num_nonnulls(a.signature_path, a.signature_method, a.signer_name, a.evidence_sha256) = 0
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
-- The signature
-- ---------------------------------------------------------------------------

select pg_temp.login('b1');
create function pg_temp.yes_with(p_path text, p_method text default 'drawn') returns void language sql as $$
  insert into public.image_authorizations (profile_id, legal_document_id, authorized, declaration_accepted, opinion_heard,
    signature_path, signature_method)
  values (pg_temp.id('b1'), pg_temp.document(), true, true, true, p_path, p_method);
$$;
select throws_ok($$select pg_temp.yes_with(null)$$, '23514', null, 'a yes without a signature is refused');
select throws_ok($$select pg_temp.yes_with(pg_temp.id('b1') || '/' || gen_random_uuid() || '-' || repeat('b', 64) || '.webp')$$,
  '23514', null, 'and with a file that is not there');
select throws_ok($$select pg_temp.yes_with(pg_temp.sign('b3'))$$, '23514', null, 'and with the signature of another athlete');
select throws_ok($$select pg_temp.yes_with(pg_temp.sign('b1'), 'typed')$$, '23514', null, 'it is drawn or uploaded');
select throws_ok($$select pg_temp.yes_with((select signature_path from public.image_authorizations where authorized))$$,
  '23505', null, 'the signature of an answer never signs another one');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('image-signatures', pg_temp.id('b1') || '/x.webp')$$,
  '42501', null, 'nobody uploads a signature with a client key');
select is((select count(*)::int from storage.objects where bucket_id = 'image-signatures' and name not like pg_temp.id('b1') || '/%'), 0,
  'she opens only hers');
select ok((select count(*) from storage.objects where bucket_id = 'image-signatures') > 0, 'and those she does');

select results_eq(
  $$select r.version, r.signer_name, r.signature_method, r.ip, r.user_agent, r.withdrawn_at = now(), r.intact, length(r.evidence_sha256)
    from public.image_authorizations a, public.image_authorization_record(a.id) r where a.authorized$$,
  $$values (1, 'Marta Uno', 'drawn', '203.0.113.9', 'Navegador', true, true, 64)$$,
  'the record stays after the permission is withdrawn, and says it');
select is((select count(*)::int from public.image_authorizations a, public.image_authorization_record(a.id) r where not a.authorized), 0,
  'a no has no record');
create temp table signed as select id from public.image_authorizations where authorized;
grant select on signed to authenticated;
select pg_temp.login('b2');
select is((select count(*)::int from signed s, public.image_authorization_record(s.id) r), 0, 'another athlete does not read it');
select pg_temp.login('c1');
select is((select count(*)::int from signed s, public.image_authorization_record(s.id) r), 0, 'nor a coach');
select is((select count(*)::int from storage.objects where bucket_id = 'image-signatures'), 0, 'who opens no signature');
select pg_temp.login('aa');
select is((select count(*)::int from signed s, public.image_authorization_record(s.id) r), 1, 'an admin does');
select ok((select count(*) from storage.objects where bucket_id = 'image-signatures') > 0, 'and opens the signature');
reset role;
select ok(not has_function_privilege('anon', 'public.image_authorization_record(bigint)', 'execute'), 'nobody without a session does');
alter table public.image_authorizations disable trigger image_authorizations_no_update_delete;
update public.image_authorizations set signer_name = 'Otra' where id = (select id from signed);
select pg_temp.login('aa');
select is((select r.intact from signed s, public.image_authorization_record(s.id) r), false, 'a change in what was signed shows');
update public.image_authorizations set signer_name = 'Marta Uno' where id = (select id from signed);
alter table public.image_authorizations enable trigger image_authorizations_no_update_delete;
set local role authenticated;

-- ---------------------------------------------------------------------------
-- Leaving it for later
-- ---------------------------------------------------------------------------

select pg_temp.login('b3');
select is((select s.postponed from public.image_use_state() s), false, 'nobody left it for later yet');
select lives_ok($$select public.postpone_image_question()$$, 'she leaves it for later');
select lives_ok($$select public.postpone_image_question()$$, 'also twice');
select results_eq($$select s.postponed, s.authorized from public.image_use_state() s$$, $$values (true, null::boolean)$$,
  'which is not an answer');
select throws_ok($$select * from public.image_question_postponed$$, '42501', null, 'nobody reads or writes that table');
select pg_temp.login('c1');
select throws_ok($$select public.postpone_image_question()$$, '42501', null, 'a coach is not asked, so she leaves nothing for later');

-- ---------------------------------------------------------------------------
-- Only about herself, and only the text of today
-- ---------------------------------------------------------------------------

select pg_temp.login('b2');
select throws_ok($$select pg_temp.answer('b1', false)$$, '42501', null, 'she does not answer for another athlete');
select is((select count(*)::int from public.image_authorizations where profile_id <> pg_temp.id('b2')), 0, 'nor reads her answers');
select is(pg_temp.state('b1'), 'no row', 'nor her state');
select throws_ok($$insert into public.image_authorizations (profile_id, legal_document_id, authorized)
  values (pg_temp.id('b2'), pg_temp.document(1, 'terms'), false)$$, '55000', null, 'the terms are not answered here');
select throws_ok($$insert into public.image_authorizations (profile_id, legal_document_id, authorized)
  values (pg_temp.id('b2'), pg_temp.document(1, 'image_use_adult'), false)$$, '55000', null, 'nor the text of an adult for a minor');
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
select results_eq($$select signer_name, signer_doc_number, signer_relationship from public.image_authorizations$$,
  $$values ('Inés Tres', '370005', null::text)$$, 'and signs with her own name and document');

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
values ('image_use_adult', 2, 'Autorización de fotos y videos', 'Texto dos', now() + interval '1 day');
select is(pg_temp.state('b3'), 'true', 'a text for tomorrow changes nothing today');
insert into public.legal_documents (kind, version, title, body, published_at)
values ('image_use_adult', 3, 'Autorización de fotos y videos', 'Texto tres', now());
select is(pg_temp.state('b3'), 'none', 'a new text is asked again');
select is((select s.postponed from public.image_use_state(pg_temp.id('b3')) s), false, 'also to who left the old one for later');
select is(public.current_consents_ok(pg_temp.id('b1')), true, 'and nobody is left out of the app for it');
set local role authenticated;
select pg_temp.login('b3');
select throws_ok($$select pg_temp.answer('b3', true)$$, '55000', null, 'the old text cannot be answered any more');
reset role;

-- ---------------------------------------------------------------------------
-- With the account
-- ---------------------------------------------------------------------------

update storage.objects set created_at = now() - interval '2 hours' where bucket_id = 'image-signatures';
select is((select count(*)::int from public.leftover_document_files() l join public.image_authorizations a on a.signature_path = l.path), 0,
  'the job of every hour leaves the signatures of the answers');
create temp table kept as select signature_path from public.image_authorizations where profile_id = pg_temp.id('b1') and authorized;
delete from auth.users where id = pg_temp.id('b1');
select is((select count(*)::int from public.image_authorizations where profile_id = pg_temp.id('b1')), 0,
  'the answers go only with the account');
select is((select count(*)::int from kept k join public.leftover_document_files() l on l.path = k.signature_path and l.bucket = 'image-signatures'),
  (select count(*)::int from kept), 'and the job deletes their signatures');

select * from finish();
rollback;
