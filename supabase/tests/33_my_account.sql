-- "Mi cuenta" (ADR-0035): what each person can change of her own data through the Data API, and
-- the audit row that every change leaves.
begin;
create extension if not exists pgtap with schema extensions;

select plan(57);

--   aa, ab = active admins   ac = inactive admin   c1, c2 = coaches
--   b1 = athlete, minor, first login completed     b2 = athlete, minor, still filling it in
insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000033' || v)::uuid, 'acc-' || v || '@test.local'
from unnest(array['aa', 'ab', 'ac', 'c1', 'c2', 'b1', 'b2']) v;
insert into public.profiles
  (id, role, username, first_name, second_name, first_surname, second_surname, doc_type, doc_number, is_minor, status, status_reason_kind)
values
  ('00000000-0000-0000-0000-0000000033aa', 'admin', 'accadmin', 'Ada', null, 'Admin', null, 'CC', '330001', false, 'active', null),
  ('00000000-0000-0000-0000-0000000033ab', 'admin', 'accadmintwo', 'Alba', null, 'Admin', null, 'CC', '330002', false, 'active', null),
  ('00000000-0000-0000-0000-0000000033ac', 'admin', 'accadminoff', 'Aura', null, 'Admin', null, 'CC', '330003', false, 'inactive', 'injury'),
  ('00000000-0000-0000-0000-0000000033c1', 'coach', 'acccoach', 'Carla', null, 'Coach', 'Gil', 'CC', '330004', false, 'active', null),
  ('00000000-0000-0000-0000-0000000033c2', 'coach', 'acccoachtwo', 'Celia', null, 'Coach', null, 'CC', '330005', false, 'active', null),
  ('00000000-0000-0000-0000-0000000033b1', 'athlete', 'accbea', 'Bea', 'Luz', 'Uno', null, 'TI', '330006', true, 'active', null),
  ('00000000-0000-0000-0000-0000000033b2', 'athlete', 'acceva', 'Eva', null, 'Dos', null, 'TI', '330007', true, 'active', null);
insert into public.guardians (athlete_id, full_name, relationship, phone, is_primary) values
  ('00000000-0000-0000-0000-0000000033b1', 'Marta Uno', 'Madre', '3100000001', true),
  ('00000000-0000-0000-0000-0000000033b2', 'Rosa Dos', 'Madre', '3100000002', true);
insert into public.personal_data
  (profile_id, birth_date, address, neighborhood, city, emergency_name, emergency_phone, completed_at)
values
  ('00000000-0000-0000-0000-0000000033b1', '2014-03-14', 'Calle 1', 'Centro', 'Fusagasugá', 'Marta Uno', '3100000001', now()),
  ('00000000-0000-0000-0000-0000000033b2', '2014-03-14', 'Calle 2', 'Centro', 'Fusagasugá', 'Rosa Dos', '3100000002', null);
insert into storage.objects (bucket_id, name, metadata)
select 'profile-photos', '00000000-0000-0000-0000-0000000033' || v || '/11111111-1111-4111-8111-111111111111.webp',
  '{"mimetype":"image/webp","size":40000}'
from unnest(array['aa', 'ab', 'ac', 'c1']) v;

