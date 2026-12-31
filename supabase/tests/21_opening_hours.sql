-- ADR-0038, L74, L75: hours of the academy and of each coach, closures, the group classes
-- they cancel and their make-ups, and the month in which a make-up counts.
begin;
create extension if not exists pgtap with schema extensions;

select plan(74);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000081aa', 'hrs-admin@test.local'),
  ('00000000-0000-0000-0000-0000000081c1', 'hrs-coach@test.local'),
  ('00000000-0000-0000-0000-0000000081c2', 'hrs-coach2@test.local'),
  ('00000000-0000-0000-0000-0000000081b1', 'hrs-athlete@test.local');
insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number) values
  ('00000000-0000-0000-0000-0000000081aa', 'admin', 'hrsadmin', 'Ada', 'Admin', 'CC', '810001'),
  ('00000000-0000-0000-0000-0000000081c1', 'coach', 'hrscoach', 'Carla', 'Coach', 'CC', '810002'),
  ('00000000-0000-0000-0000-0000000081c2', 'coach', 'hrscoach2', 'Diego', 'Castro', 'CC', '810003'),
  ('00000000-0000-0000-0000-0000000081b1', 'athlete', 'hrsathlete', 'Bea', 'Uno', 'TI', '810004');

-- monday: the first one at least a week away. All dates of the test hang from it.
create temp table fx as
select
  public.bogota_date(now()) as today,
  (date_trunc('week', public.bogota_date(now()) + 14))::date as monday,
  '00000000-0000-0000-0000-0000000081c1'::uuid as coach,
  '00000000-0000-0000-0000-0000000081b1'::uuid as bea,
  '00000000-0000-0000-0000-000000008101'::uuid as team;
grant select on fx to public;

insert into public.groups (id, name, discipline_id, modality, level, coach_id)
select team, 'Nivel 2 tarde', d.id, 'competitive', 2, coach from fx, public.disciplines d where d.name = 'Gimnasia artística';
insert into public.schedules (group_id, weekday, starts_at, ends_at, created_at)
select team, day, '16:00', '18:00', now() - interval '60 days' from fx, (values (1), (3)) d (day);
insert into public.enrollments (athlete_id, discipline_id, modality, level)
select bea, d.id, 'competitive', 2 from fx, public.disciplines d where d.name = 'Gimnasia artística';
insert into public.athlete_group_memberships (athlete_id, group_id, from_date) select bea, team, today - 60 from fx;

create function pg_temp.hours(p_coach uuid, p_date date) returns text language sql security definer as $$
  select coalesce(string_agg(to_char(lower(r), 'HH24:MI') || '-' || to_char(upper(r), 'HH24:MI'), ' ' order by r), '')
  from unnest(public.day_hours(p_coach, p_date)) r;
$$;
-- Classes of the group from monday on for 21 days: "date start>counts_on".
create function pg_temp.classes() returns text language sql security definer as $$
  select coalesce(string_agg((c.class_date - monday) || ' ' || to_char(c.starts_at, 'HH24:MI')
    || case when c.counts_on <> c.class_date then '>' || (c.counts_on - monday) else '' end, ', ' order by c.class_date, c.starts_at), '')
  from fx, public.attendance_classes(monday, monday + 9) c where c.group_id = team;
$$;

-- ---------------------------------------------------------------------------
-- Schema, grants and seeds
-- ---------------------------------------------------------------------------

