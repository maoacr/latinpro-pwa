-- Attendance (ADR-0013, ADR-0027, ADR-0036): the coach of the group or an admin marks and
-- corrects a class, marks can be sent late or twice, the last one wins, every one is
-- audited, and a coach only reaches her own groups.
begin;
create extension if not exists pgtap with schema extensions;

select plan(59);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000070aa', 'att-admin@test.local'),
  ('00000000-0000-0000-0000-0000000070c1', 'att-coach@test.local'),
  ('00000000-0000-0000-0000-0000000070c2', 'att-other-coach@test.local'),
  ('00000000-0000-0000-0000-0000000070b1', 'att-athlete-1@test.local'),
  ('00000000-0000-0000-0000-0000000070b2', 'att-athlete-2@test.local'),
  ('00000000-0000-0000-0000-0000000070b3', 'att-athlete-3@test.local'),
  ('00000000-0000-0000-0000-0000000070b4', 'att-athlete-4@test.local');

insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number) values
  ('00000000-0000-0000-0000-0000000070aa', 'admin', 'attadmin', 'Ada', 'Admin', 'CC', '700001'),
  ('00000000-0000-0000-0000-0000000070c1', 'coach', 'attcoach', 'Carla', 'Coach', 'CC', '700002'),
  ('00000000-0000-0000-0000-0000000070c2', 'coach', 'attcoach2', 'Diego', 'Castro', 'CC', '700003'),
  ('00000000-0000-0000-0000-0000000070b1', 'athlete', 'attathlete1', 'Bea', 'Uno', 'TI', '700004'),
  ('00000000-0000-0000-0000-0000000070b2', 'athlete', 'attathlete2', 'Eva', 'Dos', 'TI', '700005'),
  ('00000000-0000-0000-0000-0000000070b3', 'athlete', 'attathlete3', 'Fer', 'Tres', 'TI', '700006'),
  ('00000000-0000-0000-0000-0000000070b4', 'athlete', 'attathlete4', 'Gil', 'Cuatro', 'TI', '700007');

create temp table fx as
select
  public.bogota_date(now()) as today,
  '00000000-0000-0000-0000-000000007001'::uuid as own,
  '00000000-0000-0000-0000-000000007002'::uuid as other,
  '00000000-0000-0000-0000-0000000070b1'::uuid as bea,
  '00000000-0000-0000-0000-0000000070b2'::uuid as eva,
  '00000000-0000-0000-0000-0000000070b3'::uuid as fer,
  '00000000-0000-0000-0000-0000000070b4'::uuid as gil,
  '00000000-0000-0000-0000-0000000070c1'::uuid as coach;
grant select on fx to public;

insert into public.groups (id, name, discipline_id, modality, level, coach_id)
select '00000000-0000-0000-0000-000000007001'::uuid, 'Nivel 2 tarde', d.id, 'competitive'::public.modality, 2,
       '00000000-0000-0000-0000-0000000070c1'::uuid
from public.disciplines d where d.name = 'Gimnasia artística'
union all
select '00000000-0000-0000-0000-000000007002'::uuid, 'Porras', d.id, 'recreational'::public.modality, null, '00000000-0000-0000-0000-0000000070c2'::uuid
from public.disciplines d where d.name = 'Porras';

-- Both groups train every day; the slots exist since 40 days ago.
insert into public.schedules (group_id, weekday, starts_at, ends_at, created_at)
select g.id, day, '16:00', '18:00', now() - interval '40 days'
from public.groups g cross join generate_series(1, 7) as day
where g.id in ('00000000-0000-0000-0000-000000007001', '00000000-0000-0000-0000-000000007002');

-- Bea and Eva are in the group; Fer left it three days ago; Gil never was.
insert into public.athlete_group_memberships (athlete_id, group_id, from_date, to_date)
select bea, own, today - 40, null::date from fx
union all select eva, own, today - 40, null from fx
union all select fer, own, today - 40, today - 3 from fx
union all select gil, other, today - 40, null from fx;

-- One mark, made some time ago by the clock of the device.
create function pg_temp.mark(p_id integer, p_athlete uuid, p_status text, p_ago interval default '0')
returns jsonb language sql as $$
  select jsonb_build_object(
    'id', ('00000000-0000-0000-0000-' || lpad(p_id::text, 12, '0'))::uuid,
    'athlete_id', p_athlete, 'status', p_status, 'marked_at', now() - p_ago);
$$;
-- "outcome reason status markedBy" of the first result.
create function pg_temp.first(p_result jsonb)
returns text language sql as $$
  select concat_ws(' ', r ->> 'outcome', r ->> 'reason', r ->> 'status', r ->> 'markedBy') from (select p_result -> 0 as r) x;
