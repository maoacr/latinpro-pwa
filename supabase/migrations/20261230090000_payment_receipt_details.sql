-- P3 / S3, docs L60 (ADR-0034): optional payment date and transfer reference given by
-- the athlete when she submits her receipt, and an optional account holder per Bre-B key.

-- ---------------------------------------------------------------------------
-- payments: payment date and transfer reference
-- ---------------------------------------------------------------------------

alter table public.payments
  add column paid_on date,
  add column transfer_reference text,
  add constraint payments_transfer_reference_rule check (
    transfer_reference is null
    or (btrim(transfer_reference) <> '' and char_length(transfer_reference) <= 100)
  );

comment on column public.payments.paid_on is
  'Date of the transfer given by the athlete with her receipt (optional, L60); replaced on '
  'every new submission.';
comment on column public.payments.transfer_reference is
  'Transfer reference given by the athlete with her receipt (optional, trimmed, at most 100 '
  'characters, L60); replaced on every new submission.';

-- ---------------------------------------------------------------------------
-- breb_keys: account holder
-- ---------------------------------------------------------------------------

alter table public.breb_keys
  add column account_holder text,
  add constraint breb_keys_account_holder_rule check (
    account_holder is null
    or (btrim(account_holder) <> '' and char_length(account_holder) <= 120)
  );

comment on column public.breb_keys.account_holder is
  'Optional account holder ("Titular") of the key, set by the admin and shown to athletes '
  'with its own copy button (ADR-0034 L60).';

-- ---------------------------------------------------------------------------
-- submit_payment_receipt with the optional details
-- ---------------------------------------------------------------------------

-- Same rules and error codes as submit_payment_receipt(uuid, text), plus:
--   23514  payment date after today (America/Bogota), or reference over 100 characters
-- A blank reference is stored as null; both details replace the previous submission's.
create function public.submit_payment_receipt(
  p_payment_id uuid,
  p_receipt_path text,
  p_paid_on date,
  p_transfer_reference text
)
returns public.payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reference text := nullif(btrim(p_transfer_reference), '');
  v_payment public.payments;
begin
  -- Role, ownership, status and file checks first (same error precedence); a failing
  -- detail check below aborts the statement, undoing the submission.
  v_payment := public.submit_payment_receipt(p_payment_id, p_receipt_path);

  if p_paid_on is not null and p_paid_on > (now() at time zone 'America/Bogota')::date then
    raise exception 'submit_payment_receipt: the payment date cannot be in the future'
      using errcode = '23514';
  end if;

  if char_length(v_reference) > 100 then
    raise exception 'submit_payment_receipt: the transfer reference is longer than 100 characters'
      using errcode = '23514';
  end if;

  update public.payments p
  set paid_on = p_paid_on,
      transfer_reference = v_reference
  where p.id = v_payment.id
  returning * into v_payment;

  return v_payment;
end;
$$;

-- The two-argument signature submits without details: clear the previous submission's.
create or replace function public.payments_clear_details_on_submit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'to_confirm' and old.status is distinct from 'to_confirm' then
    new.paid_on := null;
    new.transfer_reference := null;
  end if;
  return new;
end;
$$;

revoke all on function public.payments_clear_details_on_submit() from public, anon, authenticated;

create trigger payments_clear_details_on_submit
  before update of status on public.payments
  for each row execute function public.payments_clear_details_on_submit();

revoke all on function public.submit_payment_receipt(uuid, text, date, text) from public, anon;
grant execute on function public.submit_payment_receipt(uuid, text, date, text) to authenticated, service_role;

notify pgrst, 'reload schema';
