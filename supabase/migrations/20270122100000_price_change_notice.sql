-- One more notice (owner, L98): a new price changes what an athlete pays.
--
-- ADR-0009  A charge keeps the prices it was created with; a new price counts from the next one.
-- ADR-0013  The plan in force next month is the one that is charged then.
-- ADR-0039  A notice is written in the same transaction as the change it tells.
--
-- It tells the total of the month, whatever moved it: her package, the price of a personalized
-- class or a bundle. As the notices of 20270112100000, it waits notice_settle_time() after the
-- last change; prices changed meanwhile join it, and back to the total it was there is no notice.

alter type public.notice_kind add value 'plan_price_changed';

-- {"from": first month with the new total, "wasCop", "totalCop"}
--
-- p_was is what was different before the change, already saved:
--   {"package": {"id", "priceCop"}}, {"unitPriceCop"} or {"bundles": {quantity: price, or null
--   when it was not offered}}.
-- The total is the one create_plan_charge() freezes.
create function public.tell_plan_prices(p_was jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_next date := (public.bogota_month(now()) + interval '1 month')::date;
  v_unit integer;
begin
  -- Two prices saved at the same time: the second one counts from the total the first one left.
  perform pg_advisory_xact_lock(hashtext('plan_price_notices'));
  select (s.value)::integer into v_unit from public.settings s where s.key = 'personalized_unit_price_cop';

  with plan as (
    select p.id as athlete_id, month.charged as from_month, s.package_id, s.personalized_qty as quantity
    from public.profiles p
    -- Who already has a charge for next month (her first one, by hand) pays the new price later.
    cross join lateral (
      select case when exists (
        select 1 from public.monthly_charges c where c.athlete_id = p.id and c.period = v_next
      ) then (v_next + interval '1 month')::date else v_next end as charged
    ) month
    cross join lateral public.plan_in_force(p.id, month.charged) s
    where p.role = 'athlete' and p.status = 'active' and s.id is not null
  ),
  total as (
    select plan.athlete_id, plan.from_month,
           k.price_cop + case
             when plan.quantity = 0 then 0
             else coalesce(t.price_cop, v_unit * plan.quantity)
           end as now_cop,
           case when p_was #>> '{package,id}' = k.id::text then (p_was #>> '{package,priceCop}')::integer else k.price_cop end
           + case
             when plan.quantity = 0 then 0
             else coalesce(
               case when p_was -> 'bundles' ? plan.quantity::text
                 then (p_was -> 'bundles' ->> plan.quantity::text)::integer
                 else t.price_cop
               end,
               coalesce((p_was ->> 'unitPriceCop')::integer, v_unit) * plan.quantity
             )
           end as was_cop
    from plan
    join public.packages k on k.id = plan.package_id
    left join public.personalized_tiers t on t.quantity = plan.quantity and t.active
  ),
  changed as (
    select * from total where now_cop <> was_cop
  ),
  joined as (
    update public.notices n
    set data = n.data || jsonb_build_object('totalCop', changed.now_cop),
        created_at = now(), read_at = null, push_after = now() + public.notice_settle_time()
    from changed
    where n.profile_id = changed.athlete_id and n.kind = 'plan_price_changed' and n.push_status = 'pending'
      and n.data ->> 'from' = changed.from_month::text
    returning n.profile_id
  )
  insert into public.notices (profile_id, kind, data, event_key, push_after)
  select changed.athlete_id, 'plan_price_changed',
         jsonb_build_object('from', changed.from_month, 'wasCop', changed.was_cop, 'totalCop', changed.now_cop),
         'plan_price_changed:' || gen_random_uuid(), now() + public.notice_settle_time()
  from changed
  where changed.athlete_id not in (select joined.profile_id from joined);

  delete from public.notices n
  where n.kind = 'plan_price_changed' and n.push_status = 'pending' and n.data -> 'totalCop' = n.data -> 'wasCop';
end;
$$;

revoke all on function public.tell_plan_prices(jsonb) from public, anon, authenticated;

create function public.packages_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.tell_plan_prices(jsonb_build_object(
    'package', jsonb_build_object('id', old.id, 'priceCop', old.price_cop)
  ));
  return null;
end;
$$;

create trigger packages_notify
  after update of price_cop on public.packages
  for each row when (old.price_cop is distinct from new.price_cop)
  execute function public.packages_notify();

create function public.settings_notify_unit_price()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.tell_plan_prices(jsonb_build_object('unitPriceCop', old.value));
  return null;
end;
$$;

create trigger settings_notify_unit_price
  after update of value on public.settings
  for each row when (new.key = 'personalized_unit_price_cop' and old.value is distinct from new.value)
  execute function public.settings_notify_unit_price();

-- An inactive bundle is not charged: its quantity costs the price of a class each.
create function public.personalized_tiers_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_was jsonb := '{}';
begin
  if tg_op <> 'DELETE' and new.active then
    v_was := jsonb_build_object(new.quantity, null);
  end if;
  if tg_op <> 'INSERT' and old.active then
    v_was := v_was || jsonb_build_object(old.quantity, old.price_cop);
  end if;
  if v_was <> '{}' then
    perform public.tell_plan_prices(jsonb_build_object('bundles', v_was));
  end if;
  return null;
end;
$$;

create trigger personalized_tiers_notify
  after insert or delete or update of quantity, price_cop, active on public.personalized_tiers
  for each row execute function public.personalized_tiers_notify();

-- She chose another plan, or kept hers, before the phone was told: "Mi plan" shows her the total
-- as soon as she saves it, and the amounts of the notice are no longer the ones of her plan.
create function public.plan_selections_untell_prices()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.notices n
  where n.profile_id = coalesce(new.athlete_id, old.athlete_id)
    and n.kind = 'plan_price_changed' and n.push_status = 'pending';
  return null;
end;
$$;

create trigger plan_selections_untell_prices
  after insert or update or delete on public.plan_selections
  for each row execute function public.plan_selections_untell_prices();

revoke all on function public.packages_notify() from public, anon, authenticated;
revoke all on function public.settings_notify_unit_price() from public, anon, authenticated;
revoke all on function public.personalized_tiers_notify() from public, anon, authenticated;
revoke all on function public.plan_selections_untell_prices() from public, anon, authenticated;

notify pgrst, 'reload schema';
