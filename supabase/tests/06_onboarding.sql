-- S9 onboarding schema: versioned legal documents, append-only consents (guardian data
-- for minors), guardians, personal_data and health_data with their RLS, and
-- public.current_consents_ok().
begin;
create extension if not exists pgtap with schema extensions;

select plan(97);

-- ---------------------------------------------------------------------------
-- Fixtures (as the database owner)
--   A  = active admin                                  ...0a
--   C1 = coach of G1 (competitive level 3), teaches U1 ...c1
--   C2 = coach of G2 (recreational), teaches U2         ...c2
--   U1 = athlete, minor, competitive level 3           ...b1
--   U2 = athlete, adult (is_minor = false)             ...b2
--   U3 = athlete, minor, level 4 (no coach)            ...b3
-- ---------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'onb-admin@test.local'),
  ('00000000-0000-0000-0000-0000000000c1', 'onb-coach1@test.local'),
  ('00000000-0000-0000-0000-0000000000c2', 'onb-coach2@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'onb-athlete1@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'onb-athlete2@test.local'),
  ('00000000-0000-0000-0000-0000000000b3', 'onb-athlete3@test.local');

insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number, is_minor) values
  ('00000000-0000-0000-0000-00000000000a', 'admin', 'onbadmin', 'Ada', 'Admin', 'CC', '7101', false),
  ('00000000-0000-0000-0000-0000000000c1', 'coach', 'onbcoachone', 'Carla', 'Uno', 'CC', '8101', false),
  ('00000000-0000-0000-0000-0000000000c2', 'coach', 'onbcoachtwo', 'Clara', 'Dos', 'CC', '8102', false),
  ('00000000-0000-0000-0000-0000000000b1', 'athlete', 'onbathleteone', 'Ana', 'Uno', 'TI', '9101', true),
  ('00000000-0000-0000-0000-0000000000b2', 'athlete', 'onbathletetwo', 'Bea', 'Dos', 'CC', '9102', false),
  ('00000000-0000-0000-0000-0000000000b3', 'athlete', 'onbathletethree', 'Cata', 'Tres', 'TI', '9103', true);

insert into public.enrollments (athlete_id, discipline_id, modality, level)
select v.athlete_id::uuid, d.id, v.modality::public.modality, v.level::smallint
from public.disciplines d
cross join (values
  ('00000000-0000-0000-0000-0000000000b1', 'competitive', 3),
  ('00000000-0000-0000-0000-0000000000b2', 'recreational', null),
  ('00000000-0000-0000-0000-0000000000b3', 'competitive', 4)
) as v (athlete_id, modality, level)
where d.name = 'Gimnasia artística';

insert into public.groups (name, discipline_id, levels, recreational, coach_id)
select 'Grupo', d.id, v.levels::smallint[], v.recreational, v.coach_id::uuid
from public.disciplines d
cross join (values
  ('{3}'::smallint[], false, '00000000-0000-0000-0000-0000000000c1'),
  ('{}'::smallint[], true, '00000000-0000-0000-0000-0000000000c2')
) as v (levels, recreational, coach_id)
where d.name = 'Gimnasia artística';

-- A coach reads the athletes of her groups, not everyone of the level.
insert into public.athlete_group_memberships (athlete_id, group_id, from_date)
select v.athlete_id::uuid, g.id, '2026-01-01'
from (values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000c2')
) as v (athlete_id, coach_id)
join public.groups g on g.coach_id = v.coach_id::uuid;

-- Personal and health data of U2 and U3 (as the owner) to test reads.
insert into public.personal_data (profile_id, birth_date, address, neighborhood, city, emergency_name, emergency_phone) values
  ('00000000-0000-0000-0000-0000000000b2', '2000-05-01', 'Calle 1', 'Centro', 'Fusagasugá', 'Mamá Bea', '3001112233'),
  ('00000000-0000-0000-0000-0000000000b3', '2014-03-14', 'Calle 3', 'Norte', 'Fusagasugá', 'Papá Cata', '3001112244');
insert into public.health_data (profile_id, eps, blood_type) values
  ('00000000-0000-0000-0000-0000000000b3', 'EPS Tres', 'O+');
insert into public.guardians (athlete_id, full_name, relationship, phone, is_primary) values
  ('00000000-0000-0000-0000-0000000000b3', 'Papá Cata', 'Padre', '3001112244', true);

-- ---------------------------------------------------------------------------
-- Schema, seeds and grants
-- ---------------------------------------------------------------------------