create function pg_temp.id(p text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000033' || p)::uuid;
$$;
create function pg_temp.login(p text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(p), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.names(p text) returns text language sql security definer as $$
  select concat_ws('|', x.first_name, coalesce(x.second_name, '-'), x.first_surname, coalesce(x.second_surname, '-'))
  from public.profiles x where x.id = pg_temp.id(p);
$$;
create function pg_temp.photo(p text) returns void language sql as $$
  select public.set_profile_photo(pg_temp.id(p), pg_temp.id(p) || '/11111111-1111-4111-8111-111111111111.webp');
$$;
-- The last audit row of an account, and who left it.
create function pg_temp.last_audit(p text) returns text language sql security definer as $$
  select concat_ws(' ', right(l.actor_id::text, 2), l.action, l.details)
  from public.audit_log l where l.entity_id = pg_temp.id(p)::text order by l.id desc limit 1;
$$;
create function pg_temp.audits(p text) returns integer language sql security definer as $$
  select count(*)::integer from public.audit_log l where l.entity_id = pg_temp.id(p)::text;
$$;

set local role authenticated;

-- ---------------------------------------------------------------------------
-- Names
-- ---------------------------------------------------------------------------
select pg_temp.login('b1');
select throws_ok($$update public.profiles set first_name = 'Otra' where id = pg_temp.id('b1')$$, '42501',
  'profiles: only an admin can change a name that is already registered', 'an athlete cannot change her first name');
select throws_ok($$update public.profiles set second_name = null where id = pg_temp.id('b1')$$, '42501', null, 'nor remove the second one');
select lives_ok($$update public.profiles set second_surname = 'Gómez' where id = pg_temp.id('b1')$$, 'she fills in a surname that was missing');
select is(pg_temp.names('b1'), 'Bea|Luz|Uno|Gómez', 'and only that changes');
select is(pg_temp.last_audit('b1'),
  'b1 profile.names_updated {"new": {"first_name": "Bea", "second_name": "Luz", "first_surname": "Uno", "second_surname": "Gómez"}, "old": {"first_name": "Bea", "second_name": "Luz", "first_surname": "Uno", "second_surname": null}}',
  'with the names before and after');
select throws_ok($$update public.profiles set second_surname = 'Otro' where id = pg_temp.id('b1')$$, '42501', null, 'once filled in, it is registered too');
select throws_ok($$update public.profiles set is_minor = false where id = pg_temp.id('b1')$$, '42501', null, 'she does not change the mark of minor');

select pg_temp.login('c1');
select throws_ok($$update public.profiles set first_surname = 'Otro' where id = pg_temp.id('c1')$$, '42501', null, 'a coach cannot change her surname');
select lives_ok($$update public.profiles set second_name = 'Inés' where id = pg_temp.id('c1')$$, 'a coach fills in a missing second name');

select pg_temp.login('aa');
select lives_ok($$update public.profiles set first_name = 'Adela', second_surname = 'Ruiz' where id = pg_temp.id('aa')$$, 'an admin corrects her own names');
select matches(pg_temp.last_audit('aa'), '^aa profile\.names_updated ', 'and it is audited');
select throws_ok($$update public.profiles set username = 'otro' where id = pg_temp.id('aa')$$, '42501', null, 'but not her username');
select throws_ok($$update public.profiles set doc_number = '330999' where id = pg_temp.id('aa')$$, '42501', null, 'nor her document');
select lives_ok($$update public.profiles set first_name = 'Celina' where id = pg_temp.id('c2')$$, 'an admin still corrects the names of a coach');
select is(pg_temp.audits('c2'), 0, 'that audit row is written by the server, not by the trigger');
select pg_temp.login('ac');
select throws_ok($$update public.profiles set second_name = 'Sol' where id = pg_temp.id('ac')$$, '42501', null, 'an inactive account changes nothing');

-- ---------------------------------------------------------------------------
-- Personal data of an athlete
-- ---------------------------------------------------------------------------
select pg_temp.login('b1');
select lives_ok($$update public.personal_data set birth_date = '2008-01-01' where profile_id = pg_temp.id('b1')$$, 'she corrects her birth date');
select is(pg_temp.last_audit('b1'), 'b1 personal_data.updated {"fields": ["birth_date"]}', 'the audit says which field, not the date');
reset role;
select is((select is_minor from public.profiles where id = pg_temp.id('b1')), true, 'the mark of minor stays: the admin reviews it');
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id('aa'), 'role', 'authenticated')::text, true);
set local role authenticated;
select is(
  (select public.athlete_alerts() -> 'minorMismatch' @> jsonb_build_array(jsonb_build_object('id', pg_temp.id('b1')))),
  true, 'and it shows among the alerts of the admin'
);
select pg_temp.login('b1');
select throws_ok($$update public.personal_data set birth_date = null where profile_id = pg_temp.id('b1')$$, '23514', null, 'what the first login requires cannot be left empty');
select lives_ok(
  $$update public.personal_data set address = 'Calle 7 # 1 - 2, Casa', address_road_type = 'calle', address_road_number = '7',
      address_cross_number = '1', address_plate = '2', address_place_type = 'house', phone = '3000000000'
    where profile_id = pg_temp.id('b1')$$, 'she moves and changes her phone');
select is(pg_temp.last_audit('b1'), 'b1 personal_data.updated {"fields": ["address", "phone"]}', 'the parts of an address are one field');
select lives_ok(
  $$update public.personal_data set emergency_name = 'Pedro Uno', emergency_first_name = 'Pedro', emergency_first_surname = 'Uno'
    where profile_id = pg_temp.id('b1')$$, 'she changes her emergency contact');
select is(pg_temp.last_audit('b1'), 'b1 personal_data.updated {"fields": ["emergency_name"]}', 'the parts of a name too');
create temporary table before_same as select pg_temp.audits('b1') as rows;
select lives_ok($$update public.personal_data set phone = '3000000000' where profile_id = pg_temp.id('b1')$$, 'saving the same again');
select is(pg_temp.audits('b1'), (select rows from before_same), 'leaves no audit row');
select throws_ok($$update public.personal_data set completed_at = null where profile_id = pg_temp.id('b1')$$, '42501', null, 'the first login cannot be reopened');
select is_empty($$update public.personal_data set phone = '3009999999' where profile_id = pg_temp.id('b2') returning 1$$, 'she cannot change the data of another athlete');

