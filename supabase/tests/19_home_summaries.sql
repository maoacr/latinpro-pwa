-- Reads of the "Inicio" screens (ADR-0012, ADR-0013, ADR-0021): an athlete gets only the
-- totals of her own month, and only an admin gets the athletes that need attention.
begin;
create extension if not exists pgtap with schema extensions;

select plan(24);

create temp table fx as
select
  public.bogota_date(now()) as today,
  date_trunc('month', public.bogota_date(now()))::date as month,
  '00000000-0000-0000-0000-0000000080aa'::uuid as admin,
  '00000000-0000-0000-0000-0000000080c1'::uuid as coach,
  '00000000-0000-0000-0000-0000000080b1'::uuid as ana,
  '00000000-0000-0000-0000-0000000080b2'::uuid as bea,
  '00000000-0000-0000-0000-0000000080b3'::uuid as cris,
  '00000000-0000-0000-0000-0000000080b4'::uuid as dora,
  '00000000-0000-0000-0000-0000000080b5'::uuid as eva,
  '00000000-0000-0000-0000-000000008001'::uuid as grp,
  '00000000-0000-0000-0000-0000000080d1'::uuid as pack;
grant select on fx to public;

insert into auth.users (id, email)
select id, id || '@test.local'
from fx, unnest(array[fx.admin, fx.coach, fx.ana, fx.bea, fx.cris, fx.dora, fx.eva]) as id;

-- Ana and Cris are minors, Bea and Dora adults, Eva is no longer active.
insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number, is_minor)
select x.id, x.role::public.app_role, x.username, x.first_name, 'Prueba', x.doc_type::public.doc_type, x.doc_number, x.is_minor
from fx, lateral (values
  (fx.admin, 'admin', 'homeadmin', 'Ada', 'CC', '800001', false),
  (fx.coach, 'coach', 'homecoach', 'Carla', 'CC', '800002', false),
  (fx.ana, 'athlete', 'homeana', 'Ana', 'TI', '800003', true),
  (fx.bea, 'athlete', 'homebea', 'Bea', 'CC', '800004', false),
  (fx.cris, 'athlete', 'homecris', 'Cris', 'TI', '800005', true),
  (fx.dora, 'athlete', 'homedora', 'Dora', 'CC', '800006', false),
  (fx.eva, 'athlete', 'homeeva', 'Eva', 'TI', '800007', true)
) as x (id, role, username, first_name, doc_type, doc_number, is_minor);

update public.profiles set status = 'inactive', status_reason_kind = 'injury' where id = (select eva from fx);

insert into public.packages (id, name, discipline_id, modality, level, classes_per_month, price_cop)
select fx.pack, 'Paquete de 8 clases', d.id, 'competitive', 2, 8, 200000
from fx, public.disciplines d where d.name = 'Gimnasia artística';

insert into public.enrollments (athlete_id, discipline_id, modality, level)
select a.id, d.id, 'competitive', 2
from fx, public.disciplines d, unnest(array[fx.ana, fx.bea]) as a (id)
where d.name = 'Gimnasia artística';

insert into public.groups (id, name, discipline_id, levels, recreational, coach_id)
select fx.grp, 'Nivel 2 tarde', d.id, '{2}'::smallint[], false, fx.coach
from fx, public.disciplines d where d.name = 'Gimnasia artística';

insert into public.plan_selections (athlete_id, package_id, effective_month)
select ana, pack, month from fx
union all select bea, pack, (month + interval '1 month')::date from fx;

-- Ana pays her package this month; last month she paid 3 classes, for joining late.
insert into public.monthly_charges (athlete_id, period, kind, package_id, package_name, package_classes_per_month,
  package_price_cop, personalized_unit_price_cop, total_cop)
select ana, month, 'plan', pack, 'Paquete de 8 clases', 8, 200000, 45000, 200000 from fx
on conflict do nothing;
insert into public.monthly_charges (athlete_id, period, kind, classes_included, total_cop, note)
select ana, (month - interval '1 month')::date, 'manual_prorated', 3, 75000, 'x' from fx;

-- Two classes she came to and one she missed this month, one the last day of the month
-- before, and one of Bea.
insert into public.attendance (group_id, group_name, class_date, starts_at, ends_at, athlete_id, status, mark_id, marked_at)
select fx.grp, 'Nivel 2 tarde', x.day, x.starts_at::time, '20:00', x.athlete, x.status::public.attendance_status, gen_random_uuid(), now()
from fx, lateral (values
  (fx.month, '08:00', fx.ana, 'present'),
  (fx.month, '10:00', fx.ana, 'present'),
  (fx.month, '12:00', fx.ana, 'absent'),
  (fx.month - 1, '08:00', fx.ana, 'present'),
  (fx.month, '08:00', fx.bea, 'present')
) as x (day, starts_at, athlete, status);

-- Ana turns 18 today and is still marked as a minor; Bea turns 18 tomorrow and is marked as
-- an adult; Cris is a minor and Dora an adult, as marked. Eva is wrong but inactive.
insert into public.personal_data (profile_id, birth_date)
select ana, (today - interval '18 years')::date from fx
union all select bea, (today - interval '18 years')::date + 1 from fx
union all select cris, (today - interval '10 years')::date from fx
union all select dora, (today - interval '30 years')::date from fx
union all select eva, (today - interval '30 years')::date from fx;