select has_table('public', 'legal_documents', 'legal_documents exists');
select has_table('public', 'consents', 'consents exists');
select has_table('public', 'guardians', 'guardians exists');
select has_table('public', 'personal_data', 'personal_data exists');
select has_table('public', 'health_data', 'health_data exists');

select is(
  (select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relrowsecurity
      and c.relname in ('legal_documents', 'consents', 'guardians', 'personal_data', 'health_data')),
  5,
  'RLS is enabled on the five onboarding tables'
);

select results_eq(
  $$select kind::text, version, body, published_at is not null
    from public.legal_documents where kind::text not like 'image_use%' order by kind$$,
  $$values ('data_policy'::text, 1, 'Texto pendiente de revisión legal.'::text, true),
           ('terms'::text, 1, 'Texto pendiente de revisión legal.'::text, true)$$,
  'v1 of the terms and the data policy are seeded, published, pending legal review'
);
select ok(
  (select bool_and(btrim(title) <> '') from public.legal_documents),
  'seeded legal documents have a title'
);
select throws_ok(
  $$insert into public.legal_documents (kind, version, title, body, published_at)
    values ('terms', 1, 'Duplicado', 'x', now())$$,
  '23505', null,
  'kind + version is unique'
);
select throws_ok(
  $$update public.legal_documents set body = 'cambiado' where kind = 'terms' and version = 1$$,
  '42501', 'legal_documents: a published document cannot be changed or deleted',
  'a published document is immutable'
);

select ok(
  has_function_privilege('service_role', 'public.current_consents_ok(uuid)', 'execute'),
  'service_role can execute current_consents_ok'
);
select ok(
  has_function_privilege('authenticated', 'public.current_consents_ok(uuid)', 'execute'),
  'authenticated can execute current_consents_ok'
);
select ok(
  not has_function_privilege('anon', 'public.current_consents_ok(uuid)', 'execute'),
  'anon cannot execute current_consents_ok'
);
select ok(
  has_function_privilege('service_role', 'public.assert_profile_role(uuid, public.app_role, boolean, text)', 'execute')
  and has_function_privilege('authenticated', 'public.assert_profile_role(uuid, public.app_role, boolean, text)', 'execute'),
  'service_role and authenticated can execute assert_profile_role (guardians trigger)'
);

-- ---------------------------------------------------------------------------
-- anon: nothing
-- ---------------------------------------------------------------------------

set local role anon;
select throws_ok('select * from public.legal_documents', '42501', null, 'anon: legal_documents denied');
select throws_ok('select * from public.consents', '42501', null, 'anon: consents denied');
select throws_ok('select * from public.guardians', '42501', null, 'anon: guardians denied');
select throws_ok('select * from public.personal_data', '42501', null, 'anon: personal_data denied');
select throws_ok('select * from public.health_data', '42501', null, 'anon: health_data denied');
reset role;

-- A draft (unpublished) version 2 of the terms, invisible to users and not required.
insert into public.legal_documents (id, kind, version, title, body) values
  ('00000000-0000-0000-0000-0000000000d2', 'terms', 2, 'Términos v2 (borrador)', 'Borrador');

-- ---------------------------------------------------------------------------
-- U1: minor athlete. Consents need the guardian data and the declaration.
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';

