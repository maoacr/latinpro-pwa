-- Another main guardian after the first login (ADR-0021, L102): an admin asks for it, the new guardian
-- accepts the terms, and only then the guardians change. Nobody is lost in silence.
begin;
create extension if not exists pgtap with schema extensions;

select plan(93);

--   aa = admin   c1 = coach   b1..b9 = minors who finished their first login   d1 = adult   d2 = inactive
--   d3 = has not started   d4 = 18 by her birth date
create temp table people (k text primary key, role public.app_role, minor boolean, birth date, done boolean);
insert into people values ('aa', 'admin', false, null, false), ('c1', 'coach', false, null, false),
  ('d1', 'athlete', false, '2000-01-01', true), ('d2', 'athlete', true, '2014-03-14', true),
  ('d3', 'athlete', true, '2014-03-14', false), ('d4', 'athlete', true, '2000-01-01', true);
insert into people select 'b' || n, 'athlete', true, '2014-03-14', true from generate_series(1, 9) n;
grant select on people to public;

create function pg_temp.id(p text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000045' || p)::uuid;
$$;
insert into auth.users (id, email) select pg_temp.id(k), 'chg-' || k || '@test.local' from people;
insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number, is_minor)
select pg_temp.id(k), role, 'chg' || k, 'Ana', 'Uno', 'CC', '4500' || (100 + row_number() over (order by k)), minor from people;
-- Marta accepted the terms; Julio is the second one.
insert into public.guardians (athlete_id, is_primary, full_name, first_name, first_surname, relationship, phone, doc_type, doc_number)
select pg_temp.id(k), true, 'Marta Uno', 'Marta', 'Uno', 'Madre', '3105550102', 'CC', '52123456' from people where role = 'athlete' and minor;
insert into public.guardians (athlete_id, is_primary, full_name, first_name, first_surname, relationship, phone)
select pg_temp.id(k), false, 'Julio Dos', 'Julio', 'Dos', 'Padre', '3105550103' from people where role = 'athlete' and minor and k <> 'b2';
insert into public.consents (profile_id, legal_document_id, guardian_full_name, guardian_first_name, guardian_first_surname,
  guardian_doc_type, guardian_doc_number, guardian_relationship, declaration_accepted)
select pg_temp.id(k), d.id, 'Marta Uno', 'Marta', 'Uno', 'CC', '52123456', 'Madre', true
from people, public.legal_documents d where k ~ '^(b|d2|d4)' and d.kind in ('terms', 'data_policy');
insert into public.personal_data (profile_id, birth_date, address, neighborhood, city, emergency_name, emergency_phone, completed_at)
select pg_temp.id(k), birth, 'Calle 7 # 12 - 34', 'Balmoral', 'Fusagasugá', 'Marta Uno', '3105550102', case when done then now() end
from people where role = 'athlete';
update public.profiles set status = 'inactive', status_reason_kind = 'injury' where id = pg_temp.id('d2');

create function pg_temp.login(p text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(p), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.guardian_id(p text, p_first text) returns uuid language sql security definer as $$
  select g.id from public.guardians g where g.athlete_id = pg_temp.id(p) and g.first_name = p_first;
$$;
create function pg_temp.guardians(p text) returns text language sql security definer as $$
  select string_agg(concat_ws('|', case when g.is_primary then '1' else '2' end, g.full_name, g.relationship, g.phone, g.doc_number),
    ' / ' order by g.is_primary desc, g.full_name)
  from public.guardians g where g.athlete_id = pg_temp.id(p);
$$;
create function pg_temp.accepted(p text) returns text language sql security definer as $$
  select string_agg(distinct concat_ws('|', c.guardian_full_name, c.guardian_relationship, c.guardian_doc_number), ' / ') || ' x' || count(*)
  from public.consents c where c.profile_id = pg_temp.id(p);
$$;
create function pg_temp.audit(p text) returns text language sql security definer as $$
  select string_agg(substr(a.username, 4) || ' ' || l.action, ', ' order by l.id)
  from public.audit_log l join public.profiles a on a.id = l.actor_id
  where l.entity_id = pg_temp.id(p)::text and l.action like 'guardian.%';
$$;
create function pg_temp.seen_guardians(p text) returns jsonb language sql security definer as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'updated_at', g.updated_at)), '[]')
  from public.guardians g where g.athlete_id = pg_temp.id(p);
