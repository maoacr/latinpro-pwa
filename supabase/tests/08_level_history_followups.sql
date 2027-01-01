-- S11 level history follow-ups: the daily job that applies scheduled level changes
-- (pg_cron at 00:01 America/Bogota), "Aplica desde" never before the registration date,
-- cancelling a scheduled ("Programado") entry, and the reason required to deactivate
-- coaches and admins.
begin;
create extension if not exists pgtap with schema extensions;

select plan(41);

-- ---------------------------------------------------------------------------
-- Fixtures (as the database owner)
--   A  = active admin                                   ...0a
--   A2 = admin to deactivate                            ...0b
--   C  = coach                                          ...c1
--   C2 = coach to deactivate                            ...c2
--   U  = athlete registered 100 days ago: competitive level 3 (E1)  ...b1
-- ---------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'lhf-admin@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'lhf-admin2@test.local'),
  ('00000000-0000-0000-0000-0000000000c1', 'lhf-coach1@test.local'),
  ('00000000-0000-0000-0000-0000000000c2', 'lhf-coach2@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'lhf-athlete1@test.local');

insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number) values
  ('00000000-0000-0000-0000-00000000000a', 'admin', 'lhfadmin', 'Ada', 'Admin', 'CC', '7301'),
  ('00000000-0000-0000-0000-00000000000b', 'admin', 'lhfadmintwo', 'Alba', 'Dos', 'CC', '7302'),
  ('00000000-0000-0000-0000-0000000000c1', 'coach', 'lhfcoachone', 'Carla', 'Uno', 'CC', '8301'),
  ('00000000-0000-0000-0000-0000000000c2', 'coach', 'lhfcoachtwo', 'Cata', 'Dos', 'CC', '8302'),
  ('00000000-0000-0000-0000-0000000000b1', 'athlete', 'lhfathleteone', 'Ana', 'Uno', 'TI', '9301');

-- U registered 100 days ago (Bogotá date).
update public.profiles set created_at = now() - interval '100 days'
where id = '00000000-0000-0000-0000-0000000000b1';

insert into public.enrollments (id, athlete_id, discipline_id, modality, level)
select '00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000b1', d.id, 'competitive', 3
from public.disciplines d where d.name = 'Gimnasia artística';

create temp table fx as
select ((now() - interval '100 days') at time zone 'America/Bogota')::date as registered,
       (now() at time zone 'America/Bogota')::date as today;
grant select on fx to public;

-- The initial entry starts on the registration date.
update public.enrollment_level_history
set effective_from = (select registered from fx)
where enrollment_id = '00000000-0000-0000-0000-0000000000e1';

-- ---------------------------------------------------------------------------
-- Functions, grants and the cron job
-- ---------------------------------------------------------------------------

select has_function('public', 'apply_scheduled_level_changes', array[]::text[], 'apply_scheduled_level_changes() exists');
select ok(
  has_function_privilege('service_role', 'public.apply_scheduled_level_changes()', 'execute'),
  'service_role can execute apply_scheduled_level_changes'
);
select ok(
  not has_function_privilege('authenticated', 'public.apply_scheduled_level_changes()', 'execute')
  and not has_function_privilege('anon', 'public.apply_scheduled_level_changes()', 'execute'),
  'authenticated and anon cannot execute apply_scheduled_level_changes'
);
select has_function('public', 'cancel_scheduled_level_change', array['uuid'], 'cancel_scheduled_level_change(uuid) exists');
select ok(
  has_function_privilege('authenticated', 'public.cancel_scheduled_level_change(uuid)', 'execute')
  and has_function_privilege('service_role', 'public.cancel_scheduled_level_change(uuid)', 'execute'),
  'authenticated and service_role can execute cancel_scheduled_level_change (it checks the admin)'
);
select ok(
  not has_function_privilege('anon', 'public.cancel_scheduled_level_change(uuid)', 'execute'),
  'anon cannot execute cancel_scheduled_level_change'
);
select ok(
  exists (select 1 from pg_extension where extname = 'pg_cron'),
  'pg_cron is installed'
);
select results_eq(
  $$select schedule, command, active from cron.job where jobname = 'apply-scheduled-level-changes'$$,
  $$values ('1 5 * * *'::text, 'select public.apply_scheduled_level_changes()'::text, true)$$,
  'the job runs daily at 05:01 UTC (00:01 America/Bogota) and only once'
);

