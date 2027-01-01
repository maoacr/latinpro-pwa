-- Expired receipts (ADR-0014, ADR-0028). Every receipt keeps the date it expires since it is
-- uploaded; this job deletes the file after that date. The payment, its amounts and its history stay.
--
--   1. expired_receipts(): files whose last date already passed. It is the only list of what to delete.
--   2. The app deletes them, because Storage only deletes files through its API.
--   3. settle_deleted_receipts(): marks, for good and once, the ones whose file is really gone.
--
-- A run that stops halfway leaves the file in the list, and the next one finishes it.

-- A rejected receipt is replaced in payments by the next one, and its date was lost. Each submission
-- now keeps its own.
alter table public.payment_events add column receipt_expires_at timestamptz;
comment on column public.payment_events.receipt_expires_at is
  'In receipt_submitted: when the file of that receipt expires, also after another one replaces it (ADR-0014).';

alter table public.payment_events drop constraint payment_events_action;
alter table public.payment_events add constraint payment_events_action check (
  action in ('created', 'receipt_submitted', 'confirmed', 'rejected', 'manual_confirmed', 'receipt_deleted')
);
comment on table public.payment_events is
  'History of a payment (ADR-0012): from/to status, reason (rejection reason or manual '
  'note), receipt at that moment, actor (null = system) and time. receipt_deleted: the file expired '
  '(ADR-0014), the status does not change. Append-only.';

create or replace function public.payment_record_event(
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
  insert into public.payment_events (
    payment_id, from_status, to_status, action, reason, receipt_path, receipt_expires_at, actor_id
  )
  values (
    p_payment.id, p_from, p_payment.status, p_action, p_reason, p_payment.receipt_path,
    case when p_action = 'receipt_submitted' then p_payment.receipt_expires_at end, (select auth.uid())
  );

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

-- p_limit null: all of them.
create function public.expired_receipts(p_limit integer default 200)
returns table (path text)
language sql
stable
security definer
set search_path = ''
as $$
  with uses as (
    select p.receipt_path as path, p.receipt_expires_at as expires_at, p.status = 'to_confirm' as in_review
    from public.payments p
    where p.receipt_path is not null
    union all
    select e.receipt_path,
      coalesce(
        e.receipt_expires_at,
        -- Submitted before this migration: the date of its payment or, if another receipt took its
        -- place, the longest time an admin can choose.
        case when e.receipt_path = p.receipt_path then p.receipt_expires_at end,
        e.at + interval '60 months'
      ),
      false
    from public.payment_events e
    join public.payments p on p.id = e.payment_id
    where e.action = 'receipt_submitted'
  )
  select u.path
  from uses u
  group by u.path
  -- A file used twice waits for its last date, and one still to confirm waits for the admin.
  having max(u.expires_at) <= now() and bool_and(u.expires_at is not null) and not bool_or(u.in_review)
    and not exists (
      select 1 from public.payment_events d
      where d.action = 'receipt_deleted' and d.receipt_path = u.path
        and not exists (
          select 1 from public.payment_events s
          where s.action = 'receipt_submitted' and s.receipt_path = u.path and s.id > d.id
        )
    )
  order by max(u.expires_at), u.path
  limit p_limit;
$$;

comment on function public.expired_receipts(integer) is
  'Receipt files whose date already passed and nobody is reviewing, oldest first (ADR-0014).';
revoke all on function public.expired_receipts(integer) from public, anon, authenticated;
grant execute on function public.expired_receipts(integer) to service_role;

-- How many it marked. It decides again what expired and looks for the file, so a wrong or repeated
-- call marks nothing.
create function public.settle_deleted_receipts(p_paths text[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_path text;
  v_payment public.payments;
  v_count integer := 0;
begin
  -- Two runs at the same time record each deletion once.
  perform pg_advisory_xact_lock(hashtext('receipt_retention'));
  for v_path in
    select r.path
    from public.expired_receipts(null) r
    where r.path = any (p_paths)
      and not exists (select 1 from storage.objects o where o.bucket_id = 'receipts' and o.name = r.path)
  loop
    update public.payments p set receipt_deleted_at = now()
    where p.receipt_path = v_path and p.receipt_deleted_at is null;

    for v_payment in
      select p.* from public.payments p
      where p.receipt_path = v_path or exists (
        select 1 from public.payment_events e
        where e.payment_id = p.id and e.action = 'receipt_submitted' and e.receipt_path = v_path
      )
    loop
      v_payment.receipt_path := v_path;
      perform public.payment_record_event(v_payment, v_payment.status, 'receipt_deleted', null);
    end loop;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

comment on function public.settle_deleted_receipts(text[]) is
  'Records that the files of expired receipts were deleted: payments.receipt_deleted_at, payment_events '
  'and audit_log (ADR-0014). Ignores the ones that did not expire or still have their file.';
revoke all on function public.settle_deleted_receipts(text[]) from public, anon, authenticated;
grant execute on function public.settle_deleted_receipts(text[]) to service_role;

-- Calls a route of the app with the address and the secret that the app itself saved
-- (connect_notice_sender). Without them it does nothing.
create function public.call_app(p_path text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sender jsonb;
begin
  select s.decrypted_secret::jsonb into v_sender from vault.decrypted_secrets s where s.name = 'notice_sender';
  if v_sender is not null then
    perform net.http_post(
      url := substring(v_sender ->> 'url' from '^https?://[^/]+') || p_path,
      headers := jsonb_build_object(
        'Content-Type', 'application/json', 'Authorization', 'Bearer ' || (v_sender ->> 'secret')
      ),
      timeout_milliseconds := 55000
    );
  end if;
end;
$$;

comment on function public.call_app(text) is 'Internal: a scheduled job asks the app for something (ADR-0028).';
revoke all on function public.call_app(text) from public, anon, authenticated;

-- The same call it already made, without repeating it.
create or replace function public.run_document_cleanup()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.leftover_document_files(1)) then
    perform public.call_app('/api/documentos/limpieza');
  end if;
end;
$$;

comment on function public.connect_notice_sender(text, text) is
  'The app saves where it is and the secret of its jobs, when a phone turns its notices on or an '
  'athlete submits a receipt (ADR-0028). The notices, the files without an owner and the expired receipts use it.';

create function public.run_receipt_retention()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.expired_receipts(1)) then
    perform public.call_app('/api/pagos/limpieza');
  end if;
end;
$$;

comment on function public.run_receipt_retention() is
  'Job of every hour (pg_cron): asks the app to delete the receipts that expired (ADR-0014, ADR-0028).';
revoke all on function public.run_receipt_retention() from public, anon, authenticated;

do $$
begin
  perform cron.unschedule(j.jobname) from cron.job j where j.jobname = 'receipt-retention';
end;
$$;
select cron.schedule('receipt-retention', '43 * * * *', 'select public.run_receipt_retention()');

notify pgrst, 'reload schema';