$$;
-- What the sheet of the signed-in athlete shows.
create function pg_temp.seen(p text) returns jsonb language sql security definer as $$
  select jsonb_build_object('is_minor', true, 'guardians', pg_temp.seen_guardians(p), 'documents', (
    select jsonb_agg(d.id) from (
      select distinct on (l.kind) l.id from public.legal_documents l
      where l.kind in ('terms', 'data_policy') and l.published_at <= now() order by l.kind, l.version desc
    ) d
  ));
$$;
create function pg_temp.elena(p_keep uuid default null) returns jsonb language sql as $$
  select jsonb_build_object('first_name', 'Elena', 'first_surname', 'Peña', 'relationship', 'Otro', 'phone', '3105550109', 'keep_id', p_keep);
$$;
create function pg_temp.ask(p text, p_values jsonb) returns text language sql as $$
  select public.request_guardian_change(pg_temp.id(p), pg_temp.seen_guardians(p), p_values);
$$;
create function pg_temp.change_id(p text) returns uuid language sql security definer as $$
  select c.id from public.guardian_changes c where c.athlete_id = pg_temp.id(p) order by c.requested_at desc, c.status limit 1;
$$;
create function pg_temp.status(p text) returns text language sql security definer as $$
  select string_agg(c.status::text, ', ' order by c.status) from public.guardian_changes c where c.athlete_id = pg_temp.id(p);
$$;
create function pg_temp.who(p_first text, p_surname text, p_relationship text) returns jsonb language sql as $$
  select jsonb_build_object('first_name', p_first, 'first_surname', p_surname, 'relationship', p_relationship,
    'doc_type', 'CC', 'doc_number', '80123456', 'declaration_accepted', true);
$$;
create function pg_temp.accept(p text, p_guardian jsonb) returns text language sql as $$
  select public.accept_guardian_change(pg_temp.change_id(p), pg_temp.seen(p), p_guardian, '203.0.113.9', 'Navegador');
$$;
create function pg_temp.notices(p text) returns integer language sql security definer as $$
  select count(*)::integer from public.notices n where n.profile_id = pg_temp.id(p) and n.kind = 'main_guardian_requested';
$$;
-- The section "Acudiente" as it is saved, which is how its form opened.
create function pg_temp.section(p text) returns jsonb language sql security definer as $$
  select jsonb_build_object('full_name', m.full_name, 'phone', m.phone, 'second', (
    select jsonb_build_object('full_name', s.full_name, 'first_name', s.first_name, 'second_name', s.second_name,
      'first_surname', s.first_surname, 'second_surname', s.second_surname, 'relationship', s.relationship, 'phone', s.phone)
    from public.guardians s where s.athlete_id = m.athlete_id and not s.is_primary
  )) from public.guardians m where m.athlete_id = pg_temp.id(p) and m.is_primary;
$$;
create function pg_temp.save(p text, p_phone text, p_second jsonb) returns text language sql as $$
  select public.save_athlete_contact(pg_temp.id(p), 'acudiente', pg_temp.section(p),
    jsonb_build_object('phone', p_phone, 'second', p_second));
$$;
create function pg_temp.julio(p_phone text) returns jsonb language sql as $$
  select jsonb_build_object('full_name', 'Julio Dos', 'first_name', 'Julio', 'second_name', null, 'first_surname', 'Dos',
    'second_surname', null, 'relationship', 'Padre', 'phone', p_phone);
$$;

-- ---------------------------------------------------------------------------
-- Who
-- ---------------------------------------------------------------------------

select is((select string_agg(f.name, ', ' order by f.name) from unnest(array[
    'request_guardian_change(uuid, jsonb, jsonb)', 'cancel_guardian_change(uuid)', 'postpone_guardian_change(uuid)',
    'accept_guardian_change(uuid, jsonb, jsonb, inet, text)']) f (name)
  where has_function_privilege('anon', 'public.' || f.name, 'execute')), null, 'nobody without a session');
select is((select string_agg(f.name, ', ' order by f.name) from unnest(array[
    'close_guardian_change(uuid, public.guardian_change_status)', 'guardians_are(uuid, jsonb)',
    'documents_to_accept(uuid, boolean, jsonb)', 'record_guardian_consent(uuid, uuid[], jsonb, inet, text)',
    'settle_guardians(uuid, uuid, uuid[], public.guardians)']) f (name)
  where has_function_privilege('authenticated', 'public.' || f.name, 'execute')), null, 'and the parts are not called from outside');
