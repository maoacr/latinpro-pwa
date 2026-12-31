-- The record of an athlete (ADR-0036): what an admin registers before her first login, what
-- happens when somebody else accepts the terms, and who reads the data.
begin;
create extension if not exists pgtap with schema extensions;

select plan(41);

--   aa = active admin   ac = inactive admin   c1 = coach
--   b1 = minor without data   b2 = minor who accepted   b3 = adult   b4, b5 = minors without data
insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000035' || v)::uuid, 'rec-' || v || '@test.local'
from unnest(array['aa', 'ac', 'c1', 'b1', 'b2', 'b3', 'b4', 'b5']) v;
insert into public.profiles
  (id, role, username, first_name, first_surname, doc_type, doc_number, is_minor, status, status_reason_kind)
values
  ('00000000-0000-0000-0000-0000000035aa', 'admin', 'recadmin', 'Ada', 'Admin', 'CC', '350001', false, 'active', null),
  ('00000000-0000-0000-0000-0000000035ac', 'admin', 'recadminoff', 'Aura', 'Admin', 'CC', '350002', false, 'inactive', 'injury'),
  ('00000000-0000-0000-0000-0000000035c1', 'coach', 'reccoach', 'Carla', 'Coach', 'CC', '350003', false, 'active', null),
  ('00000000-0000-0000-0000-0000000035b1', 'athlete', 'recbea', 'Bea', 'Uno', 'TI', '350004', true, 'active', null),
  ('00000000-0000-0000-0000-0000000035b2', 'athlete', 'receva', 'Eva', 'Dos', 'TI', '350005', true, 'active', null),
  ('00000000-0000-0000-0000-0000000035b3', 'athlete', 'recines', 'Inés', 'Tres', 'CC', '350006', false, 'active', null),
  ('00000000-0000-0000-0000-0000000035b4', 'athlete', 'recluz', 'Luz', 'Cuatro', 'TI', '350007', true, 'active', null),
  ('00000000-0000-0000-0000-0000000035b5', 'athlete', 'recmia', 'Mía', 'Cinco', 'TI', '350008', true, 'active', null);

create function pg_temp.id(p text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000035' || p)::uuid;
$$;
create function pg_temp.login(p text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(p), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.personal() returns jsonb language sql as $$
  select '{"birth_date":"2014-03-14","phone":"3105550101","address":"Calle 7 # 12 - 34","address_road_type":"calle",
    "address_road_number":"7","address_cross_number":"12","address_plate":"34","address_place_type":"house",
    "neighborhood":"Balmoral","city":"Fusagasugá","emergency_name":"Rosa Díaz","emergency_first_name":"Rosa",
    "emergency_first_surname":"Díaz","emergency_phone":"3105550104",
    "completed_at":"2026-01-01","photo_path":"x","profile_id":"00000000-0000-0000-0000-0000000035aa"}'::jsonb;
$$;
create function pg_temp.guardians() returns jsonb language sql as $$
  select '[{"full_name":"Marta Uno","first_name":"Marta","first_surname":"Uno","relationship":"Madre","phone":"3105550102",
      "is_primary":false,"doc_type":"CC","doc_number":"123456"},
    {"full_name":"Julio Uno","first_name":"Julio","first_surname":"Uno","relationship":"Padre","phone":"3105550103",
      "is_primary":true}]'::jsonb;
$$;
create function pg_temp.accept(p text, p_guardian text, p_relationship text, p_kind text default 'terms')
returns void language sql as $$
  insert into public.consents (profile_id, legal_document_id, guardian_full_name, guardian_doc_type,
    guardian_doc_number, guardian_relationship, declaration_accepted)
  select pg_temp.id(p), d.id, p_guardian, 'CC', '99887766', p_relationship, true
  from public.legal_documents d where d.kind = p_kind::public.legal_document_kind and d.version = 1;
$$;
-- The main guardian, as the owner of the tables.
create function pg_temp.main(p text) returns text language sql security definer as $$
  select concat_ws('|', g.full_name, g.relationship, g.phone)
  from public.guardians g where g.athlete_id = pg_temp.id(p) and g.is_primary;
$$;
create function pg_temp.audit(p text) returns text language sql security definer as $$
  select string_agg(concat_ws(' ', right(l.actor_id::text, 2), l.action, l.details), ' / ' order by l.id)
  from public.audit_log l where l.entity_id = pg_temp.id(p)::text;
