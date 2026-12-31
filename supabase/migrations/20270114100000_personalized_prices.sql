-- The admin changes the price of a personalized class and its bundles (log L93).
--
-- ADR-0009  Unit price (setting personalized_unit_price_cop) and bundles of X classes with a
--           better price per class (personalized_tiers). Editing a price never changes a charge
--           already created.
-- ADR-0037  A month costs unit price x quantity, unless an active bundle has exactly that
--           quantity. The price is frozen when the charge is created.
--
-- The tables, their RLS (only an active admin writes) and their audit exist since the catalog.
-- This adds the rules that no screen can skip, so a price can never break the monthly charge:
--   * limits, so the total of a month always fits and a typo of several zeros is refused;
--   * an active bundle always costs less than its classes one by one (owner, L14: "para que a la
--     deportista le haga ir más económico").

-- The stepper of the athlete goes from 1 to 99 classes; choose_plan() took any quantity.
alter table public.plan_selections
  add constraint plan_selections_personalized_qty_max check (personalized_qty <= 99);

alter table public.personalized_tiers
  add constraint personalized_tiers_quantity_max check (quantity <= 99);

-- ---------------------------------------------------------------------------
-- Limits of the unit price, and bundles that stop being cheaper
-- ---------------------------------------------------------------------------

-- Runs after settings_before_write (triggers go by name), which already checked an integer of 1
-- or more. The update holds the row of the setting, so a bundle saved at the same time waits.
create function public.settings_personalized_unit_price()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_unit integer := (new.value)::integer;
  v_quantity integer;
begin
  if v_unit > 1000000 then
    raise exception 'settings: personalized_unit_price_cop must be 1000000 or less' using errcode = '23514';
  end if;

  select t.quantity into v_quantity
  from public.personalized_tiers t
  where t.active and t.price_cop >= v_unit * t.quantity
  order by t.quantity
  limit 1;

  if v_quantity is not null then
    raise exception 'personalized_prices: the bundle of % classes would not be cheaper', v_quantity
      using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function public.settings_personalized_unit_price() from public, anon, authenticated;

create trigger settings_personalized_unit_price
  before insert or update on public.settings
  for each row
  when (new.key = 'personalized_unit_price_cop')
  execute function public.settings_personalized_unit_price();

-- An inactive bundle is not offered or charged, so it is only checked when it comes back.
create function public.personalized_tiers_cheaper()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_unit bigint;
begin
  -- Shares the lock of the setting: the unit price cannot change until this is saved.
  select (s.value)::bigint into v_unit
  from public.settings s
  where s.key = 'personalized_unit_price_cop'
  for share;

  if new.price_cop >= v_unit * new.quantity then
    raise exception 'personalized_prices: a bundle of % classes must cost less than %',
      new.quantity, v_unit * new.quantity
      using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function public.personalized_tiers_cheaper() from public, anon, authenticated;

create trigger personalized_tiers_cheaper
  before insert or update on public.personalized_tiers
  for each row
  when (new.active)
  execute function public.personalized_tiers_cheaper();

-- ---------------------------------------------------------------------------
-- Who pays another price after a change
-- ---------------------------------------------------------------------------

-- How many athletes will be charged each quantity next month: the active ones, with the plan in
-- force then (create_monthly_charges reads the same). The admin sees it before saving a price.
create function public.personalized_quantities_next_month()
returns table (quantity integer, athletes integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'personalized_quantities_next_month: only an active admin' using errcode = '42501';
  end if;

  return query
    select plan.personalized_qty, count(*)::integer
    from public.profiles p
    cross join lateral public.plan_in_force(
      p.id, (public.bogota_month(now()) + interval '1 month')::date
    ) plan
    where p.role = 'athlete' and p.status = 'active' and plan.personalized_qty > 0
    group by plan.personalized_qty
    order by plan.personalized_qty;
end;
$$;

comment on function public.personalized_quantities_next_month() is
  'Admin: active athletes per quantity of personalized classes in the plan of next month, to say '
  'who pays another price before it is saved (ADR-0009, log L93).';

revoke all on function public.personalized_quantities_next_month() from public, anon;
grant execute on function public.personalized_quantities_next_month() to authenticated;

comment on table public.personalized_tiers is
  'Personalized-class bundles (ADR-0009): quantity (2 to 99) of classes and total price in COP. An '
  'active one always costs less than its classes one by one (log L93). The single-class price is the '
  'setting personalized_unit_price_cop, never a tier.';

notify pgrst, 'reload schema';