select is((select string_agg(x, ', ') from unnest(array['insert', 'update', 'delete']) x
  where has_table_privilege('authenticated', 'public.guardian_changes', x)), null, 'nobody writes the table');

set local role authenticated;
select pg_temp.login('b1');
select throws_ok($$select pg_temp.ask('b1', pg_temp.elena())$$, '42501', null, 'the athlete does not ask for it');
select pg_temp.login('c1');
select throws_ok($$select pg_temp.ask('b1', pg_temp.elena())$$, '42501', null, 'nor a coach');
select throws_ok($$select public.cancel_guardian_change(gen_random_uuid())$$, '42501', null, 'who cancels nothing either');

-- ---------------------------------------------------------------------------
-- Asking
-- ---------------------------------------------------------------------------

select pg_temp.login('aa');
select is(public.request_guardian_change(gen_random_uuid(), '[]', pg_temp.elena()), 'not_found', 'an athlete who does not exist');
select is(pg_temp.ask('d1', pg_temp.elena()), 'changed', 'an adult has no guardian');
select is(pg_temp.ask('d2', pg_temp.elena()), 'changed', 'an inactive account could not accept');
select is(pg_temp.ask('d3', pg_temp.elena()), 'changed', 'before the first login, whoever accepts is already the main one');
select is(pg_temp.ask('d4', pg_temp.elena()), 'changed', 'who is 18 by her birth date has her mark corrected first');
select is(public.request_guardian_change(pg_temp.id('b1'), '[]', pg_temp.elena()), 'changed', 'the guardians are not the ones of the form');
select throws_ok($$select pg_temp.ask('b1', jsonb_build_object('guardian_id', pg_temp.guardian_id('b1', 'Marta')))$$, '23514', null,
  'who is already the main one');
select throws_ok($$select pg_temp.ask('b1', jsonb_build_object('guardian_id', pg_temp.guardian_id('b3', 'Julio')))$$, '23514', null,
  'a guardian of another athlete');
select throws_ok($$select pg_temp.ask('b1', pg_temp.elena(pg_temp.guardian_id('b3', 'Julio')))$$, '23514', null, 'who stays is one of hers');
select throws_ok($$select pg_temp.ask('b1', pg_temp.elena() - 'phone')$$, '23514', null, 'somebody else comes with her phone');
select throws_ok($$select pg_temp.ask('b1', pg_temp.elena() || '{"first_name":" "}')$$, '23514', null, 'and her name');
select throws_ok($$select pg_temp.ask('b1', jsonb_build_object('guardian_id', pg_temp.guardian_id('b1', 'Julio'),
  'keep_id', pg_temp.guardian_id('b1', 'Julio')))$$, '23514', null, 'and nobody is both');
select is(pg_temp.status('b1'), null, 'nothing was asked for');

select is(pg_temp.ask('b1', jsonb_build_object('guardian_id', pg_temp.guardian_id('b1', 'Julio'), 'keep_id', pg_temp.guardian_id('b1', 'Marta'))),
  'saved', 'the second guardian will be the main one');
select is(pg_temp.ask('b1', jsonb_build_object('guardian_id', pg_temp.guardian_id('b1', 'Julio'), 'keep_id', pg_temp.guardian_id('b1', 'Marta'))),
  'saved', 'sent twice');
select is(pg_temp.status('b1') || pg_temp.notices('b1'), 'pending1', 'it is asked for once, and told once');
select is(pg_temp.ask('b1', pg_temp.elena()), 'changed', 'a second change waits for the first one');
select is(pg_temp.guardians('b1'), '1|Marta Uno|Madre|3105550102|52123456 / 2|Julio Dos|Padre|3105550103', 'the guardians stay as they were');
select is(pg_temp.accepted('b1'), 'Marta Uno|Madre|52123456 x2', 'and nobody accepted anything');
select is(pg_temp.audit('b1'), 'aa guardian.change_requested', 'the audit log says who asked');
select is((select l.details::text from public.audit_log l where l.entity_id = pg_temp.id('b1')::text and l.action = 'guardian.change_requested'),
  '{"primary": true}', 'without a name or a phone');