$$;
-- The class of the coach's group on a date, in the board of whoever asks.
create function pg_temp.class_on(p_date date)
returns jsonb language sql as $$
  select c from jsonb_array_elements(public.attendance_board(p_date, p_date)) c
  where c ->> 'groupId' = '00000000-0000-0000-0000-000000007001';
$$;

-- ---------------------------------------------------------------------------
-- Schema and grants
-- ---------------------------------------------------------------------------

select ok((select relrowsecurity from pg_class where oid = 'public.attendance'::regclass), 'attendance has RLS');
select ok(not has_table_privilege('authenticated', 'public.attendance', 'insert'), 'nobody inserts directly');
select ok(not has_table_privilege('authenticated', 'public.attendance', 'update'), 'nobody updates directly');
select ok(not has_table_privilege('authenticated', 'public.attendance', 'delete'), 'nobody deletes directly');
select ok(not has_table_privilege('anon', 'public.attendance', 'select'), 'anon reads nothing');
select ok(not has_function_privilege('anon', 'public.save_attendance(uuid, date, time, jsonb, timestamptz)', 'execute'), 'anon cannot mark');
select ok(not has_function_privilege('anon', 'public.attendance_board(date, date)', 'execute'), 'anon cannot read the board');
select ok(not has_function_privilege('anon', 'public.attendance_log(uuid, date, time)', 'execute'), 'anon cannot read the log');
select ok(not has_function_privilege('anon', 'public.athlete_attendance(uuid, date)', 'execute'), 'anon cannot read an athlete');
select ok(not has_function_privilege('authenticated', 'public.attendance_classes(date, date)', 'execute'), 'the class list is internal');

-- ---------------------------------------------------------------------------
-- The coach marks a class of her group
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000070c1","role":"authenticated"}';

select is(
  pg_temp.first(public.save_attendance(own, today, '16:00', jsonb_build_array(pg_temp.mark(1, bea, 'present')), now())),
  'applied present Carla Coach', 'she marks who came'
) from fx;
select is(
  pg_temp.first(public.save_attendance(own, today, '16:00', jsonb_build_array(pg_temp.mark(1, bea, 'present')), now())),
  'applied present Carla Coach', 'sending the same mark again answers the same'
) from fx;
select is((select count(*)::integer from public.attendance), 1, 'and keeps one row');
select is(
  pg_temp.first(public.save_attendance(own, today, '16:00', jsonb_build_array(pg_temp.mark(2, bea, 'absent')), now())),
  'applied absent Carla Coach', 'she corrects it'
) from fx;
select is(
  jsonb_array_length(public.save_attendance(own, today, '16:00',
    jsonb_build_array(pg_temp.mark(3, bea, 'present'), pg_temp.mark(4, eva, 'absent')), now())),
  2, 'several athletes at once'
) from fx;

-- ---------------------------------------------------------------------------
-- What she cannot do
-- ---------------------------------------------------------------------------

select throws_ok(
  $$select public.save_attendance(other, today, '16:00', jsonb_build_array(pg_temp.mark(10, gil, 'present')), now()) from fx$$,
  '42501', null, 'a class of another coach'
);
select throws_ok(
  $$select public.save_attendance(own, today + 1, '16:00', jsonb_build_array(pg_temp.mark(11, bea, 'present')), now()) from fx$$,
  '23514', null, 'a class of tomorrow'
);
select throws_ok(
  $$select public.save_attendance(own, today, '09:00', jsonb_build_array(pg_temp.mark(12, bea, 'present')), now()) from fx$$,
  'P0002', null, 'a class that is not in the schedule'
);
select throws_ok($$select public.save_attendance(own, today, '16:00', '[]', now()) from fx$$, '23514', null, 'no marks');
select throws_ok(
  $$select public.save_attendance(own, today, '16:00', '[{"id":"00000000-0000-0000-0000-000000000013"}]', now()) from fx$$,
  '23514', null, 'an incomplete mark'
);
select is(
  pg_temp.first(public.save_attendance(own, today, '16:00', jsonb_build_array(pg_temp.mark(14, gil, 'present')), now())),
  'rejected not_in_group', 'an athlete who was never in the group'
) from fx;
select is(
  pg_temp.first(public.save_attendance(own, today, '16:00', jsonb_build_array(pg_temp.mark(15, fer, 'present')), now())),
  'rejected not_in_group', 'an athlete who already left'
) from fx;
select is(
  pg_temp.first(public.save_attendance(own, today - 3, '16:00', jsonb_build_array(pg_temp.mark(16, fer, 'present')), now())),
  'applied present Carla Coach', 'but the class of her last day counts'
) from fx;

