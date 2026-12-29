-- Plans, monthly charges, payments and personalized-class credits (P1 / S1).
--
-- ADR-0009  Packages grant X classes per month; personalized classes are charged on top
--           with a configurable unit price and admin bundles (tiers). The price is frozen
--           on the charge; editing a package or price never changes past charges.
-- ADR-0012  Payment flow Pendiente -> (receipt) Por confirmar -> (admin) Confirmado; the
--           admin rejects with a mandatory reason back to Pendiente. The system stores the
--           date the athlete registered the payment, amount, period, receipt and the status
--           history (who and when). Receipts are private files.
-- ADR-0013  The athlete picks her package and personalized quantity; changes apply from
--           the next month and the selection carries over until changed. Personalized
--           classes bought become credit for the month; the admin schedules them.
-- ADR-0014  Receipts live in a private Storage bucket; the database keeps only metadata
--           (owner, type, size, checksum, upload date, expiry); retention in months
--           (setting receipt_retention_months). Deleting the file never deletes the payment.
-- ADR-0028  Scheduled jobs run with pg_cron; jobs are idempotent and logged.
-- ADR-0036  Coaches do not see payments. Business values are settings.
-- ADR-0037  Manual payment without receipt: flagged, audited (who, when, why). Only the
--           admin cancels classes; cancelling returns the personalized credit, usable in
--           the same or the next month; a class lost to absence returns nothing. The
--           monthly charge is created on day 1 from the plan in force with frozen prices.
-- ADR-0011  Dates are local America/Bogota (UTC-5 all year, no DST).
--
-- Writes to charges and payments go only through the SECURITY DEFINER functions below;
-- clients only read (RLS: athlete own rows, admin all, coach none).

-- ---------------------------------------------------------------------------
-- Types and helpers
-- ---------------------------------------------------------------------------

create type public.payment_status as enum ('pending', 'to_confirm', 'confirmed');

comment on type public.payment_status is
  'Payment status (ADR-0012): pending = Pendiente, to_confirm = Por confirmar, confirmed = Confirmado. '
  'A rejection returns to pending.';

create type public.credit_entry_kind as enum ('purchased', 'scheduled', 'returned', 'absence_lost', 'expired');

comment on type public.credit_entry_kind is
  'Personalized credits ledger (ADR-0013, ADR-0037): purchased (monthly charge), scheduled (admin '
  'books a class), returned (admin cancelled the class), absence_lost (class held, athlete absent), '
  'expired (record written at month close; availability is computed, see personalized_credit_balance).';

-- First day of the America/Bogota month of an instant.
create function public.bogota_month(p_at timestamptz)
returns date
language sql
stable
set search_path = ''
as $$
  select date_trunc('month', p_at at time zone 'America/Bogota')::date;
$$;

comment on function public.bogota_month(timestamptz) is
  'First day of the America/Bogota month containing the instant (ADR-0011).';

revoke all on function public.bogota_month(timestamptz) from public, anon;
grant execute on function public.bogota_month(timestamptz) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- plan_selections
-- ---------------------------------------------------------------------------

create table public.plan_selections (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.profiles (id) on delete cascade,
  package_id uuid not null references public.packages (id) on delete restrict,
  personalized_qty integer not null default 0,
  effective_month date not null,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),

  constraint plan_selections_personalized_qty_non_negative check (personalized_qty >= 0),
  constraint plan_selections_effective_month_first_day check (extract(day from effective_month) = 1),
  constraint plan_selections_athlete_month_unique unique (athlete_id, effective_month)
);

comment on table public.plan_selections is
  'Athlete plan per month (ADR-0013): package + personalized quantity. The plan in force for a '
  'month is the latest selection with effective_month <= that month (it carries over until '
  'changed). Athletes write through choose_plan(); admins directly.';
comment on column public.plan_selections.effective_month is
  'First day of the month from which the selection applies. One selection per athlete and month.';

create index plan_selections_athlete_month_idx
  on public.plan_selections (athlete_id, effective_month desc);

create function public.plan_selections_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_profile_role(new.athlete_id, 'athlete', false, 'plan_selections');
  return new;
end;
$$;

revoke all on function public.plan_selections_before_write() from public, anon, authenticated;

create trigger plan_selections_before_write
  before insert or update of athlete_id on public.plan_selections
  for each row execute function public.plan_selections_before_write();

create trigger plan_selections_audit
  after insert or update or delete on public.plan_selections
  for each row execute function public.audit_row_write();