select is(
  (select count(*)::int from public.legal_documents where kind::text not like 'image_use%'), 2,
  'U1: reads only the published legal documents'
);
select is(
  public.current_consents_ok('00000000-0000-0000-0000-0000000000b1'), false,
  'U1: no consents yet -> current_consents_ok is false'
);
select throws_ok(
  $$insert into public.consents (profile_id, legal_document_id)
    select '00000000-0000-0000-0000-0000000000b1', id from public.legal_documents where kind = 'terms'$$,
  '23514', null,
  'U1 (minor): a consent without guardian data is rejected'
);
select throws_ok(
  $$insert into public.consents (profile_id, legal_document_id, guardian_full_name, guardian_doc_type,
      guardian_doc_number, guardian_relationship, declaration_accepted)
    select '00000000-0000-0000-0000-0000000000b1', id, 'Marta Uno', 'CC', '52123456', 'Madre', false
    from public.legal_documents where kind = 'terms'$$,
  '23514', null,
  'U1 (minor): a consent without the legal-representative declaration is rejected'
);
select throws_ok(
  $$insert into public.consents (profile_id, legal_document_id, guardian_full_name, guardian_doc_type,
      guardian_doc_number, guardian_relationship, declaration_accepted)
    select '00000000-0000-0000-0000-0000000000b1', id, '  ', 'CC', '52123456', 'Madre', true
    from public.legal_documents where kind = 'terms'$$,
  '23514', null,
  'U1 (minor): a blank guardian name is rejected'
);
select lives_ok(
  $$insert into public.consents (profile_id, legal_document_id, accepted_at, ip, user_agent,
      guardian_full_name, guardian_doc_type, guardian_doc_number, guardian_relationship, declaration_accepted)
    select '00000000-0000-0000-0000-0000000000b1', id, '2000-01-01', '198.51.100.7', 'Vitest UA',
      'Marta Uno', 'CC', '52123456', 'Madre', true
    from public.legal_documents where kind = 'terms'$$,
  'U1 (minor): accepts the terms with the guardian data and the declaration'
);
select is(
  public.current_consents_ok('00000000-0000-0000-0000-0000000000b1'), false,
  'U1: only the terms accepted -> still false'
);
select lives_ok(
  $$insert into public.consents (profile_id, legal_document_id, ip, user_agent,
      guardian_full_name, guardian_doc_type, guardian_doc_number, guardian_relationship, declaration_accepted)
    select '00000000-0000-0000-0000-0000000000b1', id, '198.51.100.7', 'Vitest UA',
      'Marta Uno', 'CC', '52123456', 'Madre', true
    from public.legal_documents where kind = 'data_policy'$$,
  'U1 (minor): accepts the data policy'
);
select is(
  public.current_consents_ok('00000000-0000-0000-0000-0000000000b1'), true,
  'U1: both latest published versions accepted -> true'
);
select ok(
  (select bool_and(accepted_at > '2020-01-01' and ip = '198.51.100.7'::inet and user_agent = 'Vitest UA')
   from public.consents),
  'U1: accepted_at is the server time; IP and user agent are stored'
);
select is(
  (select count(*)::int from public.consents), 2,
  'U1: reads only her own consents'
);
select throws_ok(
  $$insert into public.consents (profile_id, legal_document_id, guardian_full_name, guardian_doc_type,
      guardian_doc_number, guardian_relationship, declaration_accepted)
    select '00000000-0000-0000-0000-0000000000b3', id, 'X', 'CC', '1234567', 'Madre', true
    from public.legal_documents where kind = 'terms' and version = 1$$,
  '42501', null,
  'U1: cannot record a consent for another user'
);
select throws_ok(
  $$insert into public.consents (profile_id, legal_document_id, guardian_full_name, guardian_doc_type,
      guardian_doc_number, guardian_relationship, declaration_accepted)
    values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000d2',
      'Marta Uno', 'CC', '52123456', 'Madre', true)$$,
  '42501', null,
  'U1: cannot accept an unpublished document'
);
select throws_ok(
  $$insert into public.consents (profile_id, legal_document_id, guardian_full_name, guardian_first_name,
      guardian_first_surname, guardian_doc_type, guardian_doc_number, guardian_relationship, declaration_accepted)
    select '00000000-0000-0000-0000-0000000000b1', id, 'Marta Uno', 'Marta', 'Dos', 'CC', '52123456', 'Madre', true
    from public.legal_documents where kind = 'terms' and version = 1$$,
  '23514', null,
  'the evidence cannot hold two different names (L71)'
);
select lives_ok(
  $$insert into public.consents (profile_id, legal_document_id, guardian_full_name, guardian_first_name,
      guardian_first_surname, guardian_doc_type, guardian_doc_number, guardian_relationship, declaration_accepted)
    select '00000000-0000-0000-0000-0000000000b1', id, 'Marta Uno', 'Marta', 'Uno', 'CC', '52123456', 'Madre', true
    from public.legal_documents where kind = 'terms' and version = 1$$,
  'U1 (minor): accepts with the guardian name by parts'
);
select throws_ok(
  $$update public.consents set user_agent = 'x'$$,
  '42501', null,
  'U1: consents cannot be updated'
);
select throws_ok(
  $$delete from public.consents$$,
  '42501', null,
  'U1: consents cannot be deleted'
);

