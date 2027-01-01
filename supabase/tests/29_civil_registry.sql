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

-- Accepts what is on the screen now, as the app does (accept_terms, L101).
create function pg_temp.accept(p_guardian jsonb default null) returns text language sql as $$
  select public.accept_terms(
    (select jsonb_build_object(
      'is_minor', p.is_minor,
      'documents', (
        select jsonb_agg(distinct d.id) from public.legal_documents d
        where d.kind in ('terms', 'data_policy') and d.published_at is not null
          and d.version = (select max(l.version) from public.legal_documents l where l.kind = d.kind and l.published_at is not null)
      ),
      'guardians', (
        select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'updated_at', g.updated_at)), '[]')
        from public.guardians g where g.athlete_id = p.id
      )
    ) from public.profiles p where p.id = auth.uid()),
    p_guardian, '198.51.100.7', 'Vitest UA'
  );
$$;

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
  $$select pg_temp.accept('{"first_name":"Marta","first_surname":"Uno","relationship":"Madre","doc_type":"CC","doc_number":"52123456","declaration_accepted":true}'::jsonb || '{"doc_type":"RC"}')$$,
  '23514', null,
  'the guardian who accepts the terms has no civil registry'
);
select is(
  pg_temp.accept('{"first_name":"Marta","first_surname":"Uno","relationship":"Madre","doc_type":"CC","doc_number":"52123456","declaration_accepted":true}'), 'accepted',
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
