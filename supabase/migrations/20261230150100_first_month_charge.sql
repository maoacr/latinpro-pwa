-- P5 (ADR-0037 L59), step 2 of 2: automatic prorated first-month charge.
--
-- ADR-0009  Prices are frozen on the charge.
-- ADR-0010  A group trains on weekdays and times (schedules); one slot is one class.
-- ADR-0011  Dates are America/Bogota; amounts are whole Colombian pesos.
-- ADR-0037  L58: joining on days 1 to payment_due_end_day pays the full package of that
--           month. L59: joining later, the admin sets the group at registration and, when
--           the athlete picks her first package, the system charges price / classes per
--           month x classes left in her group's schedule from her join date to month end
--           (capped at the package's classes); her package applies in full from the next
--           month. The admin can adjust the classes or the amount with a required reason
--           (audited).
--
-- Choices made where the ADRs are silent (each one lives in a single function, see
-- odd/tasks/payments.md "P5 decisions"):
--   * join date  = first day in a group of the package's discipline, modality and level
--                  (first_month_attendance);
--   * rounding   = nearest whole peso, once, at the end (prorated_amount_cop);
--   * no classes left, no group, or joined in an earlier month = no automatic charge
--     (choose_plan_at); the admin can still create the manual one;
--   * personalized classes are not part of the prorated charge: they start with the full
--     plan (create_prorated_charge);
--   * a charge is adjusted only while its payment is pending (adjust_first_month_charge).

comment on type public.charge_kind is
  'Monthly charge origin: plan = from the plan in force with a frozen package snapshot; '
  'prorated = automatic first-month charge of an athlete joining after payment_due_end_day (ADR-0037 L59), '
  'package snapshot x classes left; manual_prorated = first-month charge written by the admin (ADR-0037 L58).';

-- ---------------------------------------------------------------------------
-- Calculation
-- ---------------------------------------------------------------------------

-- Mirrored by proratedAmountCop() in src/lib/payments/first-month.ts.
create function public.prorated_amount_cop(p_price_cop integer, p_classes_per_month integer, p_classes integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select round(p_price_cop::numeric * least(p_classes, p_classes_per_month) / p_classes_per_month)::integer;
$$;

comment on function public.prorated_amount_cop(integer, integer, integer) is
  'Price of some classes of a package (ADR-0037 L59): price x classes / classes per month, capped at '
  'the package and rounded to the nearest whole peso.';

revoke all on function public.prorated_amount_cop(integer, integer, integer) from public, anon, authenticated;

-- Classes of a group between two dates, both included: one per weekly slot and matching
-- date. Holidays and cancelled classes are not known to the schedule.
-- Mirrored by sessionsBetween() in src/lib/payments/first-month.ts.
create function public.group_sessions_between(p_group_id uuid, p_from date, p_to date)
returns integer
language sql
stable
set search_path = ''
as $$
  select count(*)::integer
  from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') as day (at)
  join public.schedules s
    on s.group_id = p_group_id and s.weekday = extract(isodow from day.at);
$$;

comment on function public.group_sessions_between(uuid, date, date) is
  'Number of classes in a group''s weekly schedule between two dates, both included (ADR-0010).';

revoke all on function public.group_sessions_between(uuid, date, date) from public, anon, authenticated;

-- What an athlete can attend in a month in the groups of one discipline, modality and
-- level. Always one row:
--   join_date  first day she was in one of those groups (null: never)
--   group_id   her group today (null: none)
--   sessions   classes of the month while she was in them, so a change of group in the
--              middle of the month counts each group for its own days
-- Mirrored by firstMonthAttendance() in src/lib/payments/first-month.ts.
create function public.first_month_attendance(
  p_athlete_id uuid,
  p_discipline_id uuid,
  p_modality public.modality,
  p_level smallint,
  p_month date
)
returns table (join_date date, group_id uuid, sessions integer)
language sql
stable
set search_path = ''
as $$
  with month as (
    select p_month as first_day, (p_month + interval '1 month - 1 day')::date as last_day
  ),
  membership as (
    select m.group_id, m.from_date, m.to_date, m.created_at
    from public.athlete_group_memberships m
    join public.groups g on g.id = m.group_id
    where m.athlete_id = p_athlete_id
      and g.discipline_id = p_discipline_id
      and g.modality = p_modality
      and g.level is not distinct from p_level
  )
  select
    (select min(m.from_date) from membership m),
    (select m.group_id from membership m where m.to_date is null
     order by m.from_date desc, m.created_at desc limit 1),
    (select coalesce(sum(public.group_sessions_between(
       m.group_id, greatest(m.from_date, month.first_day), least(m.to_date, month.last_day)
     )), 0)::integer
     from membership m cross join month);
$$;

revoke all on function public.first_month_attendance(uuid, uuid, public.modality, smallint, date)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- monthly_charges: shape of the new kind
-- ---------------------------------------------------------------------------

alter table public.monthly_charges drop constraint monthly_charges_kind_shape;
alter table public.monthly_charges add constraint monthly_charges_kind_shape check (
  (
    kind = 'plan'
    and package_id is not null and package_name is not null
    and package_classes_per_month is not null and package_price_cop is not null
    and personalized_unit_price_cop is not null
    and classes_included is null and note is null and group_id is null
    and total_cop = package_price_cop + personalized_amount_cop
  )
  or (
    kind = 'prorated'
    and plan_selection_id is null
    and package_id is not null and package_name is not null
    and package_classes_per_month is not null and package_price_cop is not null
    and personalized_qty = 0 and personalized_unit_price_cop is null
    and personalized_tier_id is null and personalized_amount_cop = 0
    and classes_included is not null and classes_included > 0 and total_cop > 0
    and note is null
  )
  or (
    kind = 'manual_prorated'
    and plan_selection_id is null and package_id is null and package_name is null
    and package_classes_per_month is null and package_price_cop is null
    and personalized_qty = 0 and personalized_unit_price_cop is null
    and personalized_tier_id is null and personalized_amount_cop = 0
    and classes_included > 0 and total_cop > 0
  )
);

comment on table public.monthly_charges is
  'One charge per athlete and month. kind plan: created on day 1 by create_monthly_charges() '
  '(or right away for a first plan of the current month) from the plan in force (ADR-0037), with '
  'package and personalized prices frozen (ADR-0009). kind prorated: automatic first-month charge '
  '(ADR-0037 L59). kind manual_prorated: first-month charge written by the admin (ADR-0037 L58). '
  'Rows cannot be updated, except the classes and total of a first-month charge through '
  'adjust_first_month_charge().';
comment on column public.monthly_charges.classes_included is
  'First-month charges only: classes left in the month, computed (prorated) or set by the admin.';
comment on column public.monthly_charges.group_id is
  'First-month charges only: group the athlete is in (see athlete_group_memberships).';

-- ---------------------------------------------------------------------------
-- charge_adjustments (append-only)
-- ---------------------------------------------------------------------------

create table public.charge_adjustments (
  id bigint generated always as identity primary key,
  charge_id uuid not null references public.monthly_charges (id) on delete cascade,
  previous_classes integer not null,
  previous_total_cop integer not null,
  new_classes integer not null,
  new_total_cop integer not null,
  reason text not null,
  actor_id uuid,
  at timestamptz not null default clock_timestamp(),

  constraint charge_adjustments_positive check (new_classes > 0 and new_total_cop > 0),
  constraint charge_adjustments_changes check (
    new_classes <> previous_classes or new_total_cop <> previous_total_cop
  ),
  constraint charge_adjustments_reason_length check (char_length(btrim(reason)) between 1 and 500)
);

comment on table public.charge_adjustments is
  'Corrections of a first-month charge by the admin (ADR-0037 L59): classes and total before and '
  'after, with the required reason. Append-only: the first row keeps what the system computed.';
comment on column public.charge_adjustments.actor_id is
  'auth.uid() of the admin. No FK so history survives account deletion.';

create index charge_adjustments_charge_idx on public.charge_adjustments (charge_id, id);

-- Same rule as payment_events: rows only go away with their charge.
create function public.charge_adjustments_append_only()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and not exists (
    select 1 from public.monthly_charges c where c.id = old.charge_id
  ) then
    return old;
  end if;
  raise exception 'charge_adjustments are append-only' using errcode = '42501';
end;
$$;

revoke all on function public.charge_adjustments_append_only() from public, anon, authenticated;

create trigger charge_adjustments_no_update_delete
  before update or delete on public.charge_adjustments
  for each row execute function public.charge_adjustments_append_only();

create trigger charge_adjustments_no_truncate
  before truncate on public.charge_adjustments
  for each statement execute function public.charge_adjustments_append_only();

revoke all on table public.charge_adjustments from public, anon, authenticated;
grant select on table public.charge_adjustments to authenticated;
grant all on table public.charge_adjustments to service_role;

alter table public.charge_adjustments enable row level security;

-- The reason is written for the academy: the athlete sees the new classes and amount.
create policy charge_adjustments_select_admin
  on public.charge_adjustments
  for select
  to authenticated
  using ((select public.is_admin()));

-- A charge stays frozen (ADR-0009). Two changes are allowed: losing the link to a group
-- that no longer exists, and the classes and total of a first-month charge when they are
-- exactly what its latest adjustment records.
create or replace function public.monthly_charges_frozen()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.group_id is not null
     and new.group_id is null
     and to_jsonb(new) - 'group_id' = to_jsonb(old) - 'group_id'
     and not exists (select 1 from public.groups g where g.id = old.group_id)
  then
    return new;
  end if;

  if old.kind in ('prorated', 'manual_prorated')
     and to_jsonb(new) - array['classes_included', 'total_cop']
       = to_jsonb(old) - array['classes_included', 'total_cop']
     and (old.classes_included, old.total_cop, new.classes_included, new.total_cop) = (
       select a.previous_classes, a.previous_total_cop, a.new_classes, a.new_total_cop
       from public.charge_adjustments a
       where a.charge_id = old.id
       order by a.id desc
       limit 1
     )
  then
    return new;
  end if;

  raise exception 'monthly_charges: a charge cannot be changed once created (prices are frozen)'
    using errcode = '42501';
end;
$$;

revoke all on function public.monthly_charges_frozen() from public, anon, authenticated;

-- The admin corrects the classes and/or the amount of a first-month charge. Only while
-- its payment is pending: with a receipt to confirm, the admin rejects it first, so the
-- athlete never has a receipt for another amount.
--   42501  caller is not an active admin
--   P0002  unknown charge
--   23514  not a first-month charge, payment not pending, classes or amount not more than
--          0, blank or too long reason, or nothing changes
create function public.adjust_first_month_charge(
  p_charge_id uuid,
  p_classes integer,
  p_amount_cop integer,
  p_reason text
)
returns public.monthly_charges
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_reason text := btrim(coalesce(p_reason, ''));
  v_charge public.monthly_charges;
  v_status public.payment_status;
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'adjust_first_month_charge: only an admin can adjust a charge' using errcode = '42501';
  end if;

  if p_classes is null or p_classes < 1 or p_amount_cop is null or p_amount_cop < 1 then
    raise exception 'adjust_first_month_charge: classes and amount must be more than 0' using errcode = '23514';
  end if;

  if v_reason = '' then
    raise exception 'adjust_first_month_charge: a reason is required' using errcode = '23514';
  end if;

  -- The payment row is the lock shared with submit_payment_receipt and the confirmations.
  select p.status into v_status from public.payments p where p.charge_id = p_charge_id for update;
  select c.* into v_charge from public.monthly_charges c where c.id = p_charge_id;

  if v_charge.id is null then
    raise exception 'adjust_first_month_charge: charge % not found', p_charge_id using errcode = 'P0002';
  end if;

  if v_charge.kind not in ('prorated', 'manual_prorated') then
    raise exception 'adjust_first_month_charge: only a first-month charge can be adjusted' using errcode = '23514';
  end if;

  if v_status is distinct from 'pending' then
    raise exception 'adjust_first_month_charge: only a charge with a pending payment can be adjusted'
      using errcode = '23514';
  end if;

  insert into public.charge_adjustments (
    charge_id, previous_classes, previous_total_cop, new_classes, new_total_cop, reason, actor_id
  )
  values (
    v_charge.id, v_charge.classes_included, v_charge.total_cop, p_classes, p_amount_cop, v_reason, v_uid
  );

  insert into public.audit_log (actor_id, action, entity, entity_id, details)
  values (
    v_uid,
    'charge.adjusted',
    'monthly_charges',
    v_charge.id::text,
    jsonb_build_object(
      'athlete_id', v_charge.athlete_id,
      'period', v_charge.period,
      'old', jsonb_build_object('classes_included', v_charge.classes_included, 'total_cop', v_charge.total_cop),
      'new', jsonb_build_object('classes_included', p_classes, 'total_cop', p_amount_cop),
      'reason', v_reason
    )
  );

  update public.monthly_charges c
  set classes_included = p_classes, total_cop = p_amount_cop
  where c.id = v_charge.id
  returning c.* into v_charge;

  return v_charge;
end;
$$;

comment on function public.adjust_first_month_charge(uuid, integer, integer, text) is
  'Admin: corrects the classes and/or total of a first-month charge with a pending payment, with a '
  'required reason kept in charge_adjustments and audit_log (ADR-0037 L59).';

revoke all on function public.adjust_first_month_charge(uuid, integer, integer, text) from public, anon;
grant execute on function public.adjust_first_month_charge(uuid, integer, integer, text)
  to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- The group of an athlete
-- ---------------------------------------------------------------------------

-- The admin puts an athlete in a group matching one of her enrollments, from the Bogotá
-- day of p_at. She has one group per discipline and modality: the previous one ends the
-- day before (or is removed when it started that same day), and so does any membership
-- that no longer matches an enrollment of hers. The same group again changes nothing.
-- set_athlete_group() calls it with now(); it is not callable by clients (tests use it to
-- pick the day).
--   42501  caller is not an active admin
--   P0002  unknown group
--   23514  not an athlete, or the group matches none of her enrollments
create function public.set_athlete_group_at(p_athlete_id uuid, p_group_id uuid, p_at timestamptz)
returns public.athlete_group_memberships
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (p_at at time zone 'America/Bogota')::date;
  v_group public.groups;
  v_row public.athlete_group_memberships;
  v_replaced uuid[];
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'set_athlete_group: only an admin can set the group' using errcode = '42501';
  end if;

  select g.* into v_group from public.groups g where g.id = p_group_id;
  if v_group.id is null then
    raise exception 'set_athlete_group: group % not found', p_group_id using errcode = 'P0002';
  end if;

  perform public.assert_profile_role(p_athlete_id, 'athlete', false, 'set_athlete_group');

  if not exists (
    select 1 from public.enrollments e
    where e.athlete_id = p_athlete_id
      and e.discipline_id = v_group.discipline_id
      and e.modality = v_group.modality
      and e.level is not distinct from v_group.level
  ) then
    raise exception 'set_athlete_group: group % matches no enrollment of athlete %', p_group_id, p_athlete_id
      using errcode = '23514';
  end if;

  -- Same lock as choose_plan_at, which reads her groups for the first charge.
  perform pg_advisory_xact_lock(hashtext('plan_selections:' || p_athlete_id::text));

  select coalesce(array_agg(m.id), '{}') into v_replaced
  from public.athlete_group_memberships m
  join public.groups g on g.id = m.group_id
  where m.athlete_id = p_athlete_id
    and m.to_date is null
    and m.group_id <> p_group_id
    and (
      (g.discipline_id = v_group.discipline_id and g.modality = v_group.modality)
      or not exists (
        select 1 from public.enrollments e
        where e.athlete_id = p_athlete_id
          and e.discipline_id = g.discipline_id
          and e.modality = g.modality
          and e.level is not distinct from g.level
      )
    );

  delete from public.athlete_group_memberships m where m.id = any (v_replaced) and m.from_date >= v_today;
  update public.athlete_group_memberships m set to_date = v_today - 1 where m.id = any (v_replaced);

  insert into public.athlete_group_memberships (athlete_id, group_id, from_date)
  values (p_athlete_id, p_group_id, v_today)
  on conflict (athlete_id, group_id) where to_date is null do nothing;

  select m.* into v_row
  from public.athlete_group_memberships m
  where m.athlete_id = p_athlete_id and m.group_id = p_group_id and m.to_date is null;

  return v_row;
end;
$$;

revoke all on function public.set_athlete_group_at(uuid, uuid, timestamptz) from public, anon, authenticated;

create function public.set_athlete_group(p_athlete_id uuid, p_group_id uuid)
returns public.athlete_group_memberships
language plpgsql
security definer
set search_path = ''
as $$
begin
  return public.set_athlete_group_at(p_athlete_id, p_group_id, now());
end;
$$;

comment on function public.set_athlete_group(uuid, uuid) is
  'Admin: puts the athlete in a group matching one of her enrollments from today (Bogotá), ending the '
  'previous group of that discipline and modality (ADR-0010, ADR-0037 L59). Audited by trigger.';

revoke all on function public.set_athlete_group(uuid, uuid) from public, anon;
grant execute on function public.set_athlete_group(uuid, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- First plan of an athlete who joined after the due window
-- ---------------------------------------------------------------------------

-- Creates the prorated charge of a month with its pending payment: package snapshot,
-- classes left (capped at the package) and their price. No personalized classes: they
-- start with the full plan next month. Internal: called by choose_plan_at.
create function public.create_prorated_charge(
  p_athlete_id uuid,
  p_period date,
  p_package public.packages,
  p_group_id uuid,
  p_sessions integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_charge_id uuid;
  v_payment public.payments;
begin
  insert into public.monthly_charges (
    athlete_id, period, kind, package_id, package_name, package_classes_per_month, package_price_cop,
    classes_included, total_cop, group_id
  )
  values (
    p_athlete_id, p_period, 'prorated', p_package.id, p_package.name, p_package.classes_per_month,
    p_package.price_cop,
    least(p_sessions, p_package.classes_per_month),
    public.prorated_amount_cop(p_package.price_cop, p_package.classes_per_month, p_sessions),
    p_group_id
  )
  returning id into v_charge_id;

  insert into public.payments (charge_id, athlete_id)
  values (v_charge_id, p_athlete_id)
  returning * into v_payment;

  perform public.payment_record_event(v_payment, null, 'created', null);
  return v_charge_id;
end;
$$;

revoke all on function public.create_prorated_charge(uuid, date, public.packages, uuid, integer)
  from public, anon, authenticated;

-- choose_plan_at with the L59 rule. For her first plan (no selection yet) in a month
-- without a charge:
--   * chosen on days 1 to payment_due_end_day, or chosen later by an athlete who joined
--     her group on those days of this month: applies to this month, full charge now (L58);
--   * joined her group later this month: applies from next month, and the classes left are
--     charged now (L59), unless there are none;
--   * no group for that package, or joined in an earlier month: applies from next month.
-- Any other choice applies from next month and never touches the first-month charge.
-- Mirrored by firstMonthQuote() in src/lib/payments/first-month.ts.
create or replace function public.choose_plan_at(p_package_id uuid, p_personalized_qty integer, p_at timestamptz)
returns public.plan_selections
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_month date := public.bogota_month(p_at);
  v_effective date := (public.bogota_month(p_at) + interval '1 month')::date;
  v_package public.packages;
  v_row public.plan_selections;
  v_last_day integer;
  v_attendance record;
  v_joined_this_month boolean := false;
  v_prorate boolean := false;
begin
  if public.current_app_role() is distinct from 'athlete' then
    raise exception 'choose_plan: only an active athlete can choose her plan' using errcode = '42501';
  end if;

  if p_personalized_qty is null or p_personalized_qty < 0 then
    raise exception 'choose_plan: the personalized quantity must be 0 or more' using errcode = '23514';
  end if;

  select p.* into v_package from public.packages p where p.id = p_package_id;

  if v_package.id is null
     or not v_package.active
     or not public.athlete_has_scope(v_package.discipline_id, v_package.modality, v_package.level) then
    raise exception 'choose_plan: package % is not available for this athlete', p_package_id
      using errcode = '23514';
  end if;

  -- Same lock as create_manual_first_month_charge and set_athlete_group: the first-plan
  -- rule reads her charges and groups.
  perform pg_advisory_xact_lock(hashtext('plan_selections:' || v_uid::text));

  if not exists (select 1 from public.plan_selections s where s.athlete_id = v_uid)
     and not exists (
       select 1 from public.monthly_charges c where c.athlete_id = v_uid and c.period = v_month
     )
  then
    select coalesce(
      (select (s.value)::integer from public.settings s where s.key = 'payment_due_end_day'), 5
    ) into v_last_day;

    select a.* into v_attendance
    from public.first_month_attendance(
      v_uid, v_package.discipline_id, v_package.modality, v_package.level, v_month
    ) a;

    v_joined_this_month := v_attendance.group_id is not null
      and date_trunc('month', v_attendance.join_date)::date = v_month;

    if extract(day from p_at at time zone 'America/Bogota') <= v_last_day
       or (v_joined_this_month and extract(day from v_attendance.join_date) <= v_last_day) then
      v_effective := v_month;
    else
      v_prorate := v_joined_this_month and v_attendance.sessions > 0;
    end if;
  end if;

  insert into public.plan_selections (athlete_id, package_id, personalized_qty, effective_month, created_by)
  values (v_uid, v_package.id, p_personalized_qty, v_effective, v_uid)
  on conflict (athlete_id, effective_month) do update
    set package_id = excluded.package_id,
        personalized_qty = excluded.personalized_qty,
        created_by = excluded.created_by,
        created_at = clock_timestamp()
  returning * into v_row;

  if v_effective = v_month then
    perform public.create_plan_charge(v_uid, v_month);
  elsif v_prorate then
    perform public.create_prorated_charge(
      v_uid, v_month, v_package, v_attendance.group_id, v_attendance.sessions
    );
  end if;

  return v_row;
end;
$$;

comment on function public.choose_plan_at(uuid, integer, timestamptz) is
  'choose_plan at a given instant (ADR-0037 L58 and L59 first-plan rules). Internal: not callable by clients.';

revoke all on function public.choose_plan_at(uuid, integer, timestamptz) from public, anon, authenticated;

comment on function public.choose_plan(uuid, integer) is
  'Athlete chooses package + personalized quantity (ADR-0013). Her first plan applies to the current '
  'month, charged in full right away, when she chooses or joined on days 1 to payment_due_end_day '
  '(setting, default 5; ADR-0037 L58); joining later, the classes left in her group''s schedule are '
  'charged now and the plan applies from next month (L59). Any other choice applies from next month. '
  'Audited through the plan_selections audit trigger.';

notify pgrst, 'reload schema';