-- Personal data: own row only.
select is_empty('select * from public.personal_data', 'U1: no personal data yet');
select lives_ok(
  $$insert into public.personal_data (profile_id, birth_date) values ('00000000-0000-0000-0000-0000000000b1', '2014-03-14')$$,
  'U1: saves the identity step (partial progress)'
);
select lives_ok(
  $$update public.personal_data set phone = null, address = 'Carrera 5 # 10-20', neighborhood = 'Centro',
      city = 'Fusagasugá', emergency_name = 'Tía Uno', emergency_phone = '3109998877'
    where profile_id = '00000000-0000-0000-0000-0000000000b1'$$,
  'U1: saves the contact and emergency steps'
);
select throws_ok(
  $$update public.personal_data set completed_at = now() where profile_id = '00000000-0000-0000-0000-0000000000b1'$$,
  '23514', 'personal_data: a minor needs a primary guardian with a phone before completing',
  'U1 (minor): cannot complete without a primary guardian'
);
-- Address and names by parts (L71). The rows above, without parts, are still valid.
select lives_ok(
  $$update public.personal_data set address = 'Carrera 7A Bis # 12B - 30, Casa', address_road_type = 'carrera',
      address_road_number = '7', address_road_suffix = 'A Bis', address_cross_number = '12',
      address_cross_suffix = 'B', address_plate = '30', address_place_type = 'house'
    where profile_id = '00000000-0000-0000-0000-0000000000b1'$$,
  'U1: saves her address by parts'
);
select throws_ok(
  $$update public.personal_data set address_plate = null where profile_id = '00000000-0000-0000-0000-0000000000b1'$$,
  '23514', null,
  'an address with nomenclature needs its plate'
);
select throws_ok(
  $$update public.personal_data set address_road_type = 'pasaje' where profile_id = '00000000-0000-0000-0000-0000000000b1'$$,
  '23514', null,
  'an unknown kind of road is rejected'
);
select throws_ok(
  $$update public.personal_data set address_road_type = null where profile_id = '00000000-0000-0000-0000-0000000000b1'$$,
  '23514', null,
  'parts without the kind of road are rejected'
);
select lives_ok(
  $$update public.personal_data set address = 'Vereda La Aguadita', address_road_type = 'other',
      address_other = 'Vereda La Aguadita', address_road_number = null, address_road_suffix = null,
      address_cross_number = null, address_cross_suffix = null, address_plate = null, address_place_type = null
    where profile_id = '00000000-0000-0000-0000-0000000000b1'$$,
  'U1: saves an address without nomenclature'
);
select throws_ok(
  $$update public.personal_data set address_other = ' ' where profile_id = '00000000-0000-0000-0000-0000000000b1'$$,
  '23514', null,
  'an address without nomenclature needs its text'
);
select lives_ok(
  $$update public.personal_data set emergency_name = 'Laura Uno', emergency_first_name = 'Laura',
      emergency_first_surname = 'Uno' where profile_id = '00000000-0000-0000-0000-0000000000b1'$$,
  'U1: saves the emergency contact by parts'
);
select throws_ok(
  $$update public.personal_data set emergency_name = 'Otra' where profile_id = '00000000-0000-0000-0000-0000000000b1'$$,
  '23514', null,
  'the emergency name cannot differ from its parts'
);
select throws_ok(
  $$insert into public.personal_data (profile_id, birth_date) values ('00000000-0000-0000-0000-0000000000b3', '2014-01-01')$$,
  '42501', null,
  'U1: cannot write the personal data of another athlete'
);
select results_eq(
  'select profile_id from public.personal_data',
  $$values ('00000000-0000-0000-0000-0000000000b1'::uuid)$$,
  'U1: reads only her own personal data'
);
select throws_ok(
  $$update public.personal_data set birth_date = current_date + 1 where profile_id = '00000000-0000-0000-0000-0000000000b1'$$,
  '23514', null,
  'U1: a birth date in the future is rejected'
);