$$;

set local role authenticated;

-- ---------------------------------------------------------------------------
-- Who registers
-- ---------------------------------------------------------------------------

select pg_temp.login('b1');
select throws_ok($$select public.register_athlete_data(pg_temp.id('b1'), pg_temp.personal())$$, '42501', null,
  'an athlete does not register data this way, not even her own');
select pg_temp.login('c1');
select throws_ok($$select public.register_athlete_data(pg_temp.id('b1'), pg_temp.personal())$$, '42501', null,
  'a coach does not either');
select pg_temp.login('ac');
select throws_ok($$select public.register_athlete_data(pg_temp.id('b1'), pg_temp.personal())$$, '42501', null,
  'nor an inactive admin');
select ok(not has_function_privilege('anon', 'public.register_athlete_data(uuid, jsonb, jsonb)', 'execute'),
  'nor somebody who is not signed in');

select pg_temp.login('aa');
select throws_ok($$select public.register_athlete_data(pg_temp.id('c1'), pg_temp.personal())$$, 'P0002', null,
  'a coach has no such data');
select throws_ok($$select public.register_athlete_data(gen_random_uuid(), pg_temp.personal())$$, 'P0002', null,
  'nor somebody who does not exist');

-- ---------------------------------------------------------------------------
-- What is registered
-- ---------------------------------------------------------------------------

select lives_ok($$select public.register_athlete_data(pg_temp.id('b1'), pg_temp.personal(), pg_temp.guardians())$$,
  'an admin registers what the academy knows');
select is((select birth_date::text || '|' || phone || '|' || address || '|' || neighborhood || '|' || city
  from public.personal_data where profile_id = pg_temp.id('b1')),
  '2014-03-14|3105550101|Calle 7 # 12 - 34|Balmoral|Fusagasugá', 'the birth date and the contact are saved');
select is((select emergency_name || '|' || emergency_phone from public.personal_data where profile_id = pg_temp.id('b1')),
  'Rosa Díaz|3105550104', 'and the emergency contact');
select is((select completed_at is null and photo_path is null and preloaded_at is not null
  from public.personal_data where profile_id = pg_temp.id('b1')), true,
  'her first login is still pending, whatever the call says');
select is((select count(*)::int from public.personal_data where profile_id = pg_temp.id('aa')), 0,
  'the account is the one of the argument, never one inside the data');
select is(pg_temp.main('b1'), 'Marta Uno|Madre|3105550102', 'the first guardian is the main one');
select is((select full_name || '|' || relationship from public.guardians where athlete_id = pg_temp.id('b1') and not is_primary),
  'Julio Uno|Padre', 'the second one is not');
select is((select count(*)::int from public.guardians where athlete_id = pg_temp.id('b1') and doc_number is not null), 0,
  'their documents come only with the acceptance of the terms');
select is((select count(*)::int from public.health_data where profile_id = pg_temp.id('b1')), 0, 'no health data');
select is((select count(*)::int from public.consents where profile_id = pg_temp.id('b1')), 0, 'and no acceptance');
select is(public.current_consents_ok(pg_temp.id('b1')), false, 'the terms are still pending');
select is(pg_temp.audit('b1'),
  'aa personal_data.updated {"fields": ["address", "birth_date", "city", "emergency_name", "emergency_phone", "neighborhood", "phone"]}'
  || ' / aa guardian.added {"fields": ["full_name", "phone", "relationship"], "primary": true}'
  || ' / aa guardian.added {"fields": ["full_name", "phone", "relationship"], "primary": false}',
  'the audit says who and which fields, never the values');

select throws_ok($$select public.register_athlete_data(pg_temp.id('b1'), pg_temp.personal())$$, '55000', null,
  'only once: later the data is hers');
select throws_ok($$select public.register_athlete_data(pg_temp.id('b3'), '{}', pg_temp.guardians())$$, '23514', null,
  'an adult has no guardians');
select is((select count(*)::int from public.personal_data where profile_id = pg_temp.id('b3')), 0,
  'and a refused call saves nothing');
select lives_ok($$select public.register_athlete_data(pg_temp.id('b3'), '{"birth_date":"2000-05-05"}')$$,
  'one field is enough');