-- Plan in force for a month (any day of it). SECURITY INVOKER: callers see only the
-- selections their RLS allows.
create function public.plan_in_force(p_athlete_id uuid, p_month date)
returns public.plan_selections
language sql
stable
set search_path = ''
as $$
  select s.*
  from public.plan_selections s
  where s.athlete_id = p_athlete_id
    and s.effective_month <= date_trunc('month', p_month)::date
  order by s.effective_month desc
  limit 1;
$$;

comment on function public.plan_in_force(uuid, date) is
  'Latest plan selection with effective_month <= the month of p_month (ADR-0013).';

revoke all on function public.plan_in_force(uuid, date) from public, anon;
grant execute on function public.plan_in_force(uuid, date) to authenticated, service_role;

-- The athlete (her session) picks a package of her modality/level and a personalized
-- quantity. Her first plan is in force from the current month (she has none to change);
-- every later choice applies from next month and replaces a choice already scheduled
-- for next month.
--   42501  caller is not an active athlete
--   23514  negative quantity, or the package is unknown, inactive or not hers
create function public.choose_plan(p_package_id uuid, p_personalized_qty integer)
returns public.plan_selections
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_month date := public.bogota_month(now());
  v_effective date;
  v_package public.packages;
  v_row public.plan_selections;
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

  perform pg_advisory_xact_lock(hashtext('plan_selections:' || v_uid::text));

  if exists (
    select 1 from public.plan_selections s
    where s.athlete_id = v_uid and s.effective_month <= v_month
  ) then
    v_effective := (v_month + interval '1 month')::date;
  else
    v_effective := v_month;
  end if;

  insert into public.plan_selections (athlete_id, package_id, personalized_qty, effective_month, created_by)
  values (v_uid, v_package.id, p_personalized_qty, v_effective, v_uid)
  on conflict (athlete_id, effective_month) do update
    set package_id = excluded.package_id,
        personalized_qty = excluded.personalized_qty,
        created_by = excluded.created_by,
        created_at = clock_timestamp()
  returning * into v_row;

  return v_row;
end;
$$;

comment on function public.choose_plan(uuid, integer) is
  'Athlete chooses package + personalized quantity (ADR-0013): first plan from the current month, '
  'later changes from next month. Audited through the plan_selections audit trigger.';

revoke all on function public.choose_plan(uuid, integer) from public, anon;
grant execute on function public.choose_plan(uuid, integer) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- monthly_charges (immutable snapshot)
-- ---------------------------------------------------------------------------

create table public.monthly_charges (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.profiles (id) on delete cascade,
  period date not null,
  plan_selection_id uuid references public.plan_selections (id) on delete set null,
  package_id uuid not null references public.packages (id) on delete restrict,
  package_name text not null,
  package_classes_per_month integer not null,
  package_price_cop integer not null,
  personalized_qty integer not null default 0,
  personalized_unit_price_cop integer not null,
  personalized_tier_id uuid references public.personalized_tiers (id) on delete set null,
  personalized_amount_cop integer not null default 0,
  total_cop integer not null,
  created_at timestamptz not null default now(),

  constraint monthly_charges_period_first_day check (extract(day from period) = 1),
  constraint monthly_charges_athlete_period_unique unique (athlete_id, period),
  constraint monthly_charges_amounts_non_negative check (
    package_price_cop >= 0 and personalized_qty >= 0 and personalized_amount_cop >= 0
    and personalized_unit_price_cop >= 0
  ),
  constraint monthly_charges_no_personalized_no_amount check (personalized_qty > 0 or personalized_amount_cop = 0),
  constraint monthly_charges_total check (total_cop = package_price_cop + personalized_amount_cop)
);

comment on table public.monthly_charges is
  'One charge per athlete and month, created on day 1 by create_monthly_charges() from the plan '
  'in force (ADR-0037). Package and personalized prices are frozen snapshots (ADR-0009): rows '
  'cannot be updated.';
comment on column public.monthly_charges.personalized_amount_cop is
  'Price of the personalized classes: the active tier with exactly personalized_qty classes, '
  'otherwise personalized_unit_price_cop x personalized_qty (ADR-0013 open question).';

create index monthly_charges_period_idx on public.monthly_charges (period);

create function public.monthly_charges_frozen()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'monthly_charges: a charge cannot be changed once created (prices are frozen)'
    using errcode = '42501';
end;
$$;

revoke all on function public.monthly_charges_frozen() from public, anon, authenticated;

create trigger monthly_charges_frozen
  before update on public.monthly_charges
  for each row execute function public.monthly_charges_frozen();