-- ---------------------------------------------------------------------------
-- Days a coach has: 7, the day of the class included
-- ---------------------------------------------------------------------------

select is(
  pg_temp.first(public.save_attendance(own, today - 6, '16:00', jsonb_build_array(pg_temp.mark(20, bea, 'present')), now())),
  'applied present Carla Coach', 'the seventh day is on time'
) from fx;
select is(
  pg_temp.first(public.save_attendance(own, today - 7, '16:00', jsonb_build_array(pg_temp.mark(21, bea, 'present')), now())),
  'rejected out_of_window', 'the eighth is late'
) from fx;
select is(
  pg_temp.first(public.save_attendance(own, today - 7, '16:00', jsonb_build_array(pg_temp.mark(22, bea, 'present', '3 days')), now())),
  'applied present Carla Coach', 'a mark made on time without signal counts when it arrives'
) from fx;
select is(
  pg_temp.first(public.save_attendance(own, today, '16:00', jsonb_build_array(pg_temp.mark(23, eva, 'present', '2 days')), now())),
  'rejected out_of_window absent Carla Coach', 'a mark made before the day of the class does not'
) from fx;

-- ---------------------------------------------------------------------------
-- The last mark wins, also when it arrives late or the clock is wrong
-- ---------------------------------------------------------------------------

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000070aa","role":"authenticated"}';
select is(
  pg_temp.first(public.save_attendance(own, today - 1, '16:00', jsonb_build_array(pg_temp.mark(30, bea, 'absent', '1 minute')), now())),
  'applied absent Ada Admin', 'the admin marks too'
) from fx;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000070c1","role":"authenticated"}';
select is(
  pg_temp.first(public.save_attendance(own, today - 1, '16:00', jsonb_build_array(pg_temp.mark(31, bea, 'present', '2 minutes')), now())),
  'superseded absent Ada Admin', 'an older mark that arrives later does not replace it, and says who wins'
) from fx;
select is(
  pg_temp.first(public.save_attendance(own, today - 1, '16:00',
    jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'athlete_id', bea, 'status', 'present', 'marked_at', now() + interval '3 hours')),
    now() + interval '3 hours 5 minutes')),
  'superseded absent Ada Admin', 'a clock three hours ahead does not make a mark newer'
) from fx;
select is(
  pg_temp.first(public.save_attendance(own, today - 1, '16:00',
    jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'athlete_id', bea, 'status', 'present', 'marked_at', now() - interval '3 hours')),
    now() - interval '3 hours')),
  'applied present Carla Coach', 'a clock three hours behind does not make it older'
) from fx;
select ok(
  (select marked_at <= now() from public.attendance a, fx where a.athlete_id = bea and a.class_date = today - 1),
  'the time kept is the one of the server'
);

-- ---------------------------------------------------------------------------
-- The admin has no limit of days
-- ---------------------------------------------------------------------------

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000070aa","role":"authenticated"}';
select is(
  pg_temp.first(public.save_attendance(own, today - 30, '16:00', jsonb_build_array(pg_temp.mark(40, bea, 'present')), now())),
  'applied present Ada Admin', 'she corrects a class of last month'
) from fx;
select throws_ok(
  $$select public.save_attendance(own, today + 1, '16:00', jsonb_build_array(pg_temp.mark(41, bea, 'present')), now()) from fx$$,
  '23514', null, 'but not a future one'
);
select lives_ok($$update public.settings set value = '2' where key = 'attendance_coach_days'$$, 'she changes the days of the coaches');
select throws_ok($$update public.settings set value = '0' where key = 'attendance_coach_days'$$, '23514', null, 'at least one day');
select throws_ok($$update public.settings set value = '"x"' where key = 'attendance_coach_days'$$, '23514', null, 'a number');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000070c1","role":"authenticated"}';
select is(
  pg_temp.first(public.save_attendance(own, today - 2, '16:00', jsonb_build_array(pg_temp.mark(42, bea, 'present')), now())),
  'rejected out_of_window', 'the setting applies right away'
) from fx;