-- ---------------------------------------------------------------------------
-- "Aplica desde" cannot be earlier than the registration date
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';

select throws_ok(
  $$insert into public.enrollment_level_history (enrollment_id, modality, level, effective_from)
    values ('00000000-0000-0000-0000-0000000000e1', 'competitive', 4, (select registered from fx) - 1)$$,
  '23514', null, 'A: an entry the day before the registration date is rejected'
);
select throws_like(
  $$insert into public.enrollment_level_history (enrollment_id, modality, level, effective_from)
    values ('00000000-0000-0000-0000-0000000000e1', 'competitive', 4, (select registered from fx) - 30)$$,
  '%cannot be earlier than the athlete registration date%',
  'the error names the registration date rule'
);
select lives_ok(
  $$insert into public.enrollment_level_history (enrollment_id, modality, level, effective_from)
    values ('00000000-0000-0000-0000-0000000000e1', 'competitive', 2, (select registered from fx) + 1)$$,
  'A: an entry after the registration date is accepted'
);
select throws_ok(
  $$update public.enrollment_level_history set effective_from = (select registered from fx) - 1
    where enrollment_id = '00000000-0000-0000-0000-0000000000e1' and level = 2$$,
  '23514', null, 'A: moving an entry before the registration date is rejected'
);
reset role;

select is(
  (select count(*)::int from public.enrollment_level_history
   where enrollment_id = '00000000-0000-0000-0000-0000000000e1' and effective_from < (select registered from fx)),
  0, 'no entry earlier than the registration date was stored'
);
select throws_ok(
  $$update public.enrollment_level_history set effective_from = (select registered from fx) - 5
    where enrollment_id = '00000000-0000-0000-0000-0000000000e1' and level = 3$$,
  '23514', null, 'the rule also binds the service role / owner'
);
select lives_ok(
  $$update public.enrollment_level_history set effective_from = (select registered from fx)
    where enrollment_id = '00000000-0000-0000-0000-0000000000e1' and level = 3$$,
  'an entry on the registration date itself is accepted'
);

-- ---------------------------------------------------------------------------
-- Daily job
-- ---------------------------------------------------------------------------

-- An entry effective today plus a future one; then the enrollment is put back to its
-- pre-midnight state (as if today's entry had been scheduled yesterday).
insert into public.enrollment_level_history (id, enrollment_id, modality, level, effective_from, created_by) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000e1', 'competitive', 4,
   (select today from fx), '00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000e1', 'competitive', 5,
   (select today from fx) + 10, '00000000-0000-0000-0000-00000000000a');
update public.enrollments set level = 2 where id = '00000000-0000-0000-0000-0000000000e1';

set local role service_role;
select is(public.apply_scheduled_level_changes(), 1, 'the job applies the change that takes effect today');
reset role;

select is(
  (select level from public.enrollments where id = '00000000-0000-0000-0000-0000000000e1'), 4::smallint,
  'the enrollment moved to today''s entry (the future one stays scheduled)'
);
select results_eq(
  $$select actor_id, entity, details -> 'old' ->> 'level', details -> 'new' ->> 'level', details ->> 'history_id'
    from public.audit_log
    where action = 'level.scheduled_applied' and entity_id = '00000000-0000-0000-0000-0000000000e1'$$,
  $$values (null::uuid, 'enrollments'::text, '2'::text, '4'::text, '00000000-0000-0000-0000-0000000000f1'::text)$$,
  'the job audits the move with no actor (system)'
);

set local role service_role;
select is(public.apply_scheduled_level_changes(), 0, 'a second run applies nothing (idempotent)');
reset role;