-- ---------------------------------------------------------------------------
-- payments
-- ---------------------------------------------------------------------------

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  charge_id uuid not null unique references public.monthly_charges (id) on delete cascade,
  athlete_id uuid not null references public.profiles (id) on delete cascade,
  status public.payment_status not null default 'pending',
  manual boolean not null default false,
  manual_note text,
  receipt_path text,
  receipt_mime_type text,
  receipt_size_bytes bigint,
  receipt_checksum text,
  receipt_expires_at timestamptz,
  receipt_deleted_at timestamptz,
  submitted_at timestamptz,
  rejection_reason text,
  confirmed_by uuid references public.profiles (id) on delete set null,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint payments_confirmed_at_rule check ((status = 'confirmed') = (confirmed_at is not null)),
  constraint payments_manual_rule check (
    not manual or (status = 'confirmed' and nullif(btrim(manual_note), '') is not null)
  ),
  constraint payments_manual_note_only_manual check (manual or manual_note is null),
  constraint payments_to_confirm_has_receipt check (
    status <> 'to_confirm' or (receipt_path is not null and submitted_at is not null)
  )
);

comment on table public.payments is
  'Payment of a monthly charge (ADR-0012): pending -> to_confirm (athlete uploads the receipt) -> '
  'confirmed (admin); rejection with reason -> pending; manual confirmation without receipt '
  '(ADR-0037). Changed only through submit_payment_receipt, confirm_payment, reject_payment and '
  'confirm_manual_payment; every change is in payment_events and audit_log.';
comment on column public.payments.receipt_path is
  'Object name in the private Storage bucket receipts: {athlete_id}/... (ADR-0014).';
comment on column public.payments.receipt_expires_at is
  'submitted_at + setting receipt_retention_months: the retention job deletes the file after it '
  '(ADR-0014) and sets receipt_deleted_at; the payment record stays.';
comment on column public.payments.submitted_at is
  'When the athlete registered the payment (uploaded the receipt) (ADR-0012).';
comment on column public.payments.rejection_reason is
  'Reason of the last rejection, shown to the athlete; cleared when she submits a new receipt.';
comment on column public.payments.manual is
  'Confirmed by the admin without a receipt (ADR-0037); the UI shows a warning.';

create index payments_athlete_idx on public.payments (athlete_id);
create index payments_status_idx on public.payments (status);

-- The payment belongs to the athlete of its charge.
create function public.payments_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select c.athlete_id into new.athlete_id from public.monthly_charges c where c.id = new.charge_id;
  return new;
end;
$$;

revoke all on function public.payments_before_insert() from public, anon, authenticated;

create trigger payments_before_insert
  before insert on public.payments
  for each row execute function public.payments_before_insert();

create trigger payments_set_updated_at
  before update on public.payments
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- payment_events (append-only)
-- ---------------------------------------------------------------------------

create table public.payment_events (
  id bigint generated always as identity primary key,
  payment_id uuid not null references public.payments (id) on delete cascade,
  from_status public.payment_status,
  to_status public.payment_status not null,
  action text not null,
  reason text,
  receipt_path text,
  actor_id uuid,
  at timestamptz not null default clock_timestamp(),

  constraint payment_events_action check (
    action in ('created', 'receipt_submitted', 'confirmed', 'rejected', 'manual_confirmed')
  )
);

comment on table public.payment_events is
  'Status history of a payment (ADR-0012): from/to status, reason (rejection reason or manual '
  'note), receipt at that moment, actor (null = system) and time. Append-only.';
comment on column public.payment_events.actor_id is
  'auth.uid() of who made the change; null for the monthly charge job. No FK so history survives.';

create index payment_events_payment_idx on public.payment_events (payment_id, id);

-- Rejects updates and truncates always, and deletes while the payment exists (deleting
-- an account cascades through its charges and payments first).
create function public.payment_events_append_only()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and not exists (
    select 1 from public.payments p where p.id = old.payment_id
  ) then
    return old;
  end if;
  raise exception 'payment_events are append-only' using errcode = '42501';
end;
$$;

revoke all on function public.payment_events_append_only() from public, anon, authenticated;

create trigger payment_events_no_update_delete
  before update or delete on public.payment_events
  for each row execute function public.payment_events_append_only();

create trigger payment_events_no_truncate
  before truncate on public.payment_events
  for each statement execute function public.payment_events_append_only();

