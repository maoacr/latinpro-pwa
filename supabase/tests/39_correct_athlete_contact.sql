-- save_athlete_contact() (ADR-0035, ADR-0036, L96): who corrects the contact, the guardians and the
-- emergency contact of an athlete, when, and that nobody overwrites what somebody else just saved.
begin;
create extension if not exists pgtap with schema extensions;

select plan(42);

--   aa = active admin   ac = inactive admin   c1 = coach
--   b1 = minor, finished   b2 = adult, finished   b3 = minor, nothing yet   b4 = minor, accepted the terms
--   b5 = minor, retired, finished   b6 = minor registered by the academy with a guardian
insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000039' || v)::uuid, 'cor-' || v || '@test.local'
from unnest(array['aa', 'ac', 'c1', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6']) v;
insert into public.profiles
  (id, role, username, first_name, first_surname, doc_type, doc_number, is_minor, status, status_reason_kind)
values
  ('00000000-0000-0000-0000-0000000039aa', 'admin', 'coradmin', 'Ada', 'Admin', 'CC', '390001', false, 'active', null),
  ('00000000-0000-0000-0000-0000000039ac', 'admin', 'coradminoff', 'Aura', 'Admin', 'CC', '390002', false, 'inactive', 'injury'),
  ('00000000-0000-0000-0000-0000000039c1', 'coach', 'corcoach', 'Carla', 'Coach', 'CC', '390003', false, 'active', null),
  ('00000000-0000-0000-0000-0000000039b1', 'athlete', 'corbea', 'Bea', 'Uno', 'TI', '390004', true, 'active', null),
  ('00000000-0000-0000-0000-0000000039b2', 'athlete', 'coreva', 'Eva', 'Dos', 'CC', '390005', false, 'active', null),
  ('00000000-0000-0000-0000-0000000039b3', 'athlete', 'corines', 'Inés', 'Tres', 'TI', '390006', true, 'active', null),
  ('00000000-0000-0000-0000-0000000039b4', 'athlete', 'corluz', 'Luz', 'Cuatro', 'TI', '390007', true, 'active', null),
  ('00000000-0000-0000-0000-0000000039b5', 'athlete', 'cormia', 'Mía', 'Cinco', 'TI', '390008', true, 'retired', 'injury'),
  ('00000000-0000-0000-0000-0000000039b6', 'athlete', 'corsol', 'Sol', 'Seis', 'TI', '390009', true, 'active', null);

create function pg_temp.id(p text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000039' || p)::uuid;
$$;

insert into public.guardians (athlete_id, is_primary, full_name, relationship, phone, doc_type, doc_number)
select pg_temp.id(v), true, 'Marta Uno', 'Madre', '3105550102', 'CC', '123456' from unnest(array['b1', 'b5', 'b6']) v;
insert into public.personal_data (profile_id, birth_date, phone, address, neighborhood, city, emergency_name, emergency_phone, completed_at)
select pg_temp.id(v), '2014-03-14', '3105550101', 'Calle 7 # 12 - 34', 'Balmoral', 'Fusagasugá', 'Rosa Díaz', '3105550104', now()
from unnest(array['b1', 'b2', 'b5']) v;
insert into public.personal_data (profile_id, preloaded_at) values (pg_temp.id('b6'), '2026-01-01');
insert into public.consents (profile_id, legal_document_id, guardian_full_name, guardian_doc_type, guardian_doc_number,
  guardian_relationship, declaration_accepted)
select pg_temp.id('b4'), d.id, 'Marta Uno', 'CC', '99887766', 'Madre', true
from public.legal_documents d where d.kind = 'terms' and d.version = 1;

create function pg_temp.login(p text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(p), 'role', 'authenticated')::text, true);
$$;
-- What a form shows when it opens, and what it sends.
create function pg_temp.seen(p text, p_section text) returns jsonb language sql security definer as $$
  select case p_section
    when 'acudiente' then (
      select jsonb_build_object('full_name', m.full_name, 'phone', m.phone, 'second', (
        select to_jsonb(s) - array['id', 'athlete_id', 'is_primary', 'doc_type', 'doc_number', 'created_at', 'updated_at']
        from public.guardians s where s.athlete_id = m.athlete_id and not s.is_primary))
      from public.guardians m where m.athlete_id = pg_temp.id(p) and m.is_primary)
    else (
      select jsonb_object_agg(c.column_name, to_jsonb(d) -> c.column_name)
      from information_schema.columns c
      left join public.personal_data d on d.profile_id = pg_temp.id(p)
      where c.table_schema = 'public' and c.table_name = 'personal_data' and case p_section
        when 'contacto' then c.column_name = any (array['phone', 'neighborhood', 'city']) or c.column_name like 'address%'
        else c.column_name like 'emergency%' end)
    end;
$$;
create function pg_temp.save(p text, p_section text, p_values jsonb) returns text language sql as $$
  select public.save_athlete_contact(pg_temp.id(p), p_section, pg_temp.seen(p, p_section), p_values);
$$;
create function pg_temp.personal(p text) returns text language sql security definer as $$
  select concat_ws('|', d.phone, d.address, d.address_plate, d.neighborhood, d.city, d.emergency_name, d.emergency_phone)
  from public.personal_data d where d.profile_id = pg_temp.id(p);
$$;
create function pg_temp.guardians(p text) returns text language sql security definer as $$
  select string_agg(concat_ws('|', g.full_name, g.relationship, g.phone, g.doc_number), ' / ' order by g.is_primary desc)
  from public.guardians g where g.athlete_id = pg_temp.id(p);
$$;
create function pg_temp.last_audit() returns text language sql security definer as $$
  select concat_ws(' ', right(l.actor_id::text, 2), l.action, right(l.entity_id, 2), l.details)
  from public.audit_log l order by l.id desc limit 1;
$$;
create function pg_temp.audits() returns bigint language sql security definer as $$ select count(*) from public.audit_log l where l.actor_id = pg_temp.id('aa'); $$;
create function pg_temp.contact() returns jsonb language sql as $$
  select '{"phone":"3009998877","address":"Carrera 9 # 1 - 23","address_road_type":"carrera","address_road_number":"9",
    "address_cross_number":"1","address_plate":"23","address_place_type":"house","neighborhood":"Centro",
    "city":"Fusagasugá","birth_date":"1999-01-01","completed_at":null,"photo_path":"x"}'::jsonb;
$$;
create function pg_temp.emergency() returns jsonb language sql as $$
  select '{"emergency_name":"Julio Ríos","emergency_first_name":"Julio","emergency_first_surname":"Ríos",
    "emergency_phone":"3112223344"}'::jsonb;
