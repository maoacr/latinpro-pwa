-- ADR-0010, ADR-0012, ADR-0037, ADR-0038, ADR-0039: who is told of what, once; which notices are
-- sent; and that each person reads only her own.
begin;
create extension if not exists pgtap with schema extensions;

select plan(66);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000095aa', 'ntc-admin@test.local'),
  ('00000000-0000-0000-0000-0000000095ab', 'ntc-admin2@test.local'),
  ('00000000-0000-0000-0000-0000000095c1', 'ntc-coach@test.local'),
  ('00000000-0000-0000-0000-0000000095c2', 'ntc-coach2@test.local'),
  ('00000000-0000-0000-0000-0000000095b1', 'ntc-athlete1@test.local'),
  ('00000000-0000-0000-0000-0000000095b2', 'ntc-athlete2@test.local'),
  ('00000000-0000-0000-0000-0000000095b3', 'ntc-athlete3@test.local');
insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number) values
  ('00000000-0000-0000-0000-0000000095aa', 'admin', 'ntcadmin', 'Ada', 'Admin', 'CC', '950001'),
  ('00000000-0000-0000-0000-0000000095ab', 'admin', 'ntcadmin2', 'Alba', 'Admin', 'CC', '950002'),
  ('00000000-0000-0000-0000-0000000095c1', 'coach', 'ntccoach', 'Carla', 'Coach', 'CC', '950003'),
  ('00000000-0000-0000-0000-0000000095c2', 'coach', 'ntccoach2', 'Diego', 'Castro', 'CC', '950004'),
  ('00000000-0000-0000-0000-0000000095b1', 'athlete', 'ntcathlete1', 'Bea', 'Uno', 'TI', '950005'),
  ('00000000-0000-0000-0000-0000000095b2', 'athlete', 'ntcathlete2', 'Eva', 'Dos', 'TI', '950006'),
  ('00000000-0000-0000-0000-0000000095b3', 'athlete', 'ntcathlete3', 'Ines', 'Tres', 'TI', '950007');
update public.profiles set status = 'inactive', status_reason_kind = 'injury' where username = 'ntcathlete3';

create temp table fx as
select m.monday, date_trunc('month', m.monday)::date as month,
       (select id from public.disciplines where name = 'Gimnasia artística') as gym,
       '00000000-0000-0000-0000-000000009501'::uuid as team,
       '00000000-0000-0000-0000-0000000095aa'::uuid as ada,
       '00000000-0000-0000-0000-0000000095c1'::uuid as carla,
       '00000000-0000-0000-0000-0000000095c2'::uuid as diego,
       '00000000-0000-0000-0000-0000000095b1'::uuid as bea,
       '00000000-0000-0000-0000-0000000095b2'::uuid as eva,
       '00000000-0000-0000-0000-0000000095b3'::uuid as ines
from (select (date_trunc('week', date_trunc('month', public.bogota_now()) + interval '1 month 13 days'))::date as monday) m;
grant select on fx to public;

insert into public.weekly_hours (coach_id, weekday, starts_at, ends_at)
select coach, day, h.s, h.e from fx, unnest(array[carla, diego]) coach, generate_series(1, 7) day, (values (time '08:00', time '12:00'), ('14:00', '20:00')) h (s, e);
insert into public.groups (id, name, discipline_id, levels, recreational, coach_id)
select team, 'Nivel 2', gym, '{2}'::smallint[], false, diego from fx;
insert into public.schedules (group_id, weekday, starts_at, ends_at) select team, day, '16:00', '18:00' from fx, unnest(array[1, 3, 5]) day;
insert into public.enrollments (athlete_id, discipline_id, modality, level) select athlete, gym, 'competitive', 2 from fx, unnest(array[bea, ines]) athlete;
insert into public.athlete_group_memberships (athlete_id, group_id, from_date)
select athlete, team, public.bogota_date(now()) from fx, unnest(array[bea, ines]) athlete;
insert into public.personalized_credit_entries (athlete_id, period, kind, quantity)
select athlete, month, 'purchased'::public.credit_entry_kind, 9 from fx, unnest(array[bea, eva]) athlete;

-- "username kind" of everything written since the last look, in order.
create temp table seen (id uuid);
grant all on seen to public;
create function pg_temp.told() returns text language plpgsql security definer as $$
declare v text;
begin
  set constraints all immediate;
  select string_agg(substr(p.username, 4) || ' ' || n.kind, ', ' order by p.username, n.kind, n.event_key) into v
  from public.notices n join public.profiles p on p.id = n.profile_id
  where n.id not in (select s.id from seen s);
  insert into seen select n.id from public.notices n where n.id not in (select s.id from seen s);
  set constraints all deferred;
  return coalesce(v, 'nobody');
