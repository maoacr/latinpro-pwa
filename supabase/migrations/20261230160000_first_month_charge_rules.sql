-- P5, rules approved by the owner on 2026-12-29 (ADR-0037 L64):
--   1. An athlete who joined her group in an earlier month and chooses her first package
--      later is still charged for the month she joined.
--   2. A first-month charge is due 5 days after it is created, not when its month ends.
--
-- Rule 1 charges the month she joined and nothing else: the full package when she joined
-- on days 1 to payment_due_end_day (L58), otherwise the classes left (L59). The current
-- month keeps its own rule (L58) and the months in between are not charged. It needs an
-- athlete without any charge, so a first-month charge written by the admin is
-- never repeated.

-- ---------------------------------------------------------------------------
-- Due date of a first-month charge
-- ---------------------------------------------------------------------------

-- Stored, so the app and any later reminder read the same date. Null for kind plan, due
-- on payment_due_end_day of its month.
alter table public.monthly_charges add column due_on date generated always as (
  case when kind <> 'plan' then (created_at at time zone 'America/Bogota')::date + 5 end
) stored;

comment on column public.monthly_charges.due_on is
  'First-month charges only: last day to pay, 5 days after the charge was created (Bogotá; ADR-0037 '
  'L64). Null for a monthly plan, due on the setting payment_due_end_day.';

-- Same rule as before. due_on is left out of the comparison: a generated column has no
-- value yet in a BEFORE trigger, and it only depends on kind and created_at, which are
-- compared.
create or replace function public.monthly_charges_frozen()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.group_id is not null
     and new.group_id is null
     and to_jsonb(new) - array['group_id', 'due_on'] = to_jsonb(old) - array['group_id', 'due_on']
     and not exists (select 1 from public.groups g where g.id = old.group_id)
  then
    return new;
  end if;

  if old.kind in ('prorated', 'manual_prorated')
     and to_jsonb(new) - array['classes_included', 'total_cop', 'due_on']
       = to_jsonb(old) - array['classes_included', 'total_cop', 'due_on']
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

-- ---------------------------------------------------------------------------
-- First plan
-- ---------------------------------------------------------------------------

-- For her first plan (no selection yet) in a month without a charge:
--   * chosen on days 1 to payment_due_end_day, or chosen later by an athlete who joined
--     her group on those days of this month: applies to this month, full charge now (L58);
--   * otherwise it applies from next month and, if she joined her group this month, the
--     classes left are charged now, unless there are none (L59);
--   * joined in an earlier month and without any charge: that month is charged too (L64);
--   * no group for that package: nothing else is charged.
-- Any other choice applies from next month and never touches the first-month charge.
-- Mirrored by firstMonthCharge() in src/lib/payments/first-month.ts.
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
  v_join_month date;
  v_joined_on_time boolean := false;
  v_first_month date;
  v_first_classes integer;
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

    -- Without a group today there is no join date to go by.
    if v_attendance.group_id is not null then
      v_join_month := date_trunc('month', v_attendance.join_date)::date;
      v_joined_on_time := extract(day from v_attendance.join_date) <= v_last_day;
    end if;

    if extract(day from p_at at time zone 'America/Bogota') <= v_last_day
       or (v_join_month = v_month and v_joined_on_time) then
      v_effective := v_month;
    end if;

    if v_join_month = v_month and v_effective > v_month then
      v_first_month := v_month;
      v_first_classes := v_attendance.sessions;
    elsif v_join_month < v_month
      and not exists (select 1 from public.monthly_charges c where c.athlete_id = v_uid)
    then
      v_first_month := v_join_month;
      if v_joined_on_time then
        v_first_classes := v_package.classes_per_month;
      else
        select a.sessions into v_first_classes
        from public.first_month_attendance(
          v_uid, v_package.discipline_id, v_package.modality, v_package.level, v_join_month
        ) a;
      end if;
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
  end if;

  if v_first_classes > 0 then
    perform public.create_prorated_charge(
      v_uid, v_first_month, v_package, v_attendance.group_id, v_first_classes
    );
  end if;

  return v_row;
end;
$$;

comment on function public.choose_plan_at(uuid, integer, timestamptz) is
  'choose_plan at a given instant (ADR-0037 L58, L59 and L64 first-plan rules). Internal: not callable by clients.';

revoke all on function public.choose_plan_at(uuid, integer, timestamptz) from public, anon, authenticated;

comment on function public.choose_plan(uuid, integer) is
  'Athlete chooses package + personalized quantity (ADR-0013). Her first plan applies to the current '
  'month, charged in full right away, when she chooses or joined on days 1 to payment_due_end_day '
  '(setting, default 5; ADR-0037 L58); joining later, the classes left in her group''s schedule are '
  'charged now and the plan applies from next month (L59). If she joined in an earlier month and has no '
  'charge yet, the month she joined is charged too (L64). Any other choice applies from next month. '
  'Audited through the plan_selections audit trigger.';

notify pgrst, 'reload schema';