-- Records a payment status change in payment_events and audit_log. Internal: called by
-- the SECURITY DEFINER functions only.
create function public.payment_record_event(
  p_payment public.payments,
  p_from public.payment_status,
  p_action text,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.payment_events (payment_id, from_status, to_status, action, reason, receipt_path, actor_id)
  values (p_payment.id, p_from, p_payment.status, p_action, p_reason, p_payment.receipt_path, (select auth.uid()));

  if p_action <> 'created' then
    insert into public.audit_log (actor_id, action, entity, entity_id, details)
    values (
      (select auth.uid()),
      'payment.' || p_action,
      'payments',
      p_payment.id::text,
      jsonb_strip_nulls(jsonb_build_object(
        'athlete_id', p_payment.athlete_id,
        'charge_id', p_payment.charge_id,
        'from', p_from,
        'to', p_payment.status,
        'reason', case when p_action = 'rejected' then p_reason end,
        'note', case when p_action = 'manual_confirmed' then p_reason end,
        'receipt_path', p_payment.receipt_path
      ))
    );
  end if;
end;
$$;

revoke all on function public.payment_record_event(public.payments, public.payment_status, text, text)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Status transitions
-- ---------------------------------------------------------------------------

-- The athlete submits the receipt she uploaded to receipts/{her id}/... :
-- pending -> to_confirm. Stores the file metadata and its retention expiry.
--   42501  caller is not an active athlete
--   P0002  unknown payment or not hers
--   23514  not pending, path outside her folder, file missing or not an image/PDF
create function public.submit_payment_receipt(p_payment_id uuid, p_receipt_path text)
returns public.payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_payment public.payments;
  v_metadata jsonb;
  v_months integer;
  v_from public.payment_status;
begin
  if public.current_app_role() is distinct from 'athlete' then
    raise exception 'submit_payment_receipt: only the athlete submits her receipt' using errcode = '42501';
  end if;

  select p.* into v_payment from public.payments p where p.id = p_payment_id for update;

  if v_payment.id is null or v_payment.athlete_id <> v_uid then
    raise exception 'submit_payment_receipt: payment % not found', p_payment_id using errcode = 'P0002';
  end if;

  if v_payment.status <> 'pending' then
    raise exception 'submit_payment_receipt: only a pending payment accepts a receipt' using errcode = '23514';
  end if;

  if p_receipt_path is null or split_part(p_receipt_path, '/', 1) <> v_uid::text then
    raise exception 'submit_payment_receipt: the receipt must be in the athlete''s own folder'
      using errcode = '23514';
  end if;

  select o.metadata into v_metadata
  from storage.objects o
  where o.bucket_id = 'receipts' and o.name = p_receipt_path;

  if not found then
    raise exception 'submit_payment_receipt: receipt file % not found', p_receipt_path using errcode = '23514';
  end if;

  if coalesce(v_metadata ->> 'mimetype', '') not in ('image/webp', 'image/jpeg', 'image/png', 'application/pdf') then
    raise exception 'submit_payment_receipt: the receipt must be an image or a PDF' using errcode = '23514';
  end if;

  select (s.value)::integer into v_months from public.settings s where s.key = 'receipt_retention_months';

  v_from := v_payment.status;

  update public.payments p
  set status = 'to_confirm',
      receipt_path = p_receipt_path,
      receipt_mime_type = v_metadata ->> 'mimetype',
      receipt_size_bytes = (v_metadata ->> 'size')::bigint,
      receipt_checksum = v_metadata ->> 'eTag',
      submitted_at = now(),
      receipt_expires_at = now() + make_interval(months => coalesce(v_months, 12)),
      receipt_deleted_at = null,
      rejection_reason = null
  where p.id = v_payment.id
  returning * into v_payment;

  perform public.payment_record_event(v_payment, v_from, 'receipt_submitted', null);
  return v_payment;
end;
$$;

-- The admin confirms a payment to confirm: to_confirm -> confirmed.
--   42501  caller is not an active admin
--   P0002  unknown payment
--   23514  not to_confirm
create function public.confirm_payment(p_payment_id uuid)
returns public.payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments;
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'confirm_payment: only an admin can confirm a payment' using errcode = '42501';
  end if;

  select p.* into v_payment from public.payments p where p.id = p_payment_id for update;

  if v_payment.id is null then
    raise exception 'confirm_payment: payment % not found', p_payment_id using errcode = 'P0002';
  end if;

  if v_payment.status <> 'to_confirm' then
    raise exception 'confirm_payment: only a payment to confirm can be confirmed' using errcode = '23514';
  end if;

  update public.payments p
  set status = 'confirmed', confirmed_by = (select auth.uid()), confirmed_at = now()
  where p.id = v_payment.id
  returning * into v_payment;

  perform public.payment_record_event(v_payment, 'to_confirm', 'confirmed', null);
  return v_payment;
end;
$$;

-- The admin rejects a receipt with a mandatory reason: to_confirm -> pending.
--   42501  caller is not an active admin
--   23514  blank reason, or not to_confirm
--   P0002  unknown payment
create function public.reject_payment(p_payment_id uuid, p_reason text)
returns public.payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'reject_payment: only an admin can reject a payment' using errcode = '42501';
  end if;

  if v_reason is null then
    raise exception 'reject_payment: a reason is required' using errcode = '23514';
  end if;

  select p.* into v_payment from public.payments p where p.id = p_payment_id for update;

  if v_payment.id is null then
    raise exception 'reject_payment: payment % not found', p_payment_id using errcode = 'P0002';
  end if;

  if v_payment.status <> 'to_confirm' then
    raise exception 'reject_payment: only a payment to confirm can be rejected' using errcode = '23514';
  end if;

  update public.payments p
  set status = 'pending', rejection_reason = v_reason
  where p.id = v_payment.id
  returning * into v_payment;

  perform public.payment_record_event(v_payment, 'to_confirm', 'rejected', v_reason);
  return v_payment;
end;
$$;

-- The admin registers a payment without a receipt (e.g. cash) with a mandatory note:
-- pending -> confirmed, manual = true (ADR-0037).
--   42501  caller is not an active admin
--   23514  blank note, or not pending
--   P0002  unknown payment
create function public.confirm_manual_payment(p_payment_id uuid, p_note text)
returns public.payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'confirm_manual_payment: only an admin can register a manual payment' using errcode = '42501';
  end if;

  if v_note is null then
    raise exception 'confirm_manual_payment: a note is required' using errcode = '23514';
  end if;

  select p.* into v_payment from public.payments p where p.id = p_payment_id for update;

  if v_payment.id is null then
    raise exception 'confirm_manual_payment: payment % not found', p_payment_id using errcode = 'P0002';
  end if;

  if v_payment.status <> 'pending' then
    raise exception 'confirm_manual_payment: only a pending payment can be confirmed manually'
      using errcode = '23514';
  end if;

  update public.payments p
  set status = 'confirmed', manual = true, manual_note = v_note,
      confirmed_by = (select auth.uid()), confirmed_at = now(), rejection_reason = null
  where p.id = v_payment.id
  returning * into v_payment;

  perform public.payment_record_event(v_payment, 'pending', 'manual_confirmed', v_note);
  return v_payment;
end;
$$;

revoke all on function public.submit_payment_receipt(uuid, text) from public, anon;
revoke all on function public.confirm_payment(uuid) from public, anon;
revoke all on function public.reject_payment(uuid, text) from public, anon;
revoke all on function public.confirm_manual_payment(uuid, text) from public, anon;
grant execute on function public.submit_payment_receipt(uuid, text) to authenticated, service_role;
grant execute on function public.confirm_payment(uuid) to authenticated, service_role;
grant execute on function public.reject_payment(uuid, text) to authenticated, service_role;
grant execute on function public.confirm_manual_payment(uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- personalized_credit_entries (append-only ledger)
-- ---------------------------------------------------------------------------

create table public.personalized_credit_entries (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.profiles (id) on delete cascade,
  period date not null,
  kind public.credit_entry_kind not null,
  quantity integer not null,
  class_session_id uuid,
  charge_id uuid references public.monthly_charges (id) on delete cascade,
  reason text,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),

  constraint personalized_credit_entries_period_first_day check (extract(day from period) = 1),
  constraint personalized_credit_entries_quantity_positive check (quantity > 0),
  constraint personalized_credit_entries_returned_reason check (
    kind <> 'returned' or nullif(btrim(reason), '') is not null
  )
);

comment on table public.personalized_credit_entries is
  'Personalized-class credits ledger (ADR-0013, ADR-0037). Quantities are positive; the kind gives '
  'the effect. Availability is personalized_credit_balance(). Append-only.';
comment on column public.personalized_credit_entries.period is
  'Month of the entry: purchase month, month of the scheduled class, or month of the cancelled '
  'class for returned credits (usable that month and the next).';
comment on column public.personalized_credit_entries.class_session_id is
  'Class concerned (scheduled, returned, absence_lost). No FK yet: class sessions come with the '
  'scheduling task.';
comment on column public.personalized_credit_entries.reason is
  'Required for returned credits (the admin cancellation reason, ADR-0037).';

create index personalized_credit_entries_athlete_period_idx
  on public.personalized_credit_entries (athlete_id, period);
create unique index personalized_credit_entries_purchase_per_charge_idx
  on public.personalized_credit_entries (charge_id) where kind = 'purchased';

-- Credit balance of an athlete for a month. Credits are consumed earliest-expiry first:
--   purchased(M) is usable only in M; returned(M) in M and M+1 (ADR-0037, L52).
-- For each month from the athlete's first entry: the credits expiring in M (carried-in
-- returned credits + purchased(M)) are used first, then returned(M); the unused part of
-- returned(M) carries to M+1, everything else expires at month close.
--   available = max(carried_in + purchased - scheduled, 0) + returned credits left
-- absence_lost and expired entries do not change availability (the scheduled credit is
-- already consumed; expiry is computed). SECURITY INVOKER: RLS limits the entries read.
create function public.personalized_credit_balance(p_athlete_id uuid, p_month date)
returns table (
  period date,
  purchased integer,
  scheduled integer,
  returned integer,
  absence_lost integer,
  carried_in integer,
  available integer
)
language sql
stable
set search_path = ''
as $$
  with recursive
  target as (
    select date_trunc('month', p_month)::date as period
  ),
  totals as (
    select e.period,
      coalesce(sum(e.quantity) filter (where e.kind = 'purchased'), 0)::integer as purchased,
      coalesce(sum(e.quantity) filter (where e.kind = 'scheduled'), 0)::integer as scheduled,
      coalesce(sum(e.quantity) filter (where e.kind = 'returned'), 0)::integer as returned,
      coalesce(sum(e.quantity) filter (where e.kind = 'absence_lost'), 0)::integer as absence_lost
    from public.personalized_credit_entries e
    where e.athlete_id = p_athlete_id
      and e.period <= (select t.period from target t)
    group by e.period
  ),
  months as (
    select m::date as period
    from generate_series(
      (select min(t.period) from totals t),
      (select t.period from target t),
      interval '1 month'
    ) m
  ),
  monthly as (
    select m.period,
      coalesce(t.purchased, 0) as purchased,
      coalesce(t.scheduled, 0) as scheduled,
      coalesce(t.returned, 0) as returned,
      coalesce(t.absence_lost, 0) as absence_lost
    from months m
    left join totals t on t.period = m.period
  ),
  walk as (
    select m.period, 0 as carried_in,
      m.returned - least(m.returned, greatest(m.scheduled - m.purchased, 0)) as returned_left
    from monthly m
    where m.period = (select min(x.period) from monthly x)
    union all
    select n.period, w.returned_left,
      n.returned - least(n.returned, greatest(n.scheduled - (w.returned_left + n.purchased), 0))
    from walk w
    join monthly n on n.period = (w.period + interval '1 month')::date
  )
  select t.period,
    coalesce(m.purchased, 0),
    coalesce(m.scheduled, 0),
    coalesce(m.returned, 0),
    coalesce(m.absence_lost, 0),
    coalesce(w.carried_in, 0),
    coalesce(greatest(w.carried_in + m.purchased - m.scheduled, 0) + w.returned_left, 0)
  from target t
  left join monthly m on m.period = t.period
  left join walk w on w.period = t.period;