select is((select n.data ->> 'changeId' from public.notices n), null, 'an admin does not read the notices of others');
select pg_temp.login('b1');
select is((select n.data::text from public.notices n where n.kind::text = 'main_guardian_requested'),
  jsonb_build_object('changeId', pg_temp.change_id('b1'))::text, 'her notice names nobody');

-- ---------------------------------------------------------------------------
-- While it waits
-- ---------------------------------------------------------------------------

select is((select count(*)::integer from public.guardian_changes), 1, 'she reads hers');
select pg_temp.login('b3');
select is((select count(*)::integer from public.guardian_changes), 0, 'and no other athlete does');
select pg_temp.login('c1');
select is((select count(*)::integer from public.guardian_changes), 0, 'nor a coach');
select pg_temp.login('b1');
select throws_ok($$select pg_temp.save('b1', '3105550102', null)$$, '55006', null, 'the second guardian is not removed');
select throws_ok($$select pg_temp.save('b1', '3105550102', pg_temp.julio('3105550103') || '{"full_name":"Pedro Dos","first_name":"Pedro"}')$$,
  '55006', null, 'nor turned into another person');
select throws_ok($$delete from public.guardians where not is_primary$$, '55006', null, 'not without the app either');
select is(pg_temp.save('b1', '3105550112', pg_temp.julio('3105550113')), 'saved', 'the phones can change');
select pg_temp.login('aa');
select throws_ok($$select pg_temp.save('b1', '3105550112', null)$$, '55006', null, 'the same for the admin');
select pg_temp.login('b1');
select lives_ok($$select public.postpone_guardian_change(pg_temp.change_id('b1'))$$, 'she leaves it for later');
select is((select c.postponed_at is not null from public.guardian_changes c), true, 'and it waits');
select pg_temp.login('b3');
select lives_ok($$select public.postpone_guardian_change(pg_temp.change_id('b1'))$$, 'nobody touches the one of another');

-- ---------------------------------------------------------------------------
-- The second guardian accepts
-- ---------------------------------------------------------------------------

select is(pg_temp.accept('b1', pg_temp.who('Julio', 'Dos', 'Padre')), 'cancelled', 'another account does not accept it');
select pg_temp.login('aa');
select throws_ok($$select pg_temp.accept('b1', pg_temp.who('Julio', 'Dos', 'Padre'))$$, '42501', null, 'nor an admin for anyone');
select pg_temp.login('b1');
select throws_ok($$select pg_temp.accept('b1', pg_temp.who('Julio', 'Dos', 'Padre') || '{"declaration_accepted":false}')$$, '23514', null,
  'not without the declaration');
select throws_ok($$select pg_temp.accept('b1', pg_temp.who('Julio', 'Dos', 'Padre') - 'doc_number')$$, '23514', null, 'nor without the document');
select is(pg_temp.status('b1') || ' ' || pg_temp.guardians('b1'),
  'pending 1|Marta Uno|Madre|3105550112|52123456 / 2|Julio Dos|Padre|3105550113', 'a refused one changes nothing');
select is(pg_temp.accept('b1', pg_temp.who('Julio', 'Dos', 'Padre')), 'accepted', 'he accepts');
select is(pg_temp.guardians('b1'), '1|Julio Dos|Padre|3105550113|80123456 / 2|Marta Uno|Madre|3105550112|52123456',
  'they change places, with their phones');
select is(pg_temp.accepted('b1'), 'Julio Dos|Padre|80123456 / Marta Uno|Madre|52123456 x4', 'the evidence of before stays, and his is added');
select is((select bool_and(ip = '203.0.113.9' and user_agent = 'Navegador' and declaration_accepted) from public.consents where guardian_first_name = 'Julio'),
  true, 'with the address, the browser and the declaration');
select is(pg_temp.accept('b1', pg_temp.who('Julio', 'Dos', 'Padre')), 'accepted', 'sent twice');
select is(pg_temp.accepted('b1'), 'Julio Dos|Padre|80123456 / Marta Uno|Madre|52123456 x4', 'it is recorded once');
select is(pg_temp.notices('b1'), 0, 'her notice goes away');
select is((select num_nonnulls(c.guardian_id, c.full_name, c.phone, c.keep_id) from public.guardian_changes c), 0, 'and the change keeps nobody''s data');
select is(pg_temp.audit('b1'), 'aa guardian.change_requested, b1 guardian.updated, b1 guardian.updated, b1 guardian.main_changed, b1 guardian.updated',
  'the audit log has each step');

