-- ADR-0010, ADR-0033, ADR-0039 (L90): who is told that a document is asked for and that the
-- timetable of a group changes, in one notice for what changes within a few minutes.
begin;
create extension if not exists pgtap with schema extensions;

select plan(42);

insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000090' || k)::uuid, 'dtn-' || k || '@test.local'
from unnest(array['aa', 'b1', 'b2', 'b3', 'b4', 'c1', 'c2']) k;
insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number) values
  ('00000000-0000-0000-0000-0000000090aa', 'admin', 'dtnadmin', 'Ada', 'Admin', 'CC', '900001'),
  ('00000000-0000-0000-0000-0000000090b1', 'athlete', 'dtnbea', 'Bea', 'Uno', 'TI', '900002'),
  ('00000000-0000-0000-0000-0000000090b2', 'athlete', 'dtneva', 'Eva', 'Dos', 'TI', '900003'),
  ('00000000-0000-0000-0000-0000000090b3', 'athlete', 'dtnines', 'Ines', 'Tres', 'TI', '900004'),
  ('00000000-0000-0000-0000-0000000090b4', 'athlete', 'dtnlia', 'Lia', 'Cuatro', 'TI', '900005'),
  ('00000000-0000-0000-0000-0000000090c1', 'coach', 'dtncarla', 'Carla', 'Coach', 'CC', '900006'),
  ('00000000-0000-0000-0000-0000000090c2', 'coach', 'dtndiego', 'Diego', 'Coach', 'CC', '900007');
update public.profiles set status = 'inactive', status_reason_kind = 'injury' where username = 'dtnines';

create function pg_temp.who(k text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000090' || k)::uuid;
$$;
-- "name: document, document" or "name: 1 16:00-18:00, … (was …)" of what waits, and nobody else's.
create function pg_temp.slots(p jsonb) returns text language sql as $$
  select coalesce(string_agg(format('%s %s-%s', s ->> 'weekday', s ->> 'startsAt', s ->> 'endsAt'), ', ' order by o), '-')
  from jsonb_array_elements(p) with ordinality as e (s, o);
$$;
create function pg_temp.waiting() returns text language sql security definer as $$
  select coalesce(string_agg(substr(p.username, 4) || ': ' || case n.kind
    when 'document_requested' then (select string_agg(d ->> 'name', ', ' order by o) from jsonb_array_elements(n.data -> 'documents') with ordinality as e (d, o))
    else pg_temp.slots(n.data -> 'slots') || ' was ' || pg_temp.slots(n.data -> 'was')
  end, '; ' order by p.username, n.kind), 'nobody')
  from public.notices n join public.profiles p on p.id = n.profile_id
  where n.push_status = 'pending' and p.username like 'dtn%';
$$;
-- The phone took what waits, some time ago.
create function pg_temp.send(p_ago interval default '1 hour') returns void language sql security definer as $$
  update public.notices set push_status = 'sent', created_at = now() - p_ago where push_status = 'pending';
$$;
create function pg_temp.request(p_name text) returns uuid language sql security definer as $$
  select id from public.requested_documents where name = p_name;
$$;
-- Saves the group with these slots, as the form does.
create temp table fx as
select (select id from public.disciplines where name = 'Gimnasia artística') as gym, null::uuid as team, null::uuid as other;
grant all on fx to public;
create function pg_temp.save(p_group uuid, p_slots text, p_name text default 'Nivel 2', p_coach uuid default pg_temp.who('c1'), p_levels smallint[] default '{2}')
returns jsonb language sql as $$
  select public.save_group(p_name, gym, p_coach, (
    select jsonb_agg(jsonb_build_object('weekday', split_part(s, ' ', 1)::int, 'starts_at', split_part(s, ' ', 2), 'ends_at', split_part(s, ' ', 3)))
    from unnest(string_to_array(p_slots, ', ')) s
  ), p_levels, false, p_group, '{}') from fx;
$$;

set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.who('aa'), 'role', 'authenticated')::text, true);