end;
$$;
create function pg_temp.last(p_user text, p_kind public.notice_kind) returns jsonb language sql security definer as $$
  select n.data from public.notices n join public.profiles p on p.id = n.profile_id
  where p.username = 'ntc' || p_user and n.kind = p_kind
  order by n.created_at desc, n.event_key desc limit 1;
$$;
create function pg_temp.be(p_id uuid) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', p_id, 'role', 'authenticated')::text, true);
$$;

select is(pg_temp.told(), 'nobody', 'nothing to tell yet');
set local role authenticated;
select pg_temp.be(ada) from fx;

-- ---------------------------------------------------------------------------
-- Group classes
-- ---------------------------------------------------------------------------

select is(public.save_hours_exception(null, 'closed', monday, monday + 6, null, null, 'Vacaciones') ->> 'status', 'confirm', 'closing asks first') from fx;
select is(pg_temp.told(), 'nobody', 'and tells nobody until it is confirmed');
select is(public.save_hours_exception(null, 'closed', monday, monday + 6, null, null, 'Vacaciones', false, '{}') ->> 'status', 'saved', 'confirmed') from fx;
select is(pg_temp.told(), 'athlete1 class_cancelled, coach2 class_cancelled',
  'one notice each for the whole closure: her coach and her active athletes');
select is(jsonb_array_length(pg_temp.last('athlete1', 'class_cancelled') -> 'classes'), 3, 'with the three classes');
select is(pg_temp.last('athlete1', 'class_cancelled') ->> 'reason', 'Vacaciones', 'and the reason');
select is(pg_temp.last('athlete1', 'class_cancelled') -> 'classes' -> 0,
  jsonb_build_object('groupName', 'Nivel 2', 'date', monday, 'startsAt', '16:00', 'endsAt', '18:00'), 'each one with its group and hours') from fx;
select is(public.delete_hours_exception((select id from public.hours_exceptions)) ->> 'status', 'saved', 'the closure is taken back');
select is(pg_temp.told(), 'athlete1 class_restored, coach2 class_restored', 'and they are told the classes are back');

select is(public.cancel_group_class(team, monday, '16:00', 'Mantenimiento', true) ->> 'status', 'saved', 'one class is cancelled') from fx;
select is(pg_temp.told(), 'athlete1 class_cancelled, coach2 class_cancelled', 'and told');
select is(public.schedule_makeup((select id from public.cancelled_group_classes), true) ->> 'status', 'saved', 'saving the same again');
select is(pg_temp.told(), 'nobody', 'tells nothing');
select is(public.schedule_makeup((select id from public.cancelled_group_classes), true, monday + 1, '16:00') ->> 'status', 'saved', 'its make-up gets a date') from fx;
select is(pg_temp.told(), 'athlete1 makeup_changed, coach2 makeup_changed', 'and they are told once');
select is(pg_temp.last('athlete1', 'makeup_changed') ->> 'state', to_char(monday + 1, 'YYYY-MM-DD') || 'T16:00', 'of the new date') from fx;
select is(public.schedule_makeup((select id from public.cancelled_group_classes), true, monday + 1, '16:00') ->> 'status', 'saved', 'the same date again') from fx;
select is(pg_temp.told(), 'nobody', 'tells nothing');
select is(public.schedule_makeup((select id from public.cancelled_group_classes), true, monday + 3, '15:00') ->> 'status', 'saved', 'another date') from fx;
select is(pg_temp.told(), 'athlete1 makeup_changed, coach2 makeup_changed', 'is told, and not that the old one was cancelled');
select is(public.schedule_makeup((select id from public.cancelled_group_classes), false) ->> 'status', 'saved', 'it is not made up after all');
select is(pg_temp.told(), 'athlete1 makeup_changed, coach2 makeup_changed', 'and told');

-- ---------------------------------------------------------------------------
-- Personalized classes
-- ---------------------------------------------------------------------------

