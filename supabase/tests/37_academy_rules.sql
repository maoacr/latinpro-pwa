-- Rules of the academy in "Configuración" (ADR-0036): who changes them, their limits, the audit, and
-- that none of them reaches a charge, a booked class or a receipt that already exists.
begin;
create extension if not exists pgtap with schema extensions;

select plan(45);

insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000037' || k)::uuid, 'rules-' || k || '@test.local'
from unnest(array['aa', 'b1', 'b2', 'b3', 'c1']) k;

insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number, is_minor) values
  ('00000000-0000-0000-0000-0000000037aa', 'admin', 'rulesadmin', 'Ada', 'Admin', 'CC', '370001', false),
  ('00000000-0000-0000-0000-0000000037b1', 'athlete', 'rulesone', 'Bea', 'Atleta', 'TI', '370002', true),
  ('00000000-0000-0000-0000-0000000037b2', 'athlete', 'rulestwo', 'Berta', 'Otra', 'TI', '370003', true),
  ('00000000-0000-0000-0000-0000000037b3', 'athlete', 'rulesthree', 'Bruna', 'Tercera', 'TI', '370004', true),
  ('00000000-0000-0000-0000-0000000037c1', 'coach', 'rulescoach', 'Carla', 'Coach', 'CC', '370005', false);

