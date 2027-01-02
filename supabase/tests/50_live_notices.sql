-- ADR-0039, log L108: the open app of a person gets a signal when her notices change. It says
-- nothing, only she can listen to it, nobody can send one, and it never undoes the change.
begin;
create extension if not exists pgtap with schema extensions;

select plan(15);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000149b1', 'live-athlete1@test.local'),
  ('00000000-0000-0000-0000-0000000149b2', 'live-athlete2@test.local');
insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number) values
  ('00000000-0000-0000-0000-0000000149b1', 'athlete', 'liveathlete1', 'Bea', 'Uno', 'TI', '1490001'),
  ('00000000-0000-0000-0000-0000000149b2', 'athlete', 'liveathlete2', 'Eva', 'Dos', 'TI', '1490002');

-- Signals of each one since the last look.
create temp table seen (id uuid);
create function pg_temp.signals() returns text language plpgsql as $$
declare v text;
begin
  with new as (
    select m.id, right(m.topic, 1) as person
    from realtime.messages m
    where m.topic like 'notices:00000000-0000-0000-0000-0000000149b%' and m.id not in (select s.id from seen s)
  ), kept as (insert into seen select id from new)
  select string_agg(person || 'x' || n, ' ' order by person) into v from (select person, count(*) n from new group by 1) c;
  return coalesce(v, 'none');
end;
$$;
create function pg_temp.be(p_id uuid, p_topic text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', p_id, 'role', 'authenticated')::text, true),
         set_config('realtime.topic', p_topic, true);
$$;

insert into public.notices (profile_id, kind, data, event_key) values
  ('00000000-0000-0000-0000-0000000149b1', 'payment_confirmed', '{"period": "2031-03-01"}', 'live:1'),
  ('00000000-0000-0000-0000-0000000149b1', 'payment_due', '{"periods": ["2031-04-01"]}', 'live:2'),
  ('00000000-0000-0000-0000-0000000149b2', 'payment_due', '{"periods": ["2031-04-01"]}', 'live:3');
select is(pg_temp.signals(), '1x2 2x1', 'each notice is a signal for who it is for');
select is(
  (select count(*)::integer from realtime.messages m
   where m.topic like 'notices:%149b%' and (not m.private or m.event <> 'changed' or m.payload - 'id' <> '{}')),
  0, 'private, and without a word of what happened');

update public.notices set push_status = 'sent', read_at = now() where event_key like 'live:%';
select is(pg_temp.signals(), 'none', 'sending it to the phone or reading it is no signal');
update public.notices set data = data where event_key = 'live:3';
select is(pg_temp.signals(), 'none', 'nor is writing the same');
update public.notices set data = '{"periods": ["2031-05-01"]}' where event_key = 'live:3';
select is(pg_temp.signals(), '2x1', 'correcting what it says is');
delete from public.notices where event_key = 'live:3';
select is(pg_temp.signals(), '2x1', 'and taking it away');

-- Who listens
set local role authenticated;
select pg_temp.be('00000000-0000-0000-0000-0000000149b1', 'notices:00000000-0000-0000-0000-0000000149b1');
select ok((select count(*) from realtime.messages) > 0, 'she listens to her channel');
select pg_temp.be('00000000-0000-0000-0000-0000000149b1', 'notices:00000000-0000-0000-0000-0000000149b2');
select is((select count(*)::integer from realtime.messages), 0, 'not to the one of somebody else');
select pg_temp.be('00000000-0000-0000-0000-0000000149b1', 'another');
select is((select count(*)::integer from realtime.messages), 0, 'nor to any other');
select throws_ok(
  $$insert into realtime.messages (topic, extension, event, private) values ('notices:00000000-0000-0000-0000-0000000149b1', 'broadcast', 'changed', true)$$,
  '42501', null, 'nobody signed in can send a signal');
set local role anon;
select pg_temp.be(null, 'notices:00000000-0000-0000-0000-0000000149b1');
select is((select count(*)::integer from realtime.messages), 0, 'without a session there is nothing to hear');
reset role;
update public.profiles set status = 'inactive', status_reason_kind = 'injury' where username = 'liveathlete1';
set local role authenticated;
select pg_temp.be('00000000-0000-0000-0000-0000000149b1', 'notices:00000000-0000-0000-0000-0000000149b1');
select is((select count(*)::integer from realtime.messages), 0, 'an account that is not active does not listen');
reset role;

select ok(not has_function_privilege('authenticated', 'public.notices_signal()', 'execute'), 'the trigger is not for calling');

-- It can fail, and the change stays.
create function pg_temp.no_room() returns trigger language plpgsql as $$ begin raise exception 'no partition for today'; end; $$;
create trigger no_room before insert on realtime.messages for each row execute function pg_temp.no_room();
select lives_ok(
  $$insert into public.notices (profile_id, kind, data, event_key) values ('00000000-0000-0000-0000-0000000149b2', 'payment_confirmed', '{}', 'live:4')$$,
  'without Realtime the notice is written all the same');
select is((select count(*)::integer from public.notices where event_key = 'live:4'), 1, 'and it is there');

select * from finish();
rollback;
