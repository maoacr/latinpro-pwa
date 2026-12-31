-- ADR-0036, L83: a "Registro civil" registers an athlete, and nobody else.
begin;
create extension if not exists pgtap with schema extensions;

select plan(12);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000098b1', 'rc-athlete1@test.local'),
  ('00000000-0000-0000-0000-0000000098b2', 'rc-athlete2@test.local'),
  ('00000000-0000-0000-0000-0000000098c1', 'rc-coach@test.local'),
  ('00000000-0000-0000-0000-0000000098aa', 'rc-admin@test.local');

select enum_has_labels(
  'public', 'doc_type', array['CC', 'TI', 'RC'],
  'an ID document is a CC, a TI or an RC'
);

-- ---------------------------------------------------------------------------
-- Accounts
-- ---------------------------------------------------------------------------

select lives_ok(
  $$insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number)
    values ('00000000-0000-0000-0000-0000000098b1', 'athlete', 'rcathlete1', 'Bea', 'Uno', 'RC', '980001')$$,
  'an athlete is registered with her civil registry'
);
select throws_ok(
  $$insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number)
    values ('00000000-0000-0000-0000-0000000098b2', 'athlete', 'rcathlete2', 'Eva', 'Dos', 'RC', '980001')$$,
  '23505', null,
  'the same civil registry is not registered twice'
);
select throws_ok(
  $$insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number, is_minor)
    values ('00000000-0000-0000-0000-0000000098c1', 'coach', 'rccoach', 'Carla', 'Coach', 'RC', '980002', false)$$,
  '23514', null,
  'a coach has no civil registry'
);
select throws_ok(
  $$insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number, is_minor)
    values ('00000000-0000-0000-0000-0000000098aa', 'admin', 'rcadmin', 'Ada', 'Admin', 'RC', '980003', false)$$,
  '23514', null,
  'an admin has no civil registry'
);
select lives_ok(
  $$insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number, is_minor)
    values ('00000000-0000-0000-0000-0000000098c1', 'coach', 'rccoach', 'Carla', 'Coach', 'CC', '980002', false)$$,
  'a coach keeps the types she had'
);

-- ---------------------------------------------------------------------------
-- Guardians, written by the athlete through the Data API
-- ---------------------------------------------------------------------------

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000098b1", "role": "authenticated"}', true);

select is(
  (select doc_type::text from public.profiles where id = '00000000-0000-0000-0000-0000000098b1'), 'RC',
  'the athlete reads her document type'
);
select throws_ok(
  $$update public.profiles set doc_type = 'TI' where id = '00000000-0000-0000-0000-0000000098b1'$$,
  '42501', null,
  'the athlete does not change it'
);
select throws_ok(
  $$insert into public.consents (profile_id, legal_document_id, guardian_full_name, guardian_doc_type,
      guardian_doc_number, guardian_relationship, declaration_accepted)
    select '00000000-0000-0000-0000-0000000098b1', id, 'Marta Uno', 'RC', '52123456', 'Madre', true
    from public.legal_documents where kind = 'terms' limit 1$$,
  '23514', null,
  'the guardian who accepts the terms has no civil registry'
);
select lives_ok(
  $$insert into public.consents (profile_id, legal_document_id, guardian_full_name, guardian_doc_type,
      guardian_doc_number, guardian_relationship, declaration_accepted)
    select '00000000-0000-0000-0000-0000000098b1', id, 'Marta Uno', 'CC', '52123456', 'Madre', true
    from public.legal_documents where kind = 'terms' limit 1$$,
  'the guardian of an athlete with a civil registry accepts the terms'
);
select throws_ok(
  $$insert into public.guardians (athlete_id, full_name, doc_type, doc_number, relationship, phone, is_primary)
    values ('00000000-0000-0000-0000-0000000098b1', 'Marta Uno', 'RC', '52123456', 'Madre', '3101234567', true)$$,
  '23514', null,
  'a guardian has no civil registry'
);
select lives_ok(
  $$insert into public.guardians (athlete_id, full_name, relationship, phone, is_primary)
    values ('00000000-0000-0000-0000-0000000098b1', 'Marta Uno', 'Madre', '3101234567', true)$$,
  'a guardian without a document is still allowed'
);

select * from finish();
rollback;
