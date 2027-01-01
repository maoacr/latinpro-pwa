-- The guardians that the academy registered, in the first login (L101): who accepts says which of
-- them she is, nobody is asked again, duplicated or lost, and an old copy never overwrites.
begin;
create extension if not exists pgtap with schema extensions;

select plan(55);

--   aa = admin   b1..b8 = minors   b9 = adult
insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000044' || v)::uuid, 'reg-' || v || '@test.local'
from unnest(array['aa', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8', 'b9']) v;
insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number, is_minor)
select u.id, case when v = 'aa' then 'admin' else 'athlete' end::public.app_role, 'reg' || v, 'Ana', 'Uno', 'CC',
  '4400' || row_number() over (order by v), v not in ('aa', 'b9')
from unnest(array['aa', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8', 'b9']) v
join auth.users u on u.email = 'reg-' || v || '@test.local';

create function pg_temp.id(p text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000044' || p)::uuid;
$$;
create function pg_temp.login(p text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(p), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.person(p_first text, p_surname text, p_relationship text, p_phone text) returns jsonb language sql as $$
  select jsonb_build_object('full_name', p_first || ' ' || p_surname, 'first_name', p_first, 'first_surname', p_surname,
    'relationship', p_relationship, 'phone', p_phone);
$$;
create function pg_temp.register(p text, p_two boolean default true) returns void language sql as $$
  select public.register_athlete_data(pg_temp.id(p), '{"birth_date":"2014-03-14","phone":"3105550101"}',
    jsonb_build_array(pg_temp.person('Marta', 'Uno', 'Madre', '3105550102'))
    || case when p_two then jsonb_build_array(pg_temp.person('Julio', 'Dos', 'Padre', '3105550103')) else '[]' end);
$$;
create function pg_temp.guardian_id(p text, p_first text) returns uuid language sql security definer as $$
  select g.id from public.guardians g where g.athlete_id = pg_temp.id(p) and g.first_name = p_first;
$$;
-- "1" the main one, "2" the other, with the document.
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
  select string_agg(l.action, ', ' order by l.id) from public.audit_log l
  where l.entity_id = pg_temp.id(p)::text and l.actor_id = pg_temp.id(p) and l.action like 'guardian.%';
$$;
-- What the sheet of the signed-in athlete shows.
create function pg_temp.seen() returns jsonb language sql security definer as $$
  select jsonb_build_object(
    'is_minor', p.is_minor,
    'documents', (
      select jsonb_agg(d.id) from (
        select distinct on (l.kind) l.id from public.legal_documents l
        where l.kind in ('terms', 'data_policy') and l.published_at <= now() order by l.kind, l.version desc
      ) d
    ),
    'guardians', (
      select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'updated_at', g.updated_at)), '[]')
      from public.guardians g where g.athlete_id = p.id
    )
  ) from public.profiles p where p.id = auth.uid();
$$;
create function pg_temp.who(p_first text, p_surname text, p_relationship text, p_guardian uuid default null, p_keep uuid default null)
returns jsonb language sql as $$
  select jsonb_build_object('guardian_id', p_guardian, 'keep_id', p_keep, 'first_name', p_first, 'first_surname', p_surname,
    'relationship', p_relationship, 'doc_type', 'CC', 'doc_number', '99887766', 'declaration_accepted', true);
$$;
-- The step "Acudiente": how it opened, and what it sends.
create function pg_temp.step() returns jsonb language sql security definer as $$
  select jsonb_build_object(
    'full_name', coalesce(m.full_name, c.guardian_full_name), 'phone', m.phone, 'second', (
      select jsonb_build_object('full_name', s.full_name, 'first_name', s.first_name, 'second_name', s.second_name,
        'first_surname', s.first_surname, 'second_surname', s.second_surname, 'relationship', s.relationship, 'phone', s.phone)
      from public.guardians s where s.athlete_id = auth.uid() and not s.is_primary
    ))
  from (select 1) x
  left join public.guardians m on m.athlete_id = auth.uid() and m.is_primary
  left join lateral (
    select guardian_full_name from public.consents where profile_id = auth.uid() order by id desc limit 1
  ) c on true;
$$;
create function pg_temp.save_step(p_seen jsonb, p_phone text, p_second jsonb) returns text language sql as $$
  select public.save_athlete_contact(auth.uid(), 'acudiente', p_seen, jsonb_build_object('phone', p_phone, 'second', p_second));
$$;
-- An old copy of a screen.
create temp table old_copy (name text primary key, seen jsonb);
grant all on old_copy to authenticated;

set local role authenticated;
select pg_temp.login('aa');
select pg_temp.register(v) from unnest(array['b1', 'b2', 'b3', 'b5', 'b7', 'b8']) v;
select pg_temp.register('b4', false);

-- ---------------------------------------------------------------------------
-- Who can accept
-- ---------------------------------------------------------------------------

select ok(not has_function_privilege('anon', 'public.accept_terms(jsonb, jsonb, inet, text)', 'execute'),
  'nobody accepts without signing in');
select ok(not has_table_privilege('authenticated', 'public.consents', 'insert'),
  'and the function is the only way: the guardians change with the acceptance');
select hasnt_trigger('public', 'consents', 'consents_settle_guardian', 'nobody is recognized by her name any more');

-- ---------------------------------------------------------------------------
-- The main one accepts
-- ---------------------------------------------------------------------------

select pg_temp.login('b1');
select is(public.accept_terms(pg_temp.seen(), pg_temp.who('Marta', 'Uno', 'Madre', pg_temp.guardian_id('b1', 'Marta')), '203.0.113.9', 'Navegador'),
  'accepted', 'the registered main guardian accepts');
select is(pg_temp.guardians('b1'), '1|Marta Uno|Madre|3105550102|99887766 / 2|Julio Dos|Padre|3105550103',
  'both stay as they were registered, now with her document');
select is(pg_temp.accepted('b1'), 'Marta Uno|Madre|99887766 x2', 'the evidence has who accepted, once for each document');
select is((select bool_and(ip = '203.0.113.9' and user_agent = 'Navegador' and declaration_accepted) from public.consents), true,
  'with the address, the browser and the declaration');
select is(pg_temp.audit('b1'), 'guardian.updated', 'the audit log says that her document was added');
select is(public.accept_terms(pg_temp.seen(), pg_temp.who('Otra', 'Persona', 'Otro')), 'accepted', 'an old sheet sent again is not a failure');
select is(pg_temp.accepted('b1') || ' ' || pg_temp.guardians('b1'),
  'Marta Uno|Madre|99887766 x2 1|Marta Uno|Madre|3105550102|99887766 / 2|Julio Dos|Padre|3105550103', 'and changes nothing');

-- ---------------------------------------------------------------------------
-- The second one accepts
-- ---------------------------------------------------------------------------

select pg_temp.login('b2');
select is(public.accept_terms(pg_temp.seen(), pg_temp.who('Julio', 'Dos', 'Padre', pg_temp.guardian_id('b2', 'Julio'))), 'accepted',
  'the second guardian accepts');
select is(pg_temp.guardians('b2'), '1|Julio Dos|Padre|3105550103|99887766 / 2|Marta Uno|Madre|3105550102',
  'they change places, and neither is lost nor twice');
select is(pg_temp.audit('b2'), 'guardian.main_changed, guardian.updated', 'the audit log says that the main one is another person');

-- ---------------------------------------------------------------------------
-- Somebody who was not registered
-- ---------------------------------------------------------------------------

select pg_temp.login('b3');
select throws_ok($$select public.accept_terms(pg_temp.seen(), pg_temp.who('Elena', 'Peña', 'Otro'))$$, '23514', null,
  'with two registered, somebody has to say who stays');
select throws_ok($$select public.accept_terms(pg_temp.seen(), pg_temp.who('Elena', 'Peña', 'Otro', null, pg_temp.guardian_id('b1', 'Marta')))$$,
  '23514', null, 'and it is one of hers');
select throws_ok($$select public.accept_terms(pg_temp.seen(), pg_temp.who('Elena', 'Peña', 'Otro', pg_temp.guardian_id('b1', 'Marta')))$$,
  '23514', null, 'nobody is a guardian of another athlete');
select is(pg_temp.guardians('b3') || coalesce(pg_temp.accepted('b3'), ''), '1|Marta Uno|Madre|3105550102 / 2|Julio Dos|Padre|3105550103',
  'a refused call accepts nothing and removes nobody');
select is(public.accept_terms(pg_temp.seen(), pg_temp.who('Elena', 'Peña', 'Otro', null, pg_temp.guardian_id('b3', 'Marta'))), 'accepted',
  'she accepts, and the main one stays as the second');
select is(pg_temp.guardians('b3'), '2|Marta Uno|Madre|3105550102', 'the other one leaves, as she was told');
select is(pg_temp.audit('b3'), 'guardian.removed, guardian.main_changed', 'and the audit log says it');

insert into old_copy values ('b3', pg_temp.step());
select is((select seen ->> 'full_name' from old_copy where name = 'b3'), 'Elena Peña', 'the next step knows who accepted');
select is(pg_temp.save_step(pg_temp.step(), '3105550109', pg_temp.step() -> 'second'), 'saved', 'her phone is all that is missing');
select is(pg_temp.guardians('b3'), '1|Elena Peña|Otro|3105550109|99887766 / 2|Marta Uno|Madre|3105550102', 'and now there are two again');
select is(pg_temp.save_step((select seen from old_copy where name = 'b3'), '3105550109', (select seen -> 'second' from old_copy where name = 'b3')),
  'saved', 'sending the same again is not a conflict');
select is(pg_temp.save_step((select seen from old_copy where name = 'b3'), '3100000000', null), 'changed',
  'an old copy with something else is refused');
select is(pg_temp.guardians('b3'), '1|Elena Peña|Otro|3105550109|99887766 / 2|Marta Uno|Madre|3105550102', 'and neither changes nor deletes');
select is(pg_temp.save_step(pg_temp.step(), '3105550110', null), 'saved', 'with the current one she can remove the second');
select is(pg_temp.guardians('b3'), '1|Elena Peña|Otro|3105550110|99887766', 'and only the second');

select pg_temp.login('b4');
select is(public.accept_terms(pg_temp.seen(), pg_temp.who('Elena', 'Peña', 'Otro')), 'accepted', 'with one registered there is nothing to choose');
select is(pg_temp.guardians('b4'), '2|Marta Uno|Madre|3105550102', 'she stays as the second, with her phone');

-- ---------------------------------------------------------------------------
-- A name in another way
-- ---------------------------------------------------------------------------

select pg_temp.login('b5');
select is(public.accept_terms(pg_temp.seen(), pg_temp.who('Martha', 'Uno', 'Otro', pg_temp.guardian_id('b5', 'Marta'))), 'accepted',
  'the registered guardian corrects how her name is written');
select is(pg_temp.guardians('b5'), '1|Martha Uno|Otro|3105550102|99887766 / 2|Julio Dos|Padre|3105550103',
  'she is the same person, with her phone');
select is(pg_temp.accepted('b5'), 'Martha Uno|Otro|99887766 x2', 'and the evidence says the same');

-- ---------------------------------------------------------------------------
-- Nobody registered, and an adult
-- ---------------------------------------------------------------------------

select pg_temp.login('b6');
select is(public.accept_terms(pg_temp.seen(), pg_temp.who('Rosa', 'Seis', 'Madre')), 'accepted', 'without registered guardians she writes who she is');
select is(pg_temp.save_step(pg_temp.step(), '3105550106', null), 'saved', 'and then her phone');
select is(pg_temp.guardians('b6'), '1|Rosa Seis|Madre|3105550106|99887766', 'she is saved once');
select is(public.save_athlete_contact(auth.uid(), 'emergencia',
    '{"emergency_name":null,"emergency_first_name":null,"emergency_second_name":null,"emergency_first_surname":null,"emergency_second_surname":null,"emergency_phone":null}',
    '{"emergency_name":"Rosa Seis","emergency_first_name":"Rosa","emergency_second_name":null,"emergency_first_surname":"Seis","emergency_second_surname":null,"emergency_phone":"3105550104"}'),
  'saved', 'her contact is saved in the same way');
select is((select emergency_phone || (preloaded_at is null) from public.personal_data where profile_id = pg_temp.id('b6')), '3105550104true',
  'as hers, not as something the academy wrote');

select pg_temp.login('b9');
select is(public.accept_terms(pg_temp.seen(), null), 'accepted', 'an adult accepts for herself');
select is(pg_temp.accepted('b9'), ' x2', 'without a guardian');

-- ---------------------------------------------------------------------------
-- What changed since the sheet opened
-- ---------------------------------------------------------------------------

select pg_temp.login('b7');
insert into old_copy values ('b7', pg_temp.seen());
select is(public.save_athlete_contact(auth.uid(), 'acudiente', pg_temp.step(), '{"phone":"3000000000","second":null}'), 'in_progress',
  'before the terms are accepted she writes nothing');
select pg_temp.login('aa');
select is(public.save_athlete_contact(pg_temp.id('b7'), 'acudiente',
    (select jsonb_build_object('full_name', 'Marta Uno', 'phone', '3105550102', 'second',
      pg_temp.person('Julio', 'Dos', 'Padre', '3105550103') || '{"second_name":null,"second_surname":null}')),
    '{"phone":"3105550102","second":null}'), 'saved', 'an admin removes the second guardian');
select pg_temp.login('b7');
select is(public.accept_terms((select seen from old_copy where name = 'b7'), pg_temp.who('Marta', 'Uno', 'Madre', pg_temp.guardian_id('b7', 'Marta'))),
  'changed', 'the sheet that was open does not accept');
select is(pg_temp.accepted('b7'), null, 'nothing was recorded');
select is(public.accept_terms(pg_temp.seen() || '{"is_minor":false}', null), 'changed', 'nor one for an adult');
select is(public.accept_terms(pg_temp.seen() || '{"documents":[]}', pg_temp.who('Marta', 'Uno', 'Madre', pg_temp.guardian_id('b7', 'Marta'))),
  'changed', 'nor one with other documents');
select is(public.accept_terms(pg_temp.seen(), pg_temp.who('Marta', 'Uno', 'Madre', pg_temp.guardian_id('b7', 'Marta'))), 'accepted',
  'the current one does');
select pg_temp.login('aa');
select is(public.save_athlete_contact(pg_temp.id('b7'), 'acudiente', '{}', '{"phone":"3000000000","second":null}'), 'in_progress',
  'from then on, an admin waits until she finishes');

-- ---------------------------------------------------------------------------
-- A new version, after the first login
-- ---------------------------------------------------------------------------

select pg_temp.login('b8');
select public.accept_terms(pg_temp.seen(), pg_temp.who('Marta', 'Uno', 'Madre', pg_temp.guardian_id('b8', 'Marta')));
reset role;
update public.personal_data set preloaded_at = null, address = 'Calle 7 # 12 - 34', neighborhood = 'Balmoral', city = 'Fusagasugá',
  emergency_name = 'Rosa Díaz', emergency_phone = '3105550104', completed_at = now() where profile_id = pg_temp.id('b8');
insert into public.legal_documents (kind, version, title, body, published_at) values ('terms', 2, 'Términos', 'Otro texto.', now());
set local role authenticated;
select is(public.current_consents_ok(auth.uid()), false, 'a new version has to be accepted');
select is(public.accept_terms(pg_temp.seen(), pg_temp.who('Elena', 'Peña', 'Otro')), 'accepted', 'somebody else accepts it, with nothing to choose');
select is(pg_temp.guardians('b8'), '1|Marta Uno|Madre|3105550102|99887766 / 2|Julio Dos|Padre|3105550103', 'and the guardians stay');
reset role;
insert into public.legal_documents (kind, version, title, body, published_at) values ('terms', 3, 'Términos', 'Otro más.', now());
set local role authenticated;
select is(public.accept_terms(pg_temp.seen(), pg_temp.who('Julio', 'Dos', 'Padre', pg_temp.guardian_id('b8', 'Julio'))), 'accepted', 'the second one accepts the next');
select is(pg_temp.guardians('b8'), '1|Marta Uno|Madre|3105550102|99887766 / 2|Julio Dos|Padre|3105550103', 'without taking the place of the main one');
reset role;
insert into public.legal_documents (kind, version, title, body, published_at) values ('terms', 4, 'Términos', 'Y otro.', now());
set local role authenticated;
select is(public.accept_terms(pg_temp.seen(), pg_temp.who('Martha', 'Uno', 'Madre', pg_temp.guardian_id('b8', 'Marta'))), 'accepted', 'the main one accepts with her name corrected');
select is(pg_temp.guardians('b8'), '1|Martha Uno|Madre|3105550102|99887766 / 2|Julio Dos|Padre|3105550103', 'and her record says the same as the evidence');

select * from finish();
rollback;