create temp table k (id uuid);
insert into k select (public.book_personalized_class(carla, monday, '09:00', bea) #>> '{class,id}')::uuid from fx;
select is(pg_temp.told(), 'athlete1 personalized_booked, coach personalized_booked', 'the admin books: both are told');
select is(public.move_personalized_class(id, carla, monday, '10:00') ->> 'status', 'saved', 'moves it') from k, fx;
select is(pg_temp.told(), 'admin2 personalized_moved, athlete1 personalized_moved, coach personalized_moved', 'both are told, and the other admin (L109)');
select is(pg_temp.last('coach', 'personalized_moved') ->> 'wasStartsAt', '09:00', 'where it was');
select is(public.cancel_personalized_class(id, 'Se dañó una viga') ->> 'status', 'saved', 'cancels it') from k;
select is(pg_temp.told(), 'athlete1 personalized_cancelled, coach personalized_cancelled', 'both are told');

reset role;
delete from public.notices;
set local role authenticated;
select pg_temp.be(eva) from fx;
update k set id = (select (public.book_personalized_class(carla, monday + 1, '09:00') #>> '{class,id}')::uuid from fx);
select is(pg_temp.told(), 'coach personalized_booked', 'the athlete books: her coach is told, she is not');
select is(pg_temp.last('coach', 'personalized_booked') ->> 'athleteName', 'Eva Dos', 'whose class it is');
select is(public.move_personalized_class(id, diego, monday + 1, '09:00') ->> 'status', 'saved', 'she changes coach') from k, fx;
select is(pg_temp.told(), 'coach personalized_cancelled, coach2 personalized_booked', 'one loses the class and the other gets it');
select is(public.cancel_personalized_class(id) ->> 'status', 'saved', 'she cancels') from k;
select is(pg_temp.told(), 'coach2 personalized_cancelled', 'her coach is told');

-- ---------------------------------------------------------------------------
-- Payments. The clock is given to the job: a day of a month long past.
-- ---------------------------------------------------------------------------

reset role;
insert into public.packages (id, discipline_id, modality, level, name, classes_per_month, price_cop)
select '00000000-0000-0000-0000-000000009502', gym, 'competitive', 2, 'Paquete N2', 12, 100000 from fx;
insert into public.monthly_charges (id, athlete_id, period, kind, package_id, package_name, package_classes_per_month, package_price_cop, personalized_unit_price_cop, total_cop)
select ('00000000-0000-0000-0000-00000000951' || i)::uuid, athlete, '2031-03-01', 'plan', '00000000-0000-0000-0000-000000009502', 'Paquete N2', 12, 100000, 45000, 100000
from fx, unnest(array[bea, eva, ines]) with ordinality as a (athlete, i);
insert into public.payments (id, charge_id)
select ('00000000-0000-0000-0000-00000000952' || i)::uuid, ('00000000-0000-0000-0000-00000000951' || i)::uuid from generate_series(1, 3) i;
select pg_temp.told();

-- Runs the job at that moment, and dates what it wrote then.
create function pg_temp.remind(p_at text) returns integer language plpgsql as $$
declare v integer := public.queue_payment_reminders((p_at::timestamp) at time zone 'America/Bogota');
begin
  update public.notices set created_at = (right(event_key, 10) || ' 09:00-05')::timestamptz where kind = 'payment_due';
  return v;
end;
$$;
select is(pg_temp.remind('2031-03-05 09:00'), 0, 'the last day to pay, nobody is reminded');
select is(pg_temp.remind('2031-03-06 08:59'), 0, 'nor before the hour of the setting');
select is(pg_temp.remind('2031-03-06 09:00'), 2, 'day 6 at 9: the two active athletes who owe');
select is(pg_temp.remind('2031-03-06 09:01'), 0, 'running again writes nothing');
select is(pg_temp.last('athlete1', 'payment_due') -> 'periods', '["2031-03-01"]', 'with the month they owe');
select is(pg_temp.remind('2031-03-07 09:00'), 0, 'not the next day');
select is(pg_temp.remind('2031-03-08 09:00'), 2, 'every two days');
select pg_temp.told();

update public.payments set status = 'to_confirm', receipt_path = 'x', submitted_at = now() where id = '00000000-0000-0000-0000-000000009521';
select is(pg_temp.told(), 'admin receipt_received, admin2 receipt_received', 'a receipt arrives: the admins are told');
select is(pg_temp.remind('2031-03-10 09:00'), 1, 'and she is not reminded any more');
select pg_temp.told();
update public.payments set status = 'pending', rejection_reason = 'No se lee' where id = '00000000-0000-0000-0000-000000009521';
select is(pg_temp.told(), 'athlete1 payment_rejected', 'it is rejected: she is told');
update public.notices set created_at = '2031-03-11 15:00-05' where kind = 'payment_rejected';
select is(pg_temp.remind('2031-03-12 09:00'), 1, 'the reminders go on two days after that, not the next one');
select is(pg_temp.last('athlete1', 'payment_due') is not null and pg_temp.remind('2031-03-13 09:00') = 1, true, 'and then hers');
update public.payments set status = 'confirmed', confirmed_at = now() where id = '00000000-0000-0000-0000-000000009521';
select matches(pg_temp.told(), 'athlete1 payment_confirmed', 'confirmed: she is told');

-- The day of each month: a change from April on neither delays March nor brings it forward.
delete from public.notices where kind in ('payment_due', 'payment_rejected');
insert into public.payment_due_days (from_month, last_day) values ('2031-04-01', 10);
insert into public.monthly_charges (id, athlete_id, period, kind, package_id, package_name, package_classes_per_month, package_price_cop, personalized_unit_price_cop, total_cop)
select '00000000-0000-0000-0000-000000009514', bea, '2031-04-01', 'plan', '00000000-0000-0000-0000-000000009502', 'Paquete N2', 12, 100000, 45000, 100000 from fx;
insert into public.payments (id, charge_id) values ('00000000-0000-0000-0000-000000009524', '00000000-0000-0000-0000-000000009514');
select is(pg_temp.remind('2031-03-06 09:00'), 1, 'a month before the change: from day 6, as before');
select is(pg_temp.remind('2031-04-10 09:00'), 1, 'day 10 of a month due on day 10: only who still owes March');
select is(pg_temp.last('athlete1', 'payment_due'), null, 'not who can still pay in time');
select is(pg_temp.remind('2031-04-11 09:00'), 1, 'day 11: her too');
delete from public.payment_due_days;
select pg_temp.told();

-- ---------------------------------------------------------------------------
-- Class reminders
-- ---------------------------------------------------------------------------

update k set id = null;
insert into public.personalized_classes (athlete_id, coach_id, class_date, starts_at, ends_at, created_by)
select eva, carla, monday + 2, '16:00', '17:00', null from fx;
select pg_temp.told();
create function pg_temp.remind_classes(p_hour time) returns integer language sql as $$
  select public.queue_class_reminders((monday + 2 + p_hour) at time zone 'America/Bogota') from fx;
$$;
select is(pg_temp.remind_classes('14:59'), 0, 'more than an hour before, nothing');
select is(pg_temp.remind_classes('15:00'), 2, 'an hour before: the group class and the personalized one');
select is(pg_temp.told(), 'athlete1 class_reminder, athlete2 class_reminder', 'to the active athletes');
select is(pg_temp.remind_classes('15:01'), 0, 'only once');

-- ---------------------------------------------------------------------------
-- Sending
-- ---------------------------------------------------------------------------

insert into public.push_subscriptions (profile_id, endpoint, p256dh, auth)
select bea, 'https://fcm.googleapis.com/fcm/send/ntc' || i, 'p', 'a' from fx, generate_series(1, 2) i;
delete from public.notices where kind <> 'class_reminder';
insert into public.cancelled_group_classes (group_id, class_date, starts_at, ends_at, reason, makeup)
select team, monday + 2, '16:00', '18:00', 'Lluvia', false from fx;
create temp table claimed as select public.claim_notices() as list;
select is(jsonb_array_length(list), 1, 'only who has a device is handed over') from claimed;
select is(list -> 0 ->> 'kind' || ' ' || jsonb_array_length(list -> 0 -> 'devices'), 'class_cancelled 2',
  'the cancellation, for her two devices; the reminder of that class is gone') from claimed;
select is((select string_agg(p.username || ' ' || n.push_status, ', ' order by p.username) from public.notices n join public.profiles p on p.id = n.profile_id where n.push_status <> 'sending'),
  'ntcathlete2 no_device, ntccoach2 no_device', 'the others have no device');
select is(public.claim_notices(), '[]', 'another run gets nothing');
select public.settle_notices(jsonb_build_array(jsonb_build_object('id', list -> 0 ->> 'id', 'outcome', 'sent')), array[(list -> 0 -> 'devices' -> 0 ->> 'id')::uuid]) from claimed;
select is((select push_status::text from public.notices n, claimed where n.id = (list -> 0 ->> 'id')::uuid)
  || ' ' || (select count(*) from public.push_subscriptions), 'sent 1', 'sent, and the dead device is forgotten');

-- ---------------------------------------------------------------------------
-- Who reads what
-- ---------------------------------------------------------------------------

select results_eq(
  $$select p.oid::regproc::text from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname in ('claim_notices', 'settle_notices', 'connect_notice_sender', 'run_notices', 'notify_person', 'queue_class_reminders', 'queue_payment_reminders', 'settle_notices_without_push')
      and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))$$,
  array[]::text[], 'nobody signed in can write or send notices');
set local role authenticated;
select pg_temp.be(bea) from fx;
select is((select count(*)::integer from public.notices where profile_id <> bea) || ' ' || (select count(*) > 0 from public.notices), '0 true', 'she reads only her own') from fx;
select throws_ok('select * from public.push_subscriptions', '42501', null, 'and no device');
select throws_ok($$select public.sent_reminders('payment_due')$$, '42501', null, 'nor the history of the admin');
select pg_temp.be(ada) from fx;
select is((select count(*)::integer from public.notices where profile_id = bea), 0, 'an admin does not read the notices of an athlete') from fx;

select * from finish();
rollback;