create function pg_temp.id(k text) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000037' || k)::uuid;
$$;
create function pg_temp.act_as(k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(k), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.next_month() returns date language sql stable as $$
  select (public.bogota_month(now()) + interval '1 month')::date;
$$;
create function pg_temp.setting(k text) returns jsonb language sql stable as $$
  select value from public.settings where key = k;
$$;
create function pg_temp.audited(e text) returns integer language sql stable as $$
  select count(*)::integer from public.audit_log where entity = e and actor_id = pg_temp.id('aa');
$$;

-- ---------------------------------------------------------------------------
-- Who
-- ---------------------------------------------------------------------------

select has_table('public', 'payment_due_days', 'payment_due_days exists');
select ok((select relrowsecurity from pg_class where oid = 'public.payment_due_days'::regclass), 'with RLS');

set local role anon;
select throws_ok('select public.save_academy_rules(p_coach_days => 5)', '42501', null, 'nobody without a session');
select throws_ok('select * from public.payment_due_days', '42501', null, 'nor reads the days');
reset role;

set local role authenticated;
select pg_temp.act_as('b1');
select throws_ok('select public.save_academy_rules(p_coach_days => 5)', '42501', null, 'not an athlete');
select pg_temp.act_as('c1');
select throws_ok('select public.save_academy_rules(p_coach_days => 5)', '42501', null, 'not a coach');
select pg_temp.act_as('aa');
select throws_ok(
  $$insert into public.payment_due_days (from_month, last_day) values ('2030-01-01', 9)$$,
  '42501', null, 'an admin cannot write a month by hand'
);
select throws_ok('select public.payment_due_day(current_date)', '42501', null, 'the lookup is internal');

-- ---------------------------------------------------------------------------
-- Limits and audit
-- ---------------------------------------------------------------------------

select throws_ok('select public.save_academy_rules(p_coach_days => 0)', '23514', null, 'a coach has at least a day');
select throws_ok('select public.save_academy_rules(p_coach_days => 15)', '23514', null, 'and at most 14');
select throws_ok('select public.save_academy_rules(p_notice_hours => 23)', '23514', null, 'the notice is at least 24 hours');
select throws_ok('select public.save_academy_rules(p_notice_hours => 169)', '23514', null, 'and at most a week');
select throws_ok('select public.save_academy_rules(p_max_per_hour => 0)', '23514', null, 'at least one personalized class fits in an hour');
select throws_ok('select public.save_academy_rules(p_max_per_hour => 21)', '23514', null, 'and at most 20');
select throws_ok('select public.save_academy_rules(p_retention_months => 5)', '23514', null, 'a receipt is kept at least 6 months');
select throws_ok('select public.save_academy_rules(p_retention_months => 61)', '23514', null, 'and at most 60');
select throws_ok('select public.save_academy_rules(p_due_day => 2, p_due_from => pg_temp.next_month())', '23514', null, 'the last day is not before 3');
select throws_ok('select public.save_academy_rules(p_due_day => 16, p_due_from => pg_temp.next_month())', '23514', null, 'nor after 15');
select throws_ok(
  'select public.save_academy_rules(p_due_day => 10, p_due_from => pg_temp.next_month(), p_coach_days => 99)', '23514', null,
  'one wrong value'
);
reset role;
select is((select count(*)::integer from public.payment_due_days), 0, 'saves none of them');
set local role authenticated;
select throws_ok($$update public.settings set value = '12' where key = 'personalized_notice_hours'$$, '23514', null, 'the table has the same limits');
select throws_ok($$update public.settings set value = '7.5' where key = 'attendance_coach_days'$$, '23514', null, 'only whole numbers');
select throws_ok($$update public.settings set value = '"12"' where key = 'receipt_retention_months'$$, '23514', null, 'only numbers');
select throws_ok($$update public.settings set value = '10' where key = 'personalized_class_minutes'$$, '23514', null, 'the length of a class keeps its limits');

select is(public.save_academy_rules(p_coach_days => 7, p_notice_hours => 24, p_retention_months => 12), 'saved', 'saving the same');
reset role;
select is(pg_temp.audited('settings'), 0, 'changes nothing and leaves no trace');
set local role authenticated;
select is(public.save_academy_rules(p_coach_days => 10), 'saved', 'saves only what she sends');
reset role;
select is(
  array[pg_temp.setting('attendance_coach_days'), pg_temp.setting('personalized_notice_hours'), pg_temp.setting('receipt_retention_months')],
  array['10', '24', '12']::jsonb[], 'the rest stays'
);
select is(pg_temp.audited('settings'), 1, 'with one entry in the audit');
select is(public.attendance_coach_days(), 10, 'and the coaches have those days at once');

-- ---------------------------------------------------------------------------
-- Last day to pay: from next month on
-- ---------------------------------------------------------------------------

set local role authenticated;
select is(public.save_academy_rules(p_due_day => 10, p_due_from => public.bogota_month(now())), 'month_changed', 'never for a month that started');
select is(public.save_academy_rules(p_due_day => 10), 'month_changed', 'nor without saying which');
select is(public.save_academy_rules(p_due_day => 10, p_due_from => pg_temp.next_month()), 'saved', 'day 10 from next month');
select pg_temp.act_as('b1');
select results_eq('select from_month, last_day from public.payment_due_days', 'select pg_temp.next_month(), 10', 'an athlete can read it');
reset role;
select is(public.payment_due_day(public.bogota_month(now())), 5, 'this month keeps its day');
select is(public.payment_due_day('2020-02-01'), 5, 'and so do the ones before');
select is(public.payment_due_day(pg_temp.next_month()), 10, 'next month has the new one');
select is(public.payment_due_day((pg_temp.next_month() + interval '7 months')::date), 10, 'and the ones after');

set local role authenticated;
select pg_temp.act_as('aa');
select is(public.save_academy_rules(p_due_day => 8, p_due_from => pg_temp.next_month()), 'saved', 'she can correct it before it starts');
select is((select last_day from public.payment_due_days), 8, 'in the same row');
select is(public.save_academy_rules(p_due_day => 5, p_due_from => pg_temp.next_month()), 'saved', 'or go back to the day of this month');
reset role;
select is((select count(*)::integer from public.payment_due_days), 0, 'which leaves nothing scheduled');
select is(pg_temp.audited('payment_due_days'), 3, 'each change is audited');

-- Before the first change counts the setting; after it, each month has its own.
insert into public.payment_due_days (from_month, last_day) values ('2032-02-01', 10), ('2032-03-01', 3);
select is(
  array(select public.payment_due_day(m::date) from unnest(array['2032-01-01', '2032-02-01', '2032-03-01', '2032-04-01']) m),
  array[5, 10, 3, 3], 'each month has its own day'
);
select throws_ok(
  $$insert into public.payment_due_days (from_month, last_day) values ('2032-05-02', 10)$$, '23514', null, 'always from day 1 of a month'
);

select * from finish();
rollback;