-- ---------------------------------------------------------------------------
-- Requested documents
-- ---------------------------------------------------------------------------

select is(public.save_requested_document(null, 'athlete', 'Certificado DTN') ->> 'status', 'saved', 'the admin asks the athletes for a document');
select is(pg_temp.waiting(), 'bea: Certificado DTN; eva: Certificado DTN; lia: Certificado DTN', 'the active athletes are told, and no coach');
select is((select count(*)::integer from public.notices), 0, 'an admin is not, nor reads the ones of the others');
reset role;
select is((select count(*)::integer from public.notices where push_status = 'pending' and push_after = now() + interval '5 minutes'),
  (select count(*)::integer from public.notices where kind = 'document_requested'), 'the phone waits five minutes');
select is(public.claim_notices(), '[]', 'so nothing goes out yet');
update public.notices set read_at = now(), push_after = now() + interval '1 minute';
set local role authenticated;

select is(public.save_requested_document(null, 'athlete', 'Foto DTN') ->> 'status', 'saved', 'a second one soon after');
select is(pg_temp.waiting(), 'bea: Certificado DTN, Foto DTN; eva: Certificado DTN, Foto DTN; lia: Certificado DTN, Foto DTN', 'goes in the same notice');
reset role;
select is((select count(*)::integer from public.notices where kind = 'document_requested' and (read_at is not null or push_after <> now() + interval '5 minutes')), 0,
  'which is new again, and waits from the last one');
set local role authenticated;

select public.save_requested_document(pg_temp.request('Foto DTN'), 'athlete', 'Foto carné DTN');
select matches(pg_temp.waiting(), '^bea: Certificado DTN, Foto carné DTN;', 'a corrected name is corrected in the notice');
select public.set_requested_document_active(pg_temp.request('Certificado DTN'), false);
select matches(pg_temp.waiting(), '^bea: Foto carné DTN;', 'one that is no longer asked leaves it');
select public.set_requested_document_active(pg_temp.request('Foto carné DTN'), false);
select is(pg_temp.waiting(), 'nobody', 'and with none left there is no notice');
select public.set_requested_document_active(pg_temp.request('Certificado DTN'), true);
select is(pg_temp.waiting(), 'bea: Certificado DTN; eva: Certificado DTN; lia: Certificado DTN', 'asked for again before anyone was told: told now');

reset role;
insert into public.documents (owner_id, request_id, path, mime_type, size_bytes)
values (pg_temp.who('b1'), pg_temp.request('Certificado DTN'), pg_temp.who('b1') || '/11111111-1111-4111-8111-111111111111.pdf', 'application/pdf', 10);
select is(pg_temp.waiting(), 'eva: Certificado DTN; lia: Certificado DTN', 'who delivers it meanwhile is not told');
select pg_temp.send();
set local role authenticated;