select ok(relrowsecurity, relname || ' has RLS') from pg_class
where oid in ('public.weekly_hours'::regclass, 'public.hours_exceptions'::regclass, 'public.cancelled_group_classes'::regclass)
order by relname;
select ok(
  not has_table_privilege('authenticated', t, 'insert') and not has_table_privilege('authenticated', t, 'update')
  and not has_table_privilege('authenticated', t, 'delete') and not has_table_privilege('anon', t, 'select'),
  t || ' is written only by its functions'
) from unnest(array['public.weekly_hours', 'public.hours_exceptions', 'public.cancelled_group_classes']) t;
select ok(not has_function_privilege('anon', f, 'execute') and has_function_privilege('authenticated', f, 'execute'), f || ': signed-in only')
from unnest(array[
  'public.save_weekly_hours(uuid, jsonb, uuid[])',
  'public.save_hours_exception(uuid, public.hours_exception_kind, date, date, time, time, text, boolean, uuid[])',
  'public.delete_hours_exception(uuid, uuid[])',
  'public.cancel_group_class(uuid, date, time, text, boolean)',
  'public.schedule_makeup(uuid, boolean, date, time, uuid[])',
  'public.group_class_changes(date)', 'public.my_group_classes(date, date)'
]) f;
select ok(not has_function_privilege('authenticated', f, 'execute'), f || ' is internal')
from unnest(array[
  'public.day_hours(uuid, date)', 'public.agenda_misfits()', 'public.settle_misfits(uuid[], uuid[], text)',
  'public.attendance_classes(date, date)', 'public.academy_cancels_class(uuid, text)'
]) f;
select is(
  (select count(distinct weekday) || ' ' || count(*) from public.weekly_hours where coach_id is null), '7 14',
  'the academy starts open every day, morning and afternoon'
);
select is(pg_temp.hours(null, monday), '08:00-12:00 14:00-20:00', 'from 8 to 12 and from 14 to 20') from fx;
select is(pg_temp.hours(coach, monday), '08:00-12:00 14:00-20:00', 'a coach has the ones of the academy until the admin says otherwise') from fx;

-- ---------------------------------------------------------------------------
-- Only the admin writes
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000081b1","role":"authenticated"}';
select throws_ok($$select public.save_weekly_hours(null, '[{"weekday":1,"starts_at":"08:00","ends_at":"09:00"}]')$$, '42501', null, 'an athlete cannot change the hours');
select throws_ok($$select public.save_hours_exception(null, 'closed', monday, monday, p_reason => 'x') from fx$$, '42501', null, 'nor close a day');
select throws_ok($$select public.cancel_group_class(team, monday, '16:00', 'x', true) from fx$$, '42501', null, 'nor cancel a class');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000081c1","role":"authenticated"}';
select throws_ok($$select public.save_weekly_hours(coach, '[]') from fx$$, '42501', null, 'a coach cannot change her own hours');
select throws_ok($$select public.schedule_makeup(gen_random_uuid(), false)$$, '42501', null, 'nor a make-up');
select throws_ok($$select public.my_group_classes(today, today) from fx$$, '42501', null, 'my_group_classes is of the athlete');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000081aa","role":"authenticated"}';

-- ---------------------------------------------------------------------------
-- Weekly hours
-- ---------------------------------------------------------------------------

select is(
  public.save_weekly_hours(coach, '[{"weekday":1,"starts_at":"14:00","ends_at":"17:00"},{"weekday":6,"starts_at":"08:00","ends_at":"12:00"}]') ->> 'status',
  'saved', 'the admin sets the hours of a coach'
) from fx;
select is(pg_temp.hours(coach, monday), '14:00-17:00', 'they apply on their weekday') from fx;
select is(pg_temp.hours(coach, monday + 1), '', 'and only then') from fx;
select throws_ok($$select public.save_weekly_hours(null, '[]')$$, '23514', null, 'the academy cannot be left without hours');
select throws_ok(
  $$select public.save_weekly_hours(null, '[{"weekday":1,"starts_at":"08:00","ends_at":"12:00"},{"weekday":1,"starts_at":"11:00","ends_at":"13:00"}]')$$,
  '23514', null, 'ranges of a day cannot overlap'
);
select throws_ok($$select public.save_weekly_hours(null, '[{"weekday":1,"starts_at":"12:00","ends_at":"08:00"}]')$$, '23514', null, 'nor end before they start');
select throws_ok($$select public.save_weekly_hours(bea, '[]') from fx$$, '23514', null, 'hours are of a coach');