$$;

comment on function public.personalized_credit_balance(uuid, date) is
  'Personalized credits of an athlete for a month: purchased, scheduled, returned, absence_lost, '
  'carried_in (returned last month, still usable) and available. Returned credits are usable in '
  'the same or the next month; other unused credits expire at month close (ADR-0037).';

revoke all on function public.personalized_credit_balance(uuid, date) from public, anon;
grant execute on function public.personalized_credit_balance(uuid, date) to authenticated, service_role;

-- Ledger guards (serialized per athlete): only athletes have credits; a class is scheduled
-- only with an available credit; returned + lost never exceed the classes scheduled that
-- month.
create function public.personalized_credit_entries_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_available integer;
  v_scheduled integer;
  v_settled integer;
begin
  perform public.assert_profile_role(new.athlete_id, 'athlete', false, 'personalized_credit_entries');
  perform pg_advisory_xact_lock(hashtext('personalized_credits:' || new.athlete_id::text));

  if new.kind = 'scheduled' then
    select b.available into v_available
    from public.personalized_credit_balance(new.athlete_id, new.period) b;

    if coalesce(v_available, 0) < new.quantity then
      raise exception 'personalized_credit_entries: not enough available credits in % (available %, requested %)',
        new.period, coalesce(v_available, 0), new.quantity
        using errcode = '23514';
    end if;
  elsif new.kind in ('returned', 'absence_lost') then
    select
      coalesce(sum(e.quantity) filter (where e.kind = 'scheduled'), 0),
      coalesce(sum(e.quantity) filter (where e.kind in ('returned', 'absence_lost')), 0)
    into v_scheduled, v_settled
    from public.personalized_credit_entries e
    where e.athlete_id = new.athlete_id and e.period = new.period;

    if v_settled + new.quantity > v_scheduled then
      raise exception 'personalized_credit_entries: % exceeds the classes scheduled in %', new.kind, new.period
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.personalized_credit_entries_before_insert() from public, anon, authenticated;