-- ---------------------------------------------------------------------------
-- Athletes and other coaches
-- ---------------------------------------------------------------------------

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000070b1","role":"authenticated"}';
select throws_ok(
  $$select public.save_attendance(own, today, '16:00', jsonb_build_array(pg_temp.mark(50, bea, 'present')), now()) from fx$$,
  '42501', null, 'an athlete cannot mark'
);
select throws_ok($$select public.attendance_board(today, today) from fx$$, '42501', null, 'nor read the board');
select throws_ok($$select public.attendance_log(own, today, '16:00') from fx$$, '42501', null, 'nor the log');
select throws_ok($$select public.athlete_attendance(bea, today) from fx$$, '42501', null, 'nor the admin view of herself');
select is((select count(*)::integer from public.attendance), 0, 'nor the table');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000070c2","role":"authenticated"}';
select is((select count(*)::integer from public.attendance), 0, 'another coach sees no attendance of the group');
select is(
  (select array_agg(distinct c ->> 'groupName') from fx, jsonb_array_elements(public.attendance_board(today - 6, today + 6)) c),
  array['Porras'], 'her board has only her groups'
);
select throws_ok($$select public.attendance_log(own, today, '16:00') from fx$$, '42501', null, 'the log is for the admin');

-- ---------------------------------------------------------------------------
-- Board
-- ---------------------------------------------------------------------------

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000070c1","role":"authenticated"}';
select is(
  (select string_agg((a ->> 'name') || ':' || coalesce(a ->> 'status', '-'), ', ')
   from fx, jsonb_array_elements(pg_temp.class_on(today) -> 'athletes') a),
  'Bea Uno:present, Eva Dos:absent', 'today: the athletes of the group with their marks'
);
select is(
  (select string_agg((a ->> 'name') || ':' || coalesce(a ->> 'status', '-'), ', ')
   from fx, jsonb_array_elements(pg_temp.class_on(today - 4) -> 'athletes') a),
  'Bea Uno:-, Eva Dos:-, Fer Tres:-', 'a past class: who was in the group that day, not marked yet'
);
select is((select pg_temp.class_on(today + 1) ->> 'startsAt' from fx), '16:00', 'coming classes are there too');
select throws_ok($$select public.attendance_board(today, today + 32) from fx$$, '23514', null, 'up to 31 days');

reset role;
update public.profiles set status = 'inactive', status_reason_kind = 'injury', status_reason = null
where id = '00000000-0000-0000-0000-0000000070b2';
set local role authenticated;
select is(
  (select string_agg(a ->> 'name', ', ') from fx, jsonb_array_elements(pg_temp.class_on(today) -> 'athletes') a),
  'Bea Uno, Eva Dos', 'an inactive athlete stays where she has a mark'
);
select is(
  (select string_agg(a ->> 'name', ', ') from fx, jsonb_array_elements(pg_temp.class_on(today + 1) -> 'athletes') a),
  'Bea Uno', 'and is not in the coming classes'
);

-- ---------------------------------------------------------------------------
-- Log, athlete and history after changes of the timetable
-- ---------------------------------------------------------------------------

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000070aa","role":"authenticated"}';
select is(
  (select string_agg(concat_ws('>', l ->> 'from', l ->> 'to') || ' ' || (l ->> 'markedBy'), ', ')
   from fx, jsonb_array_elements(public.attendance_log(own, today - 1, '16:00')) l),
  'absent>present Carla Coach, absent Ada Admin', 'who changed what, newest first'
);
select is(
  (select count(*)::integer from public.audit_log l join public.attendance a on l.entity_id = a.id::text, fx
   where l.entity = 'attendance' and a.athlete_id = bea and a.class_date = today),
  3, 'every mark is audited once, also when it is sent twice'
);
select is(
  (select c ->> 'status' from fx, jsonb_array_elements(public.athlete_attendance(bea, today) -> 'classes') c
   where c ->> 'date' = today::text),
  'present', 'the month of an athlete has her marks'
);
select ok(
  (select bool_and((c ->> 'date')::date <= today) from fx, jsonb_array_elements(public.athlete_attendance(bea, today) -> 'classes') c),
  'and no class of the future'
);

select lives_ok(
  $$select public.save_group('Nivel 2 noche', (select id from public.disciplines where name = 'Gimnasia artística'), 'competitive',
      coach, '[{"weekday":1,"starts_at":"19:00","ends_at":"20:00"}]', 2::smallint, own) from fx$$,
  'the group changes its hours'
);
select is((select pg_temp.class_on(today) ->> 'startsAt' from fx), '16:00', 'the class already marked keeps its own');
delete from public.groups where id = '00000000-0000-0000-0000-000000007001';
select is(
  (select c ->> 'groupName' from fx, jsonb_array_elements(public.athlete_attendance(bea, today) -> 'classes') c
   where c ->> 'date' = today::text),
  'Nivel 2 tarde', 'and stays in the history when the group is deleted'
);

select * from finish();
rollback;