-- ---------------------------------------------------------------------------
-- Guardians
-- ---------------------------------------------------------------------------
select throws_ok($$update public.guardians set full_name = 'Otra Persona' where athlete_id = pg_temp.id('b1')$$, '42501',
  'guardians: only the phone of the main guardian can change after the first login', 'the guardian who accepted the terms is not replaced');
select throws_ok($$update public.guardians set relationship = 'Otro' where athlete_id = pg_temp.id('b1')$$, '42501', null, 'nor her relationship');
select throws_ok($$delete from public.guardians where athlete_id = pg_temp.id('b1')$$, '42501', null, 'nor removed');
select lives_ok($$update public.guardians set phone = '3111111111' where athlete_id = pg_temp.id('b1')$$, 'her phone changes');
select is(pg_temp.last_audit('b1'), 'b1 guardian.updated {"fields": ["phone"], "primary": true}', 'and is audited');
select lives_ok($$insert into public.guardians (athlete_id, full_name, relationship, phone) values (pg_temp.id('b1'), 'Luis Uno', 'Padre', '3122222222')$$, 'she adds a second guardian');
select is(pg_temp.last_audit('b1'), 'b1 guardian.added {"fields": ["full_name", "phone", "relationship"], "primary": false}', 'audited');
select throws_ok($$update public.guardians set is_primary = true where athlete_id = pg_temp.id('b1') and not is_primary$$, '42501', null, 'the second one does not take the place of the main one');
select lives_ok($$update public.guardians set full_name = 'Luis Pérez' where athlete_id = pg_temp.id('b1') and not is_primary$$, 'she corrects the second one');
select lives_ok($$delete from public.guardians where athlete_id = pg_temp.id('b1') and not is_primary$$, 'and removes it');
select matches(pg_temp.last_audit('b1'), '^b1 guardian\.removed ', 'audited too');

select pg_temp.login('b2');
select lives_ok($$update public.guardians set full_name = 'Rosa Dos Gil' where athlete_id = pg_temp.id('b2')$$, 'during the first login the guardian is still open');

-- ---------------------------------------------------------------------------
-- Health
-- ---------------------------------------------------------------------------
select pg_temp.login('b1');
select lives_ok($$insert into public.health_data (profile_id, allergies, eps) values (pg_temp.id('b1'), 'Penicilina', 'EPS Uno')$$, 'she adds her health data');
select is(pg_temp.last_audit('b1'), 'b1 health_data.updated {"fields": ["allergies", "eps"]}', 'the audit never holds what she wrote');
select lives_ok($$update public.health_data set allergies = null, eps = null where profile_id = pg_temp.id('b1')$$, 'and takes them back: they are optional');
select pg_temp.login('c1');
select throws_ok($$insert into public.health_data (profile_id, eps) values (pg_temp.id('c1'), 'EPS')$$, '42501', null, 'a coach has no health data here');

-- ---------------------------------------------------------------------------
-- Coaches and admins: phone and photo
-- ---------------------------------------------------------------------------
select lives_ok($$insert into public.personal_data (profile_id, phone) values (pg_temp.id('c1'), '3133333333')$$, 'a coach saves her phone');
select is(pg_temp.last_audit('c1'), 'c1 personal_data.updated {"fields": ["phone"]}', 'audited');
select throws_ok($$update public.personal_data set address = 'Calle 1' where profile_id = pg_temp.id('c1')$$, '42501', null, 'nothing else is asked of her');
select lives_ok($$select pg_temp.photo('c1')$$, 'a coach sets her own photo');
select lives_ok($$update public.personal_data set phone = null where profile_id = pg_temp.id('c1')$$, 'with a photo, she still changes her phone');
select pg_temp.login('aa');
select lives_ok($$select pg_temp.photo('aa')$$, 'an admin sets her own photo');
select throws_ok($$select pg_temp.photo('ab')$$, '42501', null, 'not the one of another admin');
select lives_ok($$select public.set_profile_photo(pg_temp.id('c1'), null)$$, 'and still changes the one of a coach');
select pg_temp.login('ac');
select throws_ok($$select pg_temp.photo('ac')$$, '42501', null, 'an inactive account does not set its photo');

-- ---------------------------------------------------------------------------
-- Deleting an account
-- ---------------------------------------------------------------------------
reset role;
create temporary table before_delete as select pg_temp.audits('b1') as rows;
select lives_ok($$delete from auth.users where id = pg_temp.id('b1')$$, 'an account with guardians can still be deleted');
select is(pg_temp.audits('b1'), (select rows from before_delete), 'its guardians going away is not a change of hers');
select ok(
  not has_function_privilege('authenticated', 'public.changed_fields(jsonb, jsonb)', 'execute'),
  'changed_fields is only for the triggers'
);

select * from finish();
rollback;
