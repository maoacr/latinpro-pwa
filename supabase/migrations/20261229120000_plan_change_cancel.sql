-- Cancel a scheduled plan change (P2 / S2).
--
-- ADR-0013  Every month the athlete can change plan and personalized quantity, effective
--           for the next month; the selection carries over until changed.
-- ADR-0036  The plan change is direct (no request to the admin); the "Mi plan · cambio
--           programado" screen lets the athlete cancel the change before it applies.
-- ADR-0037 L57/L58  choose_plan() writes a change as the selection of next month.
--
-- Athletes cannot delete plan_selections (RLS: admin only), so the cancellation goes
-- through this SECURITY DEFINER function. Deleting the scheduled selection leaves the
-- plan in force, which carries over. A scheduled FIRST plan (no plan in force) is not a
-- change and cannot be cancelled: the athlete would be left without a plan. Audited by
-- the plan_selections audit trigger (action delete, actor = the athlete).
--   42501  caller is not an active athlete
--   23514  no plan in force to keep (the scheduled selection is her first plan)
--   P0002  no scheduled change

create function public.cancel_plan_change()
returns date
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_month date := public.bogota_month(now());
  v_cancelled date;
begin
  if public.current_app_role() is distinct from 'athlete' then
    raise exception 'cancel_plan_change: only an active athlete can cancel her plan change' using errcode = '42501';
  end if;

  -- Same lock as choose_plan_at and create_manual_first_month_charge_at.
  perform pg_advisory_xact_lock(hashtext('plan_selections:' || v_uid::text));

  if not exists (
    select 1 from public.plan_selections s
    where s.athlete_id = v_uid and s.effective_month > v_month
  ) then
    raise exception 'cancel_plan_change: there is no scheduled plan change' using errcode = 'P0002';
  end if;

  if not exists (
    select 1 from public.plan_selections s
    where s.athlete_id = v_uid and s.effective_month <= v_month
  ) then
    raise exception 'cancel_plan_change: the scheduled plan is the first one, there is no plan to keep'
      using errcode = '23514';
  end if;

  with cancelled as (
    delete from public.plan_selections s
    where s.athlete_id = v_uid and s.effective_month > v_month
    returning s.effective_month
  )
  select min(c.effective_month) into v_cancelled from cancelled c;

  return v_cancelled;
end;
$$;

comment on function public.cancel_plan_change() is
  'Athlete cancels her scheduled plan change (ADR-0013, ADR-0036): deletes her selections '
  'effective after the current Bogotá month and keeps the plan in force. A scheduled first '
  'plan cannot be cancelled. Returns the month of the cancelled change. Audited through the '
  'plan_selections audit trigger.';

revoke all on function public.cancel_plan_change() from public, anon;
grant execute on function public.cancel_plan_change() to authenticated, service_role;

notify pgrst, 'reload schema';