select is(
  (select count(*)::int from public.audit_log
   where action = 'level.scheduled_applied' and entity_id = '00000000-0000-0000-0000-0000000000e1'),
  1, 'the second run writes no audit row'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select throws_ok(
  'select public.apply_scheduled_level_changes()',
  '42501', null, 'A: an admin session cannot run the job'
);
reset role;

-- ---------------------------------------------------------------------------
-- Cancel a scheduled ("Programado") entry
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok(
  $$select public.cancel_scheduled_level_change('00000000-0000-0000-0000-0000000000f2')$$,
  '42501', null, 'U: an athlete cannot cancel a scheduled change'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
select throws_ok(
  $$select public.cancel_scheduled_level_change('00000000-0000-0000-0000-0000000000f2')$$,
  '42501', null, 'C: a coach cannot cancel a scheduled change'
);
reset role;

set local role service_role;
set local request.jwt.claims = '{"role":"service_role"}';
select throws_ok(
  $$select public.cancel_scheduled_level_change('00000000-0000-0000-0000-0000000000f2')$$,
  '42501', null, 'the service role without an admin session cannot cancel'
);
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select throws_ok(
  $$select public.cancel_scheduled_level_change('00000000-0000-0000-0000-0000000000f1')$$,
  '23514', null, 'A: the current entry (effective today) cannot be cancelled'
);
select throws_ok(
  $$select public.cancel_scheduled_level_change(
      (select id from public.enrollment_level_history
       where enrollment_id = '00000000-0000-0000-0000-0000000000e1' and level = 3))$$,
  '23514', null, 'A: a past entry cannot be cancelled'
);
select throws_ok(
  $$select public.cancel_scheduled_level_change('00000000-0000-0000-0000-0000000000ff')$$,
  'P0002', null, 'A: an unknown entry answers not found'
);
reset role;

select is(
  (select count(*)::int from public.enrollment_level_history
   where id in ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f2')),
  2, 'rejected cancellations removed nothing'
);
select is_empty(
  $$select id from public.audit_log where action = 'level.scheduled_cancelled'
    and entity_id = '00000000-0000-0000-0000-0000000000b1'$$,
  'rejected cancellations wrote no audit row'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select lives_ok(
  $$select public.cancel_scheduled_level_change('00000000-0000-0000-0000-0000000000f2')$$,
  'A: cancels the scheduled change'
);
reset role;

select is_empty(
  $$select id from public.enrollment_level_history where id = '00000000-0000-0000-0000-0000000000f2'$$,
  'the scheduled entry is gone'
);
select is(
  (select level from public.enrollments where id = '00000000-0000-0000-0000-0000000000e1'), 4::smallint,
  'the current level is unchanged'
);
select results_eq(
  $$select actor_id, entity, details ->> 'history_id', details ->> 'level', details ->> 'effective_from'
    from public.audit_log
    where action = 'level.scheduled_cancelled' and entity_id = '00000000-0000-0000-0000-0000000000b1'$$,
  $$values ('00000000-0000-0000-0000-00000000000a'::uuid, 'profiles'::text,
            '00000000-0000-0000-0000-0000000000f2'::text, '5'::text, ((select today from fx) + 10)::text)$$,
  'the cancellation is audited with the admin as actor'
);

-- ---------------------------------------------------------------------------
-- Deactivating coaches and admins requires a listed reason
-- ---------------------------------------------------------------------------

select throws_ok(
  $$update public.profiles set status = 'inactive', status_reason_kind = null, status_reason = null
    where id = '00000000-0000-0000-0000-0000000000c2'$$,
  '23514', null, 'an inactive coach requires a reason'
);
select throws_ok(
  $$update public.profiles set status = 'retired', status_reason_kind = null, status_reason = null
    where id = '00000000-0000-0000-0000-00000000000b'$$,
  '23514', null, 'a retired admin requires a reason'
);
select throws_ok(
  $$update public.profiles set status = 'inactive', status_reason_kind = 'other', status_reason = ' '
    where id = '00000000-0000-0000-0000-0000000000c2'$$,
  '23514', null, 'a coach with Otro requires the free text'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select lives_ok(
  $$update public.profiles set status = 'inactive', status_reason_kind = 'injury', status_reason = null
    where id = '00000000-0000-0000-0000-0000000000c2'$$,
  'A: deactivates a coach with a listed reason'
);
reset role;
-- An admin is only let go with retire_admin() (L97), so the server writes this one.
select lives_ok(
  $$update public.profiles set status = 'inactive', status_reason = 'Licencia'
    where id = '00000000-0000-0000-0000-00000000000b'$$,
  'an admin with free text only'
);

select results_eq(
  $$select status_reason_kind::text, status_reason from public.profiles where id = '00000000-0000-0000-0000-00000000000b'$$,
  $$values ('other'::text, 'Licencia'::text)$$,
  'a staff free-text reason without a kind is stored as Otro'
);
select lives_ok(
  $$update public.profiles set status = 'active', status_reason_kind = null, status_reason = null
    where id in ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-00000000000b')$$,
  'reactivating staff clears the reason'
);
select is_empty(
  $$select id from public.profiles where status <> 'active' and status_reason_kind is null$$,
  'backfill: no non-active account lacks a reason kind'
);

select * from finish();
rollback;