-- Bea accepted everything; Dora only the terms.
insert into public.consents (profile_id, legal_document_id)
select fx.bea, d.id from fx, public.legal_documents d where d.published_at is not null
union all
select fx.dora, d.id from fx, public.legal_documents d where d.kind = 'terms' and d.published_at is not null;

-- First names of a list of the alerts, in order.
create function pg_temp.names(p_list text)
returns text language sql as $$
  select string_agg(split_part(x.value ->> 'name', ' ', 1), ',' order by x.position)
  from jsonb_array_elements(public.athlete_alerts() -> p_list) with ordinality as x (value, position)
  where x.value ->> 'name' like '% Prueba';
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

select ok(not has_function_privilege('anon', 'public.my_class_usage(date)', 'execute'), 'anon cannot read class totals');
select ok(not has_function_privilege('anon', 'public.athlete_alerts()', 'execute'), 'anon cannot read the alerts');
select ok(has_function_privilege('authenticated', 'public.my_class_usage(date)', 'execute'), 'signed-in users can ask for their totals');
select ok(has_function_privilege('authenticated', 'public.athlete_alerts()', 'execute'), 'signed-in users can ask for the alerts');

-- ---------------------------------------------------------------------------
-- my_class_usage
-- ---------------------------------------------------------------------------

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', ana, 'role', 'authenticated')::text, true) from fx;

select is(public.my_class_usage(today), '{"paidClasses": 8, "takenClasses": 2, "missedClasses": 1}', 'she sees the classes she pays, the ones she came to and the one she missed') from fx;
select is(public.my_class_usage((month - interval '1 month')::date), '{"paidClasses": 3, "takenClasses": 1, "missedClasses": 0}', 'a first month counts the classes she was charged') from fx;
select is(public.my_class_usage((month + interval '1 month')::date), '{"paidClasses": null, "takenClasses": 0, "missedClasses": 0}', 'without a charge there are no paid classes') from fx;
select throws_ok('select public.my_class_usage(null)', '23514', null, 'a month is required');
select is((select count(*)::integer from public.attendance), 0, 'the classes themselves stay hidden from her');
select throws_ok('select public.athlete_alerts()', '42501', null, 'an athlete does not see the alerts');

select set_config('request.jwt.claims', json_build_object('sub', bea, 'role', 'authenticated')::text, true) from fx;
select is(public.my_class_usage(today), '{"paidClasses": null, "takenClasses": 1, "missedClasses": 0}', 'another athlete sees her own') from fx;

select set_config('request.jwt.claims', json_build_object('sub', eva, 'role', 'authenticated')::text, true) from fx;
select throws_ok('select public.my_class_usage(current_date)', '42501', null, 'an inactive athlete sees nothing');

select set_config('request.jwt.claims', json_build_object('sub', coach, 'role', 'authenticated')::text, true) from fx;
select throws_ok('select public.my_class_usage(current_date)', '42501', null, 'a coach has no classes to count');
select throws_ok('select public.athlete_alerts()', '42501', null, 'a coach does not see the alerts');

-- ---------------------------------------------------------------------------
-- athlete_alerts
-- ---------------------------------------------------------------------------

select set_config('request.jwt.claims', json_build_object('sub', admin, 'role', 'authenticated')::text, true) from fx;

select throws_ok('select public.my_class_usage(current_date)', '42501', null, 'an admin has no classes to count');
select is(pg_temp.names('minorMismatch'), 'Ana,Bea', 'the birth date contradicts the minor mark, from the day she turns 18');
select is(
  (select x -> 'isMinor' from fx, jsonb_array_elements(public.athlete_alerts() -> 'minorMismatch') x where x ->> 'id' = ana::text),
  'true', 'each one says how the account is marked'
);
select is(pg_temp.names('withoutPlan'), 'Cris,Dora', 'a plan that starts later is a plan');
select is(pg_temp.names('withoutTerms'), 'Ana,Cris,Dora', 'both documents have to be accepted');

reset role;
delete from public.personal_data where profile_id = (select ana from fx);
insert into public.legal_documents (kind, version, title, body, published_at)
select 'terms', max(version) + 1, 'Términos', 'x', now() from public.legal_documents where kind = 'terms';
set local role authenticated;

select is(pg_temp.names('minorMismatch'), 'Bea', 'without a birth date there is nothing to compare');
select is(pg_temp.names('withoutTerms'), 'Ana,Bea,Cris,Dora', 'a new version has to be accepted again');

reset role;
update public.profiles set status = 'active', status_reason_kind = null where id = (select eva from fx);
set local role authenticated;
select is(pg_temp.names('minorMismatch'), 'Bea,Eva', 'a reactivated athlete is back in the alerts');

reset role;
update public.profiles set status = 'inactive', status_reason_kind = 'injury' where role = 'athlete';
set local role authenticated;
select is(
  public.athlete_alerts(),
  '{"minorMismatch": [], "withoutPlan": [], "withoutTerms": []}',
  'without active athletes the lists are empty'
);
select set_config('request.jwt.claims', '{}', true);
select throws_ok('select public.athlete_alerts()', '42501', null, 'nobody without a session sees the alerts');

select * from finish();
rollback;