select public.save_requested_document(pg_temp.request('Certificado DTN'), 'athlete', 'Certificado médico DTN');
select is(pg_temp.waiting(), 'nobody', 'correcting the name tells nobody');
reset role;
select is((select string_agg(distinct data #>> '{documents,0,name}', ',') from public.notices where kind = 'document_requested'), 'Certificado médico DTN',
  'and the notice they already have says the right one');
set local role authenticated;
select public.set_requested_document_active(pg_temp.request('Certificado médico DTN'), false);
reset role;
select is((select count(*)::integer from public.notices where kind = 'document_requested'), 2, 'a notice that went out stays');
set local role authenticated;
select public.set_requested_document_active(pg_temp.request('Certificado médico DTN'), true);
select is(pg_temp.waiting(), 'nobody', 'stopped by mistake and asked for again the same day: nobody is told twice');
select public.set_requested_document_active(pg_temp.request('Certificado médico DTN'), false);
reset role;
update public.notices set created_at = now() - interval '2 days';
set local role authenticated;
select public.set_requested_document_active(pg_temp.request('Certificado médico DTN'), true);
select is(pg_temp.waiting(), 'eva: Certificado médico DTN; lia: Certificado médico DTN', 'asked for again another day: only who still owes it');
reset role;
select pg_temp.send();
update public.profiles set status = 'active', status_reason_kind = null where username = 'dtnines';
select is(pg_temp.waiting(), 'nobody', 'who comes back later is not told of old requests');
set local role authenticated;

select public.save_requested_document(null, 'coach', 'Hoja de vida DTN');
select is(pg_temp.waiting(), 'carla: Hoja de vida DTN; diego: Hoja de vida DTN', 'the list of the coaches tells only the coaches');

-- ---------------------------------------------------------------------------
-- Timetable of a group
-- ---------------------------------------------------------------------------

reset role;
delete from public.notices;
insert into public.enrollments (athlete_id, discipline_id, modality, level)
select pg_temp.who(k), gym, 'competitive', 2 from fx, unnest(array['b1', 'b2', 'b3', 'b4']) k;
update public.profiles set status = 'inactive', status_reason_kind = 'injury' where username = 'dtnines';
set local role authenticated;

update fx set team = (pg_temp.save(null, '1 16:00 18:00, 3 16:00 18:00') ->> 'id')::uuid;
select isnt(team, null, 'a new group') from fx;
select is(pg_temp.waiting(), 'nobody', 'is not a change of timetable');

reset role;
insert into public.athlete_group_memberships (athlete_id, group_id, from_date, to_date)
select pg_temp.who(m.k), team, public.bogota_date(now()) + m.starts, public.bogota_date(now()) + m.ends
from fx, (values ('b1', -30, null), ('b2', -30, -1), ('b3', -30, null), ('b4', 7, null)) m (k, starts, ends);
set local role authenticated;

select is(pg_temp.save(team, '1 16:00 18:00, 3 16:00 18:00', 'Nivel dos', pg_temp.who('c1'), '{2,3}') ->> 'status', 'saved', 'its name and levels change') from fx;
select is(pg_temp.waiting(), 'nobody', 'and nobody is told');
select is(pg_temp.save(team, '2 16:00 18:00, 4 16:00 18:00') ->> 'status', 'saved', 'its days change') from fx;
select is(pg_temp.waiting(),
  'bea: 2 16:00-18:00, 4 16:00-18:00 was 1 16:00-18:00, 3 16:00-18:00; '
  'carla: 2 16:00-18:00, 4 16:00-18:00 was 1 16:00-18:00, 3 16:00-18:00; '
  'lia: 2 16:00-18:00, 4 16:00-18:00 was 1 16:00-18:00, 3 16:00-18:00',
  'its coach, who is in it and who enters next week are told once; not who left nor who is inactive');
reset role;
select is((select data ->> 'groupName' from public.notices limit 1), 'Nivel 2', 'with the name of the group');
select is(public.claim_notices(), '[]', 'and the phone waits');
set local role authenticated;

select pg_temp.save(team, '2 16:00 17:30, 4 16:00 18:00') from fx;
select matches(pg_temp.waiting(), '^bea: 2 16:00-17:30, 4 16:00-18:00 was 1 16:00-18:00, 3 16:00-18:00; carla', 'another save soon after: one notice, from the timetable they knew');
select pg_temp.save(team, '1 16:00 18:00, 2 16:00 17:30') from fx;
select matches(pg_temp.waiting(), '^bea: 1 16:00-18:00, 2 16:00-17:30 was 1 16:00-18:00, 3 16:00-18:00; carla', 'also when one of the old days comes back');
select pg_temp.save(team, '1 16:00 18:00, 3 16:00 18:00') from fx;
select is(pg_temp.waiting(), 'nobody', 'and back to how it was, none');

select pg_temp.save(team, '1 16:00 18:00, 3 16:00 18:00, 5 16:00 18:00') from fx;
select matches(pg_temp.waiting(), '^bea: 1 16:00-18:00, 3 16:00-18:00, 5 16:00-18:00 was 1 16:00-18:00, 3 16:00-18:00; carla', 'one more day');
reset role;
select pg_temp.send();
set local role authenticated;
select pg_temp.save(team, '1 16:00 18:00, 3 16:00 18:00') from fx;
select matches(pg_temp.waiting(), '^bea: 1 16:00-18:00, 3 16:00-18:00 was 1 16:00-18:00, 3 16:00-18:00, 5 16:00-18:00; carla', 'one day less, once the first notice went out: another notice');
reset role;
select pg_temp.send();
set local role authenticated;

select pg_temp.save(team, '1 16:00 18:00, 3 16:00 18:00', 'Nivel 2', pg_temp.who('c2')) from fx;
select is(pg_temp.waiting(), 'nobody', 'another coach alone is not a change of timetable');
select pg_temp.save(team, '1 15:00 18:00, 3 16:00 18:00', 'Nivel 2', pg_temp.who('c1')) from fx;
select matches(pg_temp.waiting(), '^bea: [^;]+; carla: [^;]+; lia: [^;]+$', 'with the hours too, the coach of now is told');

-- Bea moves to another group before the phone is told.
update fx set other = (pg_temp.save(null, '6 09:00 11:00', 'Sábados') ->> 'id')::uuid;
select public.set_athlete_group(pg_temp.who('b1'), other) from fx;
reset role;
select public.settle_notices_without_push();
select matches(pg_temp.waiting(), '^carla: [^;]+; lia: [^;]+$', 'who leaves the group meanwhile is not told');

-- ---------------------------------------------------------------------------
-- Sending
-- ---------------------------------------------------------------------------

insert into public.push_subscriptions (profile_id, endpoint, p256dh, auth)
values (pg_temp.who('b4'), 'https://fcm.googleapis.com/fcm/send/dtn', 'p', 'a');
update public.notices set push_after = now() where push_status = 'pending';
create temp table claimed as select public.claim_notices() as list;
select is(jsonb_array_length(list) || ' ' || (list -> 0 ->> 'kind') || ' ' || (list -> 0 ->> 'role'), '1 group_timetable_changed athlete',
  'after the wait it goes to who has a phone') from claimed;
select is((select n.push_status::text from public.notices n join public.profiles p on p.id = n.profile_id where p.username = 'dtncarla' order by n.created_at desc, n.push_status desc limit 1),
  'no_device', 'and stays in the app for the others');
set local role authenticated;
select pg_temp.save(team, '1 14:00 18:00, 3 16:00 18:00') from fx;
select matches(pg_temp.waiting(), 'lia: 1 14:00-18:00, 3 16:00-18:00 was 1 15:00-18:00, 3 16:00-18:00', 'one that is on its way is not touched: another one');

reset role;
delete from public.athlete_group_memberships m using fx where m.group_id = fx.team;
delete from public.groups g using fx where g.id = fx.team;
select public.settle_notices_without_push();
select is(pg_temp.waiting(), 'nobody', 'the group is deleted: there is no timetable to tell');

-- ---------------------------------------------------------------------------
-- Who may write them
-- ---------------------------------------------------------------------------

select is_empty(
  $$select p.oid::regproc::text from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname in ('tell_requested_document', 'untell_requested_document', 'requested_documents_notify', 'documents_untell',
                        'schedules_notify', 'group_people_from', 'notice_settle_time', 'settle_notices_without_push')
      and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))$$,
  'nobody signed in can call them');
set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.who('b2'), 'role', 'authenticated')::text, true);
select is((select count(*)::integer from public.notices where profile_id <> pg_temp.who('b2')), 0, 'and each person reads only her own');

select * from finish();
rollback;