create temp table short_week as
select jsonb_agg(jsonb_build_object('weekday', d, 'starts_at', '08:00', 'ends_at', '17:00')) as hours from generate_series(1, 6) d;
select results_eq(
  $$select r ->> 'status', jsonb_array_length(r -> 'groups'), r #>> '{groups,0,name}', (r #>> '{groups,0,weekday}')::integer
    from (select public.save_weekly_hours(null, hours) as r from short_week) x$$,
  $$values ('confirm', 2, 'Nivel 2 tarde', 1)$$, 'closing earlier asks first, with the groups left outside'
);
select is(pg_temp.hours(null, monday), '08:00-12:00 14:00-20:00', 'and nothing changed') from fx;
select is(public.save_weekly_hours(null, hours, '{}') ->> 'status', 'saved', 'confirmed, it is saved') from short_week;
select is(pg_temp.hours(null, monday), '08:00-17:00', 'with the new hours') from fx;
select is(pg_temp.classes(), '0 16:00, 2 16:00, 7 16:00, 9 16:00', 'the group left outside still trains');
select is(
  public.save_group('Nivel 2', (select id from public.disciplines where name = 'Gimnasia artística'), 'competitive', coach,
    '[{"weekday":1,"starts_at":"16:00","ends_at":"18:00"},{"weekday":3,"starts_at":"16:00","ends_at":"18:00"}]', 2::smallint, team) ->> 'status',
  'saved', 'and can be edited without moving it'
) from fx;
select is(
  public.save_group('Nivel 2', (select id from public.disciplines where name = 'Gimnasia artística'), 'competitive', coach,
    '[{"weekday":1,"starts_at":"16:00","ends_at":"18:00"},{"weekday":5,"starts_at":"16:30","ends_at":"18:00"},{"weekday":7,"starts_at":"08:00","ends_at":"09:00"}]', 2::smallint, team),
  '{"status": "outside_hours", "weekdays": [5, 7]}'::jsonb, 'but a new day must fit in the hours'
) from fx;
select is(
  public.save_weekly_hours(null, (select jsonb_agg(jsonb_build_object('weekday', d, 'starts_at', s, 'ends_at', e))
    from generate_series(1, 7) d, (values ('08:00', '12:00'), ('14:00', '20:00')) h (s, e))) ->> 'status',
  'saved', 'opening more asks nothing'
);

-- ---------------------------------------------------------------------------
-- Closures
-- ---------------------------------------------------------------------------

select throws_ok($$select public.save_hours_exception(null, 'closed', today - 1, today, p_reason => 'x') from fx$$, '23514', null, 'not in the past');
select throws_ok($$select public.save_hours_exception(null, 'closed', monday, monday) from fx$$, '23514', null, 'a closure needs a reason');
select results_eq(
  $$select r ->> 'status', r #>> '{groupClasses,0,name}', (r #>> '{groupClasses,0,count}')::integer, jsonb_array_length(r -> 'classes')
    from (select public.save_hours_exception(null, 'closed', monday, monday + 2, p_reason => ' Festivo ') as r from fx) x$$,
  $$values ('confirm', 'Nivel 2', 2, 0)$$, 'closing asks first, with how many classes each group loses'
);
select is(
  public.save_hours_exception(null, 'closed', monday, monday + 2, p_reason => 'Festivo', p_confirmed => '{}') ->> 'status',
  'confirm', 'and whether they are made up'
) from fx;
select is(pg_temp.classes(), '0 16:00, 2 16:00, 7 16:00, 9 16:00', 'nothing changed yet');
select is(
  public.save_hours_exception(null, 'closed', monday, monday + 2, p_reason => ' Festivo ', p_makeup => true, p_confirmed => '{}') ->> 'status',
  'saved', 'confirmed, the academy closes'
) from fx;
select is(pg_temp.hours(null, monday), '', 'there are no hours') from fx;
select is(pg_temp.classes(), '7 16:00, 9 16:00', 'nor classes in those days');
select is(
  public.save_hours_exception(null, 'closed', monday + 9, monday + 9, '08:00', '16:30', 'Medio día', false, '{}') ->> 'status',
  'saved', 'some hours of a day can be closed'
) from fx;
select is(pg_temp.hours(null, monday + 9), '16:30-20:00', 'the rest stay open') from fx;
select is(pg_temp.classes(), '7 16:00', 'a class that loses part of its time does not happen');
select results_eq(
  $$select (c ->> 'date')::date - monday, c ->> 'reason', (c ->> 'makeup')::boolean, c ->> 'makeupDate'
    from fx, jsonb_array_elements(public.group_class_changes(monday)) c$$,
  $$values (0, 'Festivo', true, null), (2, 'Festivo', true, null), (9, 'Medio día', false, null)$$,
  'the cancelled classes are listed, with the ones to make up'
);

-- ---------------------------------------------------------------------------
-- Make-ups
-- ---------------------------------------------------------------------------

create function pg_temp.change(p_day integer) returns uuid language sql as $$
  select (c ->> 'id')::uuid from fx, jsonb_array_elements(public.group_class_changes(monday)) c where (c ->> 'date')::date = monday + p_day;