-- Guardians: own rows only, one primary, at most two.
select lives_ok(
  $$insert into public.guardians (athlete_id, full_name, doc_type, doc_number, relationship, phone, is_primary)
    values ('00000000-0000-0000-0000-0000000000b1', 'Marta Uno', 'CC', '52123456', 'Madre', '3101234567', true)$$,
  'U1: saves her primary guardian'
);
select throws_ok(
  $$insert into public.guardians (athlete_id, full_name, relationship, phone, is_primary)
    values ('00000000-0000-0000-0000-0000000000b1', 'Otra', 'Madre', '3101234500', true)$$,
  '23505', null,
  'U1: only one primary guardian'
);
select lives_ok(
  $$update public.guardians set full_name = 'Marta Lucía Uno', first_name = 'Marta', second_name = 'Lucía',
      first_surname = 'Uno' where is_primary$$,
  'U1: her guardian gets the name by parts'
);
select throws_ok(
  $$update public.guardians set first_surname = null where is_primary$$,
  '23514', null,
  'a name by parts needs the first surname'
);
select throws_ok(
  $$update public.guardians set full_name = 'Marta' where is_primary$$,
  '23514', null,
  'the name of a guardian cannot differ from its parts'
);
select lives_ok(
  $$insert into public.guardians (athlete_id, full_name, relationship, phone)
    values ('00000000-0000-0000-0000-0000000000b1', 'Pedro Uno', 'Padre', '3101234568')$$,
  'U1: adds a second guardian'
);
select throws_ok(
  $$insert into public.guardians (athlete_id, full_name, relationship, phone)
    values ('00000000-0000-0000-0000-0000000000b1', 'Tercero', 'Otro', '3101234569')$$,
  '23514', 'guardians: an athlete can have at most 2 guardians',
  'U1: a third guardian is rejected'
);
select throws_ok(
  $$insert into public.guardians (athlete_id, full_name, relationship, phone)
    values ('00000000-0000-0000-0000-0000000000b3', 'Intruso', 'Otro', '3101234569')$$,
  '42501', null,
  'U1: cannot add guardians to another athlete'
);
select is(
  (select count(*)::int from public.guardians), 2,
  'U1: reads only her own guardians'
);
select lives_ok(
  $$update public.personal_data set completed_at = now() where profile_id = '00000000-0000-0000-0000-0000000000b1'$$,
  'U1: completes her personal data once the primary guardian exists'
);

-- Health data: optional, own row only.
select lives_ok(
  $$insert into public.health_data (profile_id) values ('00000000-0000-0000-0000-0000000000b1')$$,
  'U1: health data may stay empty'
);
select throws_ok(
  $$update public.health_data set blood_type = 'Z+' where profile_id = '00000000-0000-0000-0000-0000000000b1'$$,
  '23514', null,
  'U1: an unknown blood type is rejected'
);
select lives_ok(
  $$update public.health_data set eps = 'EPS Uno', blood_type = 'A+', allergies = 'Polen'
    where profile_id = '00000000-0000-0000-0000-0000000000b1'$$,
  'U1: saves her health data'
);
select results_eq(
  'select profile_id from public.health_data',
  $$values ('00000000-0000-0000-0000-0000000000b1'::uuid)$$,
  'U1: reads only her own health data'
);
reset role;

-- ---------------------------------------------------------------------------
-- personal_data completion requires the ADR-0022 required fields.
-- ---------------------------------------------------------------------------

select throws_ok(
  $$update public.personal_data set completed_at = now(), city = null
    where profile_id = '00000000-0000-0000-0000-0000000000b2'$$,
  '23514', null,
  'completion without the city is rejected'
);

-- ---------------------------------------------------------------------------
-- U2: adult athlete accepts for herself (no guardian data).
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select lives_ok(
  $$insert into public.consents (profile_id, legal_document_id)
    select '00000000-0000-0000-0000-0000000000b2', id from public.legal_documents where kind::text not like 'image_use%'$$,
  'U2 (adult): accepts both documents without guardian data'
);
select is(
  public.current_consents_ok('00000000-0000-0000-0000-0000000000b2'), true,
  'U2: current consents ok'
);
select lives_ok(
  $$update public.personal_data set completed_at = now() where profile_id = '00000000-0000-0000-0000-0000000000b2'$$,
  'U2 (adult): completes her personal data without a guardian'
);
reset role;

-- ---------------------------------------------------------------------------
-- Coaches: personal and health data of the athletes they teach only.
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
select results_eq(
  'select profile_id from public.personal_data',
  $$values ('00000000-0000-0000-0000-0000000000b1'::uuid)$$,
  'C1: reads the personal data (contact, emergency) of the athletes she teaches'
);
select results_eq(
  'select profile_id from public.health_data',
  $$values ('00000000-0000-0000-0000-0000000000b1'::uuid)$$,
  'C1: reads the health data of the athletes she teaches'
);
select is_empty('select * from public.guardians', 'C1: reads no guardians');
select is_empty('select * from public.consents', 'C1: reads no consents of others');
select is(
  public.current_consents_ok('00000000-0000-0000-0000-0000000000b2'), false,
  'C1: current_consents_ok of another user is false (no information leak)'
);
update public.personal_data set city = 'Hackeada';
update public.health_data set eps = 'Hackeada';
select throws_ok(
  $$insert into public.health_data (profile_id) values ('00000000-0000-0000-0000-0000000000b2')$$,
  '42501', null,
  'C1: cannot write health data of others'
);
reset role;