create trigger personalized_credit_entries_before_insert
  before insert on public.personalized_credit_entries
  for each row execute function public.personalized_credit_entries_before_insert();

-- Append-only while the athlete exists (account deletion cascades).
create function public.personalized_credit_entries_append_only()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and not exists (
    select 1 from public.profiles p where p.id = old.athlete_id
  ) then
    return old;
  end if;
  raise exception 'personalized_credit_entries are append-only' using errcode = '42501';
end;
$$;

revoke all on function public.personalized_credit_entries_append_only() from public, anon, authenticated;

create trigger personalized_credit_entries_no_update_delete
  before update or delete on public.personalized_credit_entries
  for each row execute function public.personalized_credit_entries_append_only();

create trigger personalized_credit_entries_no_truncate
  before truncate on public.personalized_credit_entries
  for each statement execute function public.personalized_credit_entries_append_only();

create trigger personalized_credit_entries_audit
  after insert on public.personalized_credit_entries
  for each row execute function public.audit_row_write();

-- ---------------------------------------------------------------------------
-- Monthly charge job
-- ---------------------------------------------------------------------------

-- Creates the charge of every active athlete with a plan in force for the period, with
-- prices frozen now: package price, and personalized = the active tier with exactly that
-- quantity, otherwise the unit price setting x quantity. Each new charge gets its pending
-- payment (with its creation event) and its purchased credits. Idempotent: an existing
-- charge for the athlete and period is left untouched. Returns the charges created.
--   22023  period is not the first day of a month
create function public.create_monthly_charges(p_period date)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_unit integer;
  v_row record;
  v_tier public.personalized_tiers;
  v_amount integer;
  v_charge_id uuid;
  v_payment public.payments;
  v_created integer := 0;