-- Back to the one before, as any other change.
select pg_temp.login('aa');
select is(public.cancel_guardian_change(pg_temp.change_id('b1')), 'accepted', 'what was accepted is not cancelled');
select is(pg_temp.ask('b1', jsonb_build_object('guardian_id', pg_temp.guardian_id('b1', 'Marta'), 'keep_id', pg_temp.guardian_id('b1', 'Julio'))),
  'saved', 'a mistake is undone with another change');
select is(pg_temp.status('b1'), 'pending, accepted', 'and the first one stays in the history');

-- ---------------------------------------------------------------------------
-- Somebody who was not registered
-- ---------------------------------------------------------------------------

select is(pg_temp.ask('b2', pg_temp.elena(pg_temp.guardian_id('b2', 'Marta'))), 'saved', 'with one guardian, who stays as the second');
select pg_temp.login('b2');
select is((select c.full_name || ' ' || c.phone from public.guardian_changes c), 'Elena Peña 3105550109', 'she reads who it will be');
select is(pg_temp.accept('b2', pg_temp.who('Helena', 'Peña', 'Otro')), 'accepted', 'who corrects how her name is written');
select is(pg_temp.guardians('b2'), '1|Helena Peña|Otro|3105550109|80123456 / 2|Marta Uno|Madre|3105550102|52123456',
  'she is there with the phone that the academy wrote');

select pg_temp.login('aa');
select is(pg_temp.ask('b3', pg_temp.elena(pg_temp.guardian_id('b3', 'Julio'))), 'saved', 'the main one leaves');
select pg_temp.login('b3');
select is(pg_temp.accept('b3', pg_temp.who('Elena', 'Peña', 'Otro')), 'accepted', 'the new one accepts');
select is(pg_temp.guardians('b3'), '1|Elena Peña|Otro|3105550109|80123456 / 2|Julio Dos|Padre|3105550103', 'and the second one is still there');
select is(pg_temp.audit('b3'), 'aa guardian.change_requested, b3 guardian.removed, b3 guardian.main_changed, b3 guardian.added', 'the audit log says who left');
select is((select d.emergency_name || ' ' || d.emergency_phone from public.personal_data d), 'Marta Uno 3105550102',
  'the emergency contact is never changed by this');

select pg_temp.login('aa');
select is(pg_temp.ask('b4', pg_temp.elena()), 'saved', 'nobody stays');
select pg_temp.login('b4');
select is(pg_temp.accept('b4', pg_temp.who('Elena', 'Peña', 'Otro')), 'accepted', 'the new one accepts');
select is(pg_temp.guardians('b4'), '1|Elena Peña|Otro|3105550109|80123456', 'and is the only one');

-- ---------------------------------------------------------------------------
-- What changed since the sheet opened
-- ---------------------------------------------------------------------------

select pg_temp.login('aa');
select is(pg_temp.ask('b5', jsonb_build_object('guardian_id', pg_temp.guardian_id('b5', 'Julio'))), 'saved', 'a change');
select pg_temp.login('b5');
select is(public.accept_guardian_change(pg_temp.change_id('b5'), pg_temp.seen('b5') || '{"guardians":[]}', pg_temp.who('Julio', 'Dos', 'Padre')),
  'changed', 'the guardians are others');
select is(public.accept_guardian_change(pg_temp.change_id('b5'), pg_temp.seen('b5') || '{"documents":[]}', pg_temp.who('Julio', 'Dos', 'Padre')),
  'changed', 'the documents are others');
select is(pg_temp.accepted('b5'), 'Marta Uno|Madre|52123456 x2', 'nothing was recorded');
select pg_temp.login('aa');
select is(public.cancel_guardian_change(pg_temp.change_id('b5')), 'cancelled', 'the admin takes it back');
select is(public.cancel_guardian_change(pg_temp.change_id('b5')), 'cancelled', 'twice');
select is(pg_temp.audit('b5'), 'aa guardian.change_requested, aa guardian.change_cancelled', 'and the audit log says it once');
select is(pg_temp.notices('b5'), 0, 'her notice goes away');
select is(public.cancel_guardian_change(gen_random_uuid()), null, 'there is no such change');
select pg_temp.login('b5');
select is(pg_temp.accept('b5', pg_temp.who('Julio', 'Dos', 'Padre')), 'cancelled', 'the sheet that was open does not accept');
select is(pg_temp.accepted('b5') || ' ' || pg_temp.guardians('b5'),
  'Marta Uno|Madre|52123456 x2 1|Marta Uno|Madre|3105550102|52123456 / 2|Julio Dos|Padre|3105550103', 'and everything is as it was');