$$;
create function pg_temp.second() returns jsonb language sql as $$
  select '{"full_name":"Luis Uno","first_name":"Luis","first_surname":"Uno","relationship":"Padre","phone":"3120000002",
    "is_primary":true,"doc_number":"777"}'::jsonb;
$$;

set local role authenticated;

-- ---------------------------------------------------------------------------
-- Who
-- ---------------------------------------------------------------------------

select pg_temp.login('c1');
select throws_ok($$select pg_temp.save('b1', 'emergencia', pg_temp.emergency())$$, '42501', null, 'a coach corrects nothing');
select pg_temp.login('ac');
select throws_ok($$select pg_temp.save('b1', 'emergencia', pg_temp.emergency())$$, '42501', null, 'nor an inactive admin');
select pg_temp.login('b2');
select throws_ok($$select pg_temp.save('b1', 'emergencia', pg_temp.emergency())$$, '42501', null, 'nor another athlete');
select pg_temp.login('b5');
select throws_ok($$select pg_temp.save('b5', 'emergencia', pg_temp.emergency())$$, '42501', null, 'nor a retired one, not even hers');
select ok(not has_function_privilege('anon', 'public.save_athlete_contact(uuid, text, jsonb, jsonb)', 'execute'),
  'nor somebody who is not signed in');

select pg_temp.login('aa');
select is(pg_temp.save('c1', 'contacto', '{"phone":"3001112233"}'), 'not_found', 'a coach is not an athlete');
select is(public.save_athlete_contact(gen_random_uuid(), 'contacto', '{}', '{}'), 'not_found', 'nor is somebody who does not exist');
select throws_ok($$select pg_temp.save('b1', 'salud', '{}')$$, '22023', null, 'health is not a section an admin corrects');
select throws_ok($$select pg_temp.save('b1', null, '{}')$$, '22023', null, 'nor is none');
select is(pg_temp.audits(), 0::bigint, 'none of that left a trace');

-- ---------------------------------------------------------------------------
-- What an admin corrects
-- ---------------------------------------------------------------------------

select is(pg_temp.save('b1', 'contacto', pg_temp.contact()), 'saved', 'the contact');
select is(pg_temp.personal('b1'), '3009998877|Carrera 9 # 1 - 23|23|Centro|Fusagasugá|Rosa Díaz|3105550104',
  'phone and address by parts, and nothing of the emergency contact');
select is(
  (select concat_ws('|', d.birth_date, d.completed_at is not null, d.photo_path, d.preloaded_at) from public.personal_data d where d.profile_id = pg_temp.id('b1')),
  '2014-03-14|t', 'never the birth date, the photo nor the state of her first login');
select is(pg_temp.last_audit(), 'aa personal_data.updated b1 {"fields": ["address", "neighborhood", "phone"]}',
  'audited with the admin and the fields, without the values');

select is(pg_temp.save('b1', 'emergencia', pg_temp.emergency()), 'saved', 'the emergency contact');
select is(pg_temp.personal('b1'), '3009998877|Carrera 9 # 1 - 23|23|Centro|Fusagasugá|Julio Ríos|3112223344', 'and only that');
select is(pg_temp.last_audit(), 'aa personal_data.updated b1 {"fields": ["emergency_name", "emergency_phone"]}', 'audited too');