begin
  if p_period is null or extract(day from p_period) <> 1 then
    raise exception 'create_monthly_charges: period % must be the first day of a month', p_period
      using errcode = '22023';
  end if;

  select (s.value)::integer into v_unit from public.settings s where s.key = 'personalized_unit_price_cop';

  for v_row in
    select pr.id as athlete_id, sel.id as selection_id, sel.personalized_qty,
           pk.id as package_id, pk.name, pk.classes_per_month, pk.price_cop
    from public.profiles pr
    cross join lateral public.plan_in_force(pr.id, p_period) sel
    join public.packages pk on pk.id = sel.package_id
    where pr.role = 'athlete'
      and pr.status = 'active'
      and sel.id is not null
    order by pr.id
  loop
    v_tier := null;
    if v_row.personalized_qty > 0 then
      select t.* into v_tier
      from public.personalized_tiers t
      where t.quantity = v_row.personalized_qty and t.active;
    end if;

    v_amount := case
      when v_row.personalized_qty = 0 then 0
      when v_tier.id is not null then v_tier.price_cop
      else v_unit * v_row.personalized_qty
    end;

    v_charge_id := null;
    insert into public.monthly_charges (
      athlete_id, period, plan_selection_id, package_id, package_name, package_classes_per_month,
      package_price_cop, personalized_qty, personalized_unit_price_cop, personalized_tier_id,
      personalized_amount_cop, total_cop
    )
    values (
      v_row.athlete_id, p_period, v_row.selection_id, v_row.package_id, v_row.name, v_row.classes_per_month,
      v_row.price_cop, v_row.personalized_qty, v_unit, v_tier.id,
      v_amount, v_row.price_cop + v_amount
    )
    on conflict (athlete_id, period) do nothing
    returning id into v_charge_id;

    if v_charge_id is null then
      continue;
    end if;

    insert into public.payments (charge_id, athlete_id)
    values (v_charge_id, v_row.athlete_id)
    returning * into v_payment;

    perform public.payment_record_event(v_payment, null, 'created', null);

    if v_row.personalized_qty > 0 then
      insert into public.personalized_credit_entries (athlete_id, period, kind, quantity, charge_id, reason)
      values (v_row.athlete_id, p_period, 'purchased', v_row.personalized_qty, v_charge_id, 'Cobro mensual');
    end if;

    v_created := v_created + 1;
  end loop;

  return v_created;
end;
$$;