select is(pg_temp.save('b5', '3105550102', null), 'saved', 'the guardians can change again');

-- ---------------------------------------------------------------------------
-- A new version of the terms while it waits
-- ---------------------------------------------------------------------------

select pg_temp.login('aa');
select is(pg_temp.ask('b6', jsonb_build_object('guardian_id', pg_temp.guardian_id('b6', 'Julio'), 'keep_id', pg_temp.guardian_id('b6', 'Marta'))), 'saved', 'a change');
reset role;
insert into public.legal_documents (kind, version, title, body, published_at) values ('terms', 2, 'Términos', 'Otro texto.', now());
set local role authenticated;
select pg_temp.login('b6');
select is(public.accept_terms(pg_temp.seen('b6'), pg_temp.who('Marta', 'Uno', 'Madre') || jsonb_build_object('guardian_id', pg_temp.guardian_id('b6', 'Marta'), 'doc_number', '52123456')),
  'accepted', 'the main one of now accepts the new version and enters');
select is(pg_temp.status('b6'), 'pending', 'and the change still waits');
select is(pg_temp.accept('b6', pg_temp.who('Julio', 'Dos', 'Padre')), 'accepted', 'then the new one accepts it too');
select is(public.current_consents_ok(auth.uid()), true, 'and nothing is left to accept');

-- ---------------------------------------------------------------------------
-- She is an adult now, and the account is deleted
-- ---------------------------------------------------------------------------

select pg_temp.login('aa');
select pg_temp.ask(k, pg_temp.elena()) from unnest(array['b7', 'b8', 'b9']) k;
reset role;
update public.profiles set is_minor = false where id = pg_temp.id('b7');
select is(pg_temp.status('b7') || pg_temp.notices('b7'), 'cancelled0', 'the change of an adult closes');
select lives_ok($$delete from auth.users where id = pg_temp.id('b8')$$, 'an account with a change is deleted');
select is(pg_temp.status('b8'), null, 'with it');

-- ---------------------------------------------------------------------------
-- Photos and videos
-- ---------------------------------------------------------------------------

create function pg_temp.image(p text) returns text language sql as $$
  select coalesce(s.authorized::text, 'none') || case when s.postponed then ' later' else '' end
  from public.image_use_state(pg_temp.id(p)) s;
$$;
insert into storage.objects (bucket_id, name)
values ('image-signatures', pg_temp.id('b9') || '/' || pg_temp.id('aa') || '-' || repeat('a', 64) || '.webp');
insert into public.image_authorizations (profile_id, legal_document_id, authorized, declaration_accepted, opinion_heard, ip,
  user_agent, signature_path, signature_method)
select pg_temp.id('b9'), public.current_image_document(true), true, true, true, '203.0.113.9', 'Navegador',
  pg_temp.id('b9') || '/' || pg_temp.id('aa') || '-' || repeat('a', 64) || '.webp', 'drawn';
insert into public.image_question_postponed (profile_id, legal_document_id) select pg_temp.id('b9'), public.current_image_document(true);
select is(pg_temp.image('b9'), 'true later', 'the guardian of before had signed a yes, which counts while the change waits');
set local role authenticated;
select pg_temp.login('b9');
select pg_temp.accept('b9', pg_temp.who('Elena', 'Peña', 'Otro'));
reset role;
select is(pg_temp.image('b9'), 'none', 'when the new one accepts, it does not count any more, and she is asked again');
select is((select count(*)::integer from public.image_authorizations where profile_id = pg_temp.id('b9') and authorized), 1, 'but it stays, with its signature');
-- Everything here happens at the same instant: what comes now was answered after the change.
update public.guardian_changes set closed_at = now() - interval '1 hour' where athlete_id = pg_temp.id('b9');
select is(pg_temp.image('b9'), 'true later', 'which counts');

select * from finish();
rollback;