select is(
  (select count(*)::int from public.personal_data where city = 'Hackeada')
  + (select count(*)::int from public.health_data where eps = 'Hackeada'),
  0,
  'C1: updates of athlete data had no effect'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}';
select results_eq(
  'select profile_id from public.personal_data',
  $$values ('00000000-0000-0000-0000-0000000000b2'::uuid)$$,
  'C2: reads only the personal data of U2 (her recreational group)'
);
select is_empty('select * from public.health_data', 'C2: U2 has no health data; reads no other');
reset role;

-- ---------------------------------------------------------------------------
-- Admin: reads everything; writes are not part of this task.
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select is((select count(*)::int from public.personal_data), 3, 'A: reads all personal data');
select is((select count(*)::int from public.health_data), 2, 'A: reads all health data');
select is((select count(*)::int from public.guardians), 3, 'A: reads all guardians');
select is((select count(*)::int from public.consents), 5, 'A: reads all consents');
select is((select count(*)::int from public.legal_documents where kind::text not like 'image_use%'), 3, 'A: reads drafts too');
select is(
  public.current_consents_ok('00000000-0000-0000-0000-0000000000b1'), true,
  'A: current_consents_ok of any user'
);
update public.personal_data set city = 'Admin';
select throws_ok(
  $$insert into public.legal_documents (kind, version, title, body) values ('terms', 9, 't', 'b')$$,
  '42501', null,
  'A: legal documents are published through the service role only'
);
select throws_ok(
  $$delete from public.consents$$,
  '42501', null,
  'A: consents cannot be deleted'
);
reset role;

select is(
  (select count(*)::int from public.personal_data where city = 'Admin'), 0,
  'A: personal data writes are not allowed yet (ADR-0035 later)'
);

-- ---------------------------------------------------------------------------
-- Append-only also for the database owner; a new published version requires a new
-- acceptance.
-- ---------------------------------------------------------------------------

select throws_ok(
  $$update public.consents set user_agent = 'x'$$,
  '42501', 'consents are append-only',
  'owner: consents cannot be updated'
);
select throws_ok(
  $$delete from public.consents$$,
  '42501', 'consents are append-only',
  'owner: consents cannot be deleted while the account exists'
);

update public.legal_documents set published_at = now() where kind = 'terms' and version = 2;
select is(
  public.current_consents_ok('00000000-0000-0000-0000-0000000000b1'), false,
  'a new published terms version -> U1 must accept again'
);
select is(
  public.current_consents_ok('00000000-0000-0000-0000-0000000000b2'), false,
  'a new published terms version -> U2 must accept again'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select lives_ok(
  $$insert into public.consents (profile_id, legal_document_id)
    select '00000000-0000-0000-0000-0000000000b2', id from public.legal_documents
    where kind = 'terms' and version = 2$$,
  'U2: accepts the new version'
);
select is(
  public.current_consents_ok('00000000-0000-0000-0000-0000000000b2'), true,
  'U2: current again after accepting version 2'
);
reset role;

-- A future publication date is not current yet.
insert into public.legal_documents (kind, version, title, body, published_at) values
  ('data_policy', 2, 'Política v2', 'Futura', now() + interval '1 day');
select is(
  public.current_consents_ok('00000000-0000-0000-0000-0000000000b2'), true,
  'a version published in the future is not required yet'
);

-- Deleting the account removes its rows (cascade through profiles), consents included.
select lives_ok(
  $$delete from auth.users where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'deleting an account cascades through the append-only consents'
);
select is(
  (select count(*)::int from public.consents where profile_id = '00000000-0000-0000-0000-0000000000b1')
  + (select count(*)::int from public.personal_data where profile_id = '00000000-0000-0000-0000-0000000000b1')
  + (select count(*)::int from public.guardians where athlete_id = '00000000-0000-0000-0000-0000000000b1'),
  0,
  'the deleted account has no consents, personal data or guardians left'
);

-- Guardians belong to athletes only.
select throws_ok(
  $$insert into public.guardians (athlete_id, full_name, relationship, phone)
    values ('00000000-0000-0000-0000-0000000000c1', 'X', 'Madre', '3101234567')$$,
  '23514', null,
  'guardians can only be added to athletes'
);

select * from finish();
rollback;