select throws_ok($$select public.register_athlete_data(pg_temp.id('b4'), '{"birth_date":"2999-05-05"}')$$, '23514', null,
  'the rules of each field still hold');
select throws_ok($$select public.register_athlete_data(pg_temp.id('b4'), '{"emergency_name":"Rosa Díaz","emergency_first_name":"Rosa","emergency_first_surname":"Otra"}')$$,
  '23514', null, 'also the ones of the names');

-- ---------------------------------------------------------------------------
-- An admin does not write these tables without the function
-- ---------------------------------------------------------------------------

select throws_ok($$insert into public.personal_data (profile_id, phone) values (pg_temp.id('b4'), '3100000000')$$,
  '42501', null, 'an admin does not write the data of an athlete directly');
update public.personal_data set phone = '3000000000' where profile_id = pg_temp.id('b1');
select is((select phone from public.personal_data where profile_id = pg_temp.id('b1')), '3105550101', 'nor changes it');
select throws_ok($$insert into public.health_data (profile_id, eps) values (pg_temp.id('b1'), 'x')$$,
  '42501', null, 'nor writes her health');
select throws_ok($$select pg_temp.accept('b1', 'Marta Uno', 'Madre')$$, '42501', null, 'nor accepts the terms for her');

-- ---------------------------------------------------------------------------
-- Who accepts is the main guardian
-- ---------------------------------------------------------------------------

select pg_temp.login('b1');
select lives_ok($$select pg_temp.accept('b1', ' marta uno', 'Otro')$$, 'the same guardian accepts');
select is(pg_temp.main('b1'), 'Marta Uno|Otro|3105550102',
  'she keeps her phone, with the relationship that she declared');

select pg_temp.login('aa');
select public.register_athlete_data(pg_temp.id('b2'), '{}', pg_temp.guardians());
select pg_temp.login('b2');
select lives_ok($$select pg_temp.accept('b2', 'Sara Dos', 'Madre')$$, 'another person accepts');
select is(pg_temp.main('b2'), null, 'the one the academy wrote is not the main guardian any more');
select is((select string_agg(full_name, ',') from public.guardians where athlete_id = pg_temp.id('b2')), 'Julio Uno',
  'the second guardian stays');
select lives_ok($$select pg_temp.accept('b2', 'Sara Dos', 'Madre', 'data_policy')$$, 'the second document changes nothing');
select throws_ok($$select public.register_athlete_data(pg_temp.id('b2'), '{}')$$, '42501', null,
  'she cannot register data as an admin');
select pg_temp.login('aa');
select throws_ok($$select public.register_athlete_data(pg_temp.id('b2'), '{}')$$, '55000', null,
  'and nobody can after she accepted');

-- After the first login, a new version accepted by somebody else does not move the main guardian.
select pg_temp.login('b1');
update public.personal_data set preloaded_at = null, completed_at = now() where profile_id = pg_temp.id('b1');
select pg_temp.accept('b1', 'Otra Persona', 'Otro', 'data_policy');
select is(pg_temp.main('b1'), 'Marta Uno|Otro|3105550102', 'after the first login, accepting again changes no guardian');

-- ---------------------------------------------------------------------------
-- Who reads
-- ---------------------------------------------------------------------------

insert into public.health_data (profile_id, allergies) values (pg_temp.id('b1'), 'Penicilina');
select pg_temp.login('aa');
select is((select allergies from public.health_data where profile_id = pg_temp.id('b1')), 'Penicilina',
  'an admin reads the health of an athlete');
select is((select count(*)::int from public.consents where profile_id = pg_temp.id('b1')), 2, 'and her acceptances');
select pg_temp.login('c1');
select is((select count(*)::int from public.health_data where profile_id = pg_temp.id('b1'))
  + (select count(*)::int from public.guardians where athlete_id = pg_temp.id('b1'))
  + (select count(*)::int from public.consents where profile_id = pg_temp.id('b1')), 0,
  'a coach who is not hers reads none of it');
select pg_temp.login('ac');
select is((select count(*)::int from public.health_data where profile_id = pg_temp.id('b1'))
  + (select count(*)::int from public.consents where profile_id = pg_temp.id('b1')), 0,
  'nor an inactive admin');

select * from finish();
rollback;