comment on function public.create_monthly_charges(date) is
  'Monthly job (pg_cron, day 1 00:05 America/Bogota): one charge per active athlete with a plan '
  'in force, prices frozen, with its pending payment and purchased credits. Idempotent (ADR-0028, ADR-0037).';

revoke all on function public.create_monthly_charges(date) from public, anon, authenticated;
grant execute on function public.create_monthly_charges(date) to service_role;

-- pg_cron runs in UTC: day 1 at 00:05 America/Bogota (UTC-5, no DST) = 05:05 UTC.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'create-monthly-charges') then
    perform cron.unschedule('create-monthly-charges');
  end if;
end;
$$;

select cron.schedule(
  'create-monthly-charges',
  '5 5 1 * *',
  'select public.create_monthly_charges(public.bogota_month(now()))'
);

-- ---------------------------------------------------------------------------
-- Receipts bucket (private, ADR-0014): receipts/{athlete_id}/...
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, allowed_mime_types)
values ('receipts', 'receipts', false, array['image/webp', 'image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do update
  set public = false, allowed_mime_types = excluded.allowed_mime_types;

-- The athlete uploads into her own folder; no client updates or deletes (the retention
-- job uses the service role).
create policy receipts_insert_own
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.current_app_role()) = 'athlete'
  );

-- The athlete reads her own receipts; admins read all. Coaches and anon read none.
create policy receipts_select_own_or_admin
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'receipts'
    and (
      (
        (storage.foldername(name))[1] = (select auth.uid())::text
        and (select public.current_app_role()) = 'athlete'
      )
      or (select public.is_admin())
    )
  );

-- ---------------------------------------------------------------------------
-- Grants and RLS (ADR-0016). anon: nothing. service_role: full access (bypasses RLS).
-- ---------------------------------------------------------------------------

revoke all on table public.plan_selections from public, anon, authenticated;
grant select, insert, update, delete on table public.plan_selections to authenticated;
grant all on table public.plan_selections to service_role;

revoke all on table public.monthly_charges from public, anon, authenticated;
grant select on table public.monthly_charges to authenticated;
grant all on table public.monthly_charges to service_role;

revoke all on table public.payments from public, anon, authenticated;
grant select on table public.payments to authenticated;
grant all on table public.payments to service_role;

revoke all on table public.payment_events from public, anon, authenticated;
grant select on table public.payment_events to authenticated;
grant all on table public.payment_events to service_role;

revoke all on table public.personalized_credit_entries from public, anon, authenticated;
grant select, insert on table public.personalized_credit_entries to authenticated;
grant all on table public.personalized_credit_entries to service_role;

alter table public.plan_selections enable row level security;
alter table public.monthly_charges enable row level security;
alter table public.payments enable row level security;
alter table public.payment_events enable row level security;
alter table public.personalized_credit_entries enable row level security;

-- plan_selections: the athlete reads hers (writes through choose_plan); admins all.
create policy plan_selections_select_own_or_admin
  on public.plan_selections
  for select
  to authenticated
  using (athlete_id = (select auth.uid()) or (select public.is_admin()));

create policy plan_selections_insert_admin
  on public.plan_selections
  for insert
  to authenticated
  with check ((select public.is_admin()));

create policy plan_selections_update_admin
  on public.plan_selections
  for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy plan_selections_delete_admin
  on public.plan_selections
  for delete
  to authenticated
  using ((select public.is_admin()));

-- Charges, payments and events: the athlete reads hers; admins all; coaches none (ADR-0036).
create policy monthly_charges_select_own_or_admin
  on public.monthly_charges
  for select
  to authenticated
  using (athlete_id = (select auth.uid()) or (select public.is_admin()));

create policy payments_select_own_or_admin
  on public.payments
  for select
  to authenticated
  using (athlete_id = (select auth.uid()) or (select public.is_admin()));

create policy payment_events_select_own_or_admin
  on public.payment_events
  for select
  to authenticated
  using (
    (select public.is_admin())
    or exists (
      select 1 from public.payments p
      where p.id = payment_events.payment_id and p.athlete_id = (select auth.uid())
    )
  );

-- Credits: the athlete reads hers; admins read all and record scheduled, returned and
-- absence_lost entries (purchased comes from the charge job, expired from the system).
create policy personalized_credit_entries_select_own_or_admin
  on public.personalized_credit_entries
  for select
  to authenticated
  using (athlete_id = (select auth.uid()) or (select public.is_admin()));

create policy personalized_credit_entries_insert_admin
  on public.personalized_credit_entries
  for insert
  to authenticated
  with check (
    (select public.is_admin())
    and kind in ('scheduled', 'returned', 'absence_lost')
  );

notify pgrst, 'reload schema';