select is(pg_temp.save('b1', 'acudiente', '{"phone":"3200000000","second":null,"full_name":"Otra Persona","relationship":"Otro"}'),
  'saved', 'the phone of the main guardian');
select is(pg_temp.guardians('b1'), 'Marta Uno|Madre|3200000000|123456', 'who accepted the terms stays as she was');
select is(pg_temp.last_audit(), 'aa guardian.updated b1 {"fields": ["phone"], "primary": true}', 'audited as a change of the main one');
select is(pg_temp.save('b1', 'acudiente', jsonb_build_object('phone', '3200000000', 'second', pg_temp.second())), 'saved', 'a second guardian');
select is(pg_temp.guardians('b1'), 'Marta Uno|Madre|3200000000|123456 / Luis Uno|Padre|3120000002',
  'who is never the main one, and has no document');
select is(
  pg_temp.save('b1', 'acudiente', jsonb_build_object('phone', '3200000000', 'second', pg_temp.second() || '{"phone":"3120000009"}')),
  'saved', 'the second one changes');
select is(pg_temp.guardians('b1'), 'Marta Uno|Madre|3200000000|123456 / Luis Uno|Padre|3120000009', 'in the same row');
select is(pg_temp.save('b1', 'acudiente', '{"phone":"3200000000","second":null}'), 'saved', 'and goes away');
select is(pg_temp.guardians('b1'), 'Marta Uno|Madre|3200000000|123456', 'alone');

select throws_ok($$select pg_temp.save('b1', 'contacto', '{"phone":"3001112233"}')$$, '23514', null,
  'after her first login the address cannot go missing');
select throws_ok($$select pg_temp.save('b2', 'acudiente', '{"phone":"3001112233","second":null}')$$, '23514', null, 'an adult has no guardians');
select is(pg_temp.save('b5', 'emergencia', pg_temp.emergency()), 'saved', 'a retired athlete can be corrected');

-- ---------------------------------------------------------------------------
-- Two people at the same time
-- ---------------------------------------------------------------------------

create temp table opened as select pg_temp.seen('b1', 'contacto') as contact, pg_temp.seen('b1', 'emergencia') as emergency,
  pg_temp.seen('b1', 'acudiente') as guardians;
grant select on opened to authenticated;

select pg_temp.login('b1');
select is(pg_temp.save('b1', 'contacto', pg_temp.contact() || '{"phone":"3010000000"}'), 'saved', 'she changes her phone in "Mi cuenta"');
select is(pg_temp.last_audit(), 'b1 personal_data.updated b1 {"fields": ["phone"]}', 'audited as hers');
select pg_temp.login('aa');
select is(
  (select public.save_athlete_contact(pg_temp.id('b1'), 'contacto', o.contact, pg_temp.contact() || '{"city":"Bogotá"}') from opened o),
  'changed', 'the admin who had the form open does not overwrite it');
select is(split_part(pg_temp.personal('b1'), '|', 1), '3010000000', 'hers stays');
select is(
  (select public.save_athlete_contact(pg_temp.id('b1'), 'contacto', o.contact, pg_temp.contact() || '{"phone":"3010000000"}') from opened o),
  'saved', 'writing what is already saved is not a clash');
select is(
  (select public.save_athlete_contact(pg_temp.id('b1'), 'emergencia', o.emergency, pg_temp.emergency() || '{"emergency_phone":"3113334455"}') from opened o),
  'saved', 'another section does not get in the way');
select pg_temp.login('b1');
select is(
  (select public.save_athlete_contact(pg_temp.id('b1'), 'emergencia', o.emergency, pg_temp.emergency() || '{"emergency_phone":"3110000000"}') from opened o),
  'changed', 'and she does not overwrite the admin either');

-- ---------------------------------------------------------------------------
-- Before and during her first login
-- ---------------------------------------------------------------------------

select pg_temp.login('b3');
select is(pg_temp.save('b3', 'contacto', '{"phone":"3001112233"}'), 'in_progress', 'she fills it in with the first-login form, not here');
select pg_temp.login('aa');
select is(pg_temp.save('b3', 'contacto', '{"phone":"3001112233"}'), 'saved', 'before it, a phone alone is enough');
select is((select d.preloaded_at is not null and d.completed_at is null from public.personal_data d where d.profile_id = pg_temp.id('b3')),
  true, 'she reviews it from the first step');
select is(public.save_athlete_contact(pg_temp.id('b3'), 'acudiente', '{"full_name":null,"phone":null,"second":null}', '{"phone":"3001112233","second":null}'),
  'changed', 'without a main guardian there is no phone to correct');
select is(pg_temp.save('b6', 'acudiente', '{"phone":"3201112233","second":null}'), 'saved', 'the guardian that the academy wrote can be corrected');
select is(pg_temp.save('b4', 'emergencia', pg_temp.emergency()), 'in_progress', 'after accepting, it is hers until she finishes');
select * from finish();
rollback;