$$;
select is(public.schedule_makeup(pg_temp.change(0), true, monday + 1, '10:00') ->> 'status', 'closed', 'not in a closed day') from fx;
select is(public.schedule_makeup(pg_temp.change(0), true, monday + 5, '19:00') ->> 'status', 'closed', 'nor past the closing time') from fx;
select is(public.schedule_makeup(pg_temp.change(0), true, monday + 7, '17:00') ->> 'status', 'group_busy', 'nor over another class of the group') from fx;
select is(public.schedule_makeup(pg_temp.change(0), true, today - 1, '10:00') ->> 'status', 'past', 'nor in the past') from fx;
select is(public.schedule_makeup(pg_temp.change(0), true, monday + 5, '10:00') ->> 'status', 'saved', 'the admin sets the make-up') from fx;
select is(pg_temp.classes(), '5 10:00>0, 7 16:00', 'it is a class of the group that counts where the original was');
select is(
  public.save_hours_exception(null, 'closed', monday + 5, monday + 5, p_reason => 'Daño', p_makeup => true, p_confirmed => '{}') ->> 'status',
  'saved', 'closing the day of a make-up'
) from fx;
select is(
  (select (c ->> 'makeup') || coalesce(c ->> 'makeupDate', ' sin fecha') from fx, jsonb_array_elements(public.group_class_changes(monday)) c where c ->> 'id' = pg_temp.change(0)::text),
  'true sin fecha', 'leaves it to be scheduled again'
);
select is(public.schedule_makeup(pg_temp.change(2), false) ->> 'status', 'saved', 'the admin can give a make-up up');
select is(public.cancel_group_class(team, monday + 7, '16:00', 'Entrenadora enferma', true) ->> 'status', 'saved', 'one class can be cancelled alone') from fx;
select is(public.cancel_group_class(team, monday + 7, '16:00', 'Otra vez', true) ->> 'status', 'not_found', 'once') from fx;
select is(pg_temp.classes(), '', 'no classes left in those days');
select is(
  public.delete_hours_exception((select id from public.hours_exceptions where reason = 'Festivo')) ->> 'status', 'saved', 'a closure can be taken back'
);
select is(pg_temp.classes(), '0 16:00, 2 16:00', 'and its classes return to their hour');

-- ---------------------------------------------------------------------------
-- What the others read, and the month of a make-up
-- ---------------------------------------------------------------------------

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000081b1","role":"authenticated"}';
select is(
  (select string_agg((c ->> 'date')::date - monday || ' ' || (c ->> 'startsAt'), ', ') from fx, jsonb_array_elements(public.my_group_classes(monday, monday + 9)) c),
  '0 16:00, 2 16:00', 'the athlete reads the classes that do happen'
);
select is((select count(*)::integer from fx, jsonb_array_elements(public.group_class_changes(monday)) c), 2, 'and what changed in her groups');
select is((select count(*)::integer from public.weekly_hours where coach_id is not null), 0, 'not the hours of the coaches');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000081c2","role":"authenticated"}';
select is(public.group_class_changes(monday), '[]'::jsonb, 'a coach reads only the changes of her groups') from fx;

-- A class of last month made up today: marked today, it counts last month.
reset role;
insert into public.cancelled_group_classes (group_id, class_date, starts_at, ends_at, reason, makeup, makeup_date, makeup_starts_at, makeup_ends_at)
select team, (date_trunc('month', today) - interval '1 day')::date, '09:00', '10:00', 'Lluvia', true, today, '09:00', '10:00' from fx;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000081c1","role":"authenticated"}';
select is(
  public.save_attendance(team, today, '09:00', jsonb_build_array(jsonb_build_object(
    'id', gen_random_uuid(), 'athlete_id', bea, 'status', 'present', 'marked_at', now())), now()) #>> '{0,outcome}',
  'applied', 'the coach marks a make-up like any class'
) from fx;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000081b1","role":"authenticated"}';
select is(
  (public.my_class_usage(today) ->> 'takenClasses') || ' ' || (public.my_class_usage((date_trunc('month', today) - interval '1 day')::date) ->> 'takenClasses'),
  '0 1', 'it uses a class of the month of the original, not of this one'
) from fx;

select * from finish();
rollback;
