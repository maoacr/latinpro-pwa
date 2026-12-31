-- Notices for each person: the notifications center and the push messages to her phone
-- (owner, L77).
--
-- ADR-0010  Reminder of each class some time before (setting class_reminder_lead_minutes).
-- ADR-0012  Payment reminders after the due days, every payment_reminder_every_days at
--           payment_reminder_hour, until the receipt arrives; the admin is told of it.
-- ADR-0028  pg_cron calls a protected route of the app with pg_net; the job can run twice.
-- ADR-0037, ADR-0038  Who loses a class is told, also when its make-up changes.
-- ADR-0039  A notice is written in the same transaction as the change it tells, and sent
--           afterwards: a phone that cannot be reached never undoes or delays the change.
--
-- What each notice says, on the screen and on the phone, is written by the app from `kind`
-- and `data` (src/lib/notices).

create extension if not exists pg_net with schema extensions;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create type public.notice_kind as enum (
  'class_reminder',
  'class_cancelled',         -- group classes the academy cancelled, one notice per closure
  'class_restored',          -- they happen after all
  'makeup_changed',          -- the make-up of one of them: its date, or that there is none
  'personalized_booked',
  'personalized_moved',
  'personalized_cancelled',
  'payment_due',
  'payment_confirmed',
  'payment_rejected',
  'receipt_received'         -- for the admins
);

create type public.notice_push_status as enum ('pending', 'sending', 'sent', 'no_device', 'failed', 'skipped');
comment on type public.notice_push_status is
  'sent: the push service of at least one of her devices took it, which does not prove she saw it. '
  'no_device: she has none with notices on. skipped: too late, or her account is not active.';

create table public.notices (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  kind public.notice_kind not null,
  data jsonb not null default '{}',
  event_key text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  push_status public.notice_push_status not null default 'pending',
  push_after timestamptz not null default now(),
  push_attempts smallint not null default 0,
  pushed_at timestamptz,

  constraint notices_once unique (profile_id, event_key)
);

comment on table public.notices is
  'One row per person and event (ADR-0039). Written only by the triggers and jobs of this module; '
  'event_key makes a repeated job or trigger write nothing.';
comment on column public.notices.push_after is
  'Not sent before this moment. While sending, when another run may take it over.';

create index notices_profile_idx on public.notices (profile_id, created_at desc);
create index notices_kind_idx on public.notices (kind, created_at desc);
create index notices_to_push_idx on public.notices (push_after) where push_status in ('pending', 'sending');

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz not null default now(),

  constraint push_subscriptions_https check (endpoint like 'https://%' and char_length(endpoint) <= 1000)
);

comment on table public.push_subscriptions is
  'Devices with notices on (Web Push). A device belongs to the last person who turned them on in it. '
  'Read and written only by the server: whoever has the row could write to that phone.';

create index push_subscriptions_profile_idx on public.push_subscriptions (profile_id, confirmed_at desc);

revoke all on table public.notices, public.push_subscriptions from public, anon, authenticated;
grant all on table public.notices, public.push_subscriptions to service_role;
-- Not how or when it was sent.
grant select (id, profile_id, kind, data, created_at, read_at) on table public.notices to authenticated;
alter table public.notices enable row level security;
alter table public.push_subscriptions enable row level security;

create policy notices_select_own on public.notices
  for select to authenticated
  using (profile_id = (select auth.uid()) and (select public.current_app_role()) is not null);

-- ---------------------------------------------------------------------------
-- Writing them
-- ---------------------------------------------------------------------------

-- Nobody is told of what she did herself, nor when her account is not active.
create function public.notify_person(p_profile_id uuid, p_kind public.notice_kind, p_data jsonb, p_key text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notices (profile_id, kind, data, event_key)
  select p.id, p_kind, p_data, p_key
  from public.profiles p
  where p.id = p_profile_id and p.status = 'active' and p.id is distinct from (select auth.uid())
  on conflict on constraint notices_once do nothing;
$$;

revoke all on function public.notify_person(uuid, public.notice_kind, jsonb, text) from public, anon, authenticated;

-- Athletes of a group on a date, and its coach.
create function public.group_people_on(p_group_id uuid, p_date date)
returns setof uuid
language sql
stable
set search_path = ''
as $$
  select m.athlete_id
  from public.athlete_group_memberships m
  where m.group_id = p_group_id and m.from_date <= p_date and (m.to_date is null or m.to_date >= p_date)
  union
  select g.coach_id from public.groups g where g.id = p_group_id;
$$;

revoke all on function public.group_people_on(uuid, date) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Group classes
-- ---------------------------------------------------------------------------

-- A closure of two weeks is one notice with all her classes, not one per class. The key of
-- what comes back has the transaction, because it can be closed and opened more than once.
create function public.cancelled_group_classes_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notices (profile_id, kind, data, event_key)
  select
    p.id,
    case tg_op when 'INSERT' then 'class_cancelled' else 'class_restored' end::public.notice_kind,
    jsonb_build_object(
      'reason', min(x.reason),
      'makeup', bool_or(x.makeup),
      'hadMakeup', bool_or(x.makeup_date is not null),
      'classes', jsonb_agg(
        jsonb_build_object(
          'groupName', g.name, 'date', x.class_date,
          'startsAt', to_char(x.starts_at, 'HH24:MI'), 'endsAt', to_char(x.ends_at, 'HH24:MI')
        ) order by x.class_date, x.starts_at, g.name
      )
    ),
    case tg_op when 'INSERT' then 'class_cancelled:' else 'class_restored:' || txid_current() || ':' end
      || coalesce(x.exception_id, x.id)
  from changed x
  -- Deleting a group deletes these rows too, and brings no class back.
  join public.groups g on g.id = x.group_id
  cross join lateral public.group_people_on(x.group_id, x.class_date) as person (id)
  join public.profiles p on p.id = person.id and p.status = 'active'
  where x.class_date + x.starts_at > public.bogota_now()
  group by p.id, coalesce(x.exception_id, x.id)
  on conflict on constraint notices_once do nothing;
  return null;
end;
$$;

revoke all on function public.cancelled_group_classes_notify() from public, anon, authenticated;

create trigger cancelled_group_classes_notify_insert
  after insert on public.cancelled_group_classes
  referencing new table as changed
  for each statement execute function public.cancelled_group_classes_notify();
create trigger cancelled_group_classes_notify_delete
  after delete on public.cancelled_group_classes
  referencing old table as changed
  for each statement execute function public.cancelled_group_classes_notify();

-- "none", "pending" (made up, without a date yet) or the date and hour.
create function public.makeup_state(p_row public.cancelled_group_classes)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_row.makeup_date is not null
      then to_char(p_row.makeup_date + p_row.makeup_starts_at, 'YYYY-MM-DD"T"HH24:MI')
    when p_row.makeup then 'pending'
    else 'none'
  end;
$$;

revoke all on function public.makeup_state(public.cancelled_group_classes) from public, anon, authenticated;

-- At the end of the transaction, because moving a make-up first takes its old date away. It
-- tells how it ended, and nothing to who already knows it.
create function public.makeup_changes_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now public.cancelled_group_classes;
  v_state text;
  v_was text := public.makeup_state(old);
  v_data jsonb;
begin
  select x.* into v_now from public.cancelled_group_classes x where x.id = new.id;
  v_state := public.makeup_state(v_now);
  if v_now.id is null or v_state = v_was then
    return null;
  end if;

  v_data := jsonb_build_object(
    'changeId', v_now.id,
    'state', v_state,
    'groupName', (select g.name from public.groups g where g.id = v_now.group_id),
    'date', v_now.class_date,
    'startsAt', to_char(v_now.starts_at, 'HH24:MI'),
    'reason', v_now.reason,
    'makeup', v_now.makeup,
    'makeupDate', v_now.makeup_date,
    'makeupStartsAt', to_char(v_now.makeup_starts_at, 'HH24:MI'),
    'makeupEndsAt', to_char(v_now.makeup_ends_at, 'HH24:MI'),
    'wasDate', old.makeup_date,
    'wasStartsAt', to_char(old.makeup_starts_at, 'HH24:MI')
  );
  perform public.notify_person(person.id, 'makeup_changed', v_data, 'makeup:' || v_now.id || ':' || txid_current() || ':' || v_state)
  from public.group_people_on(
    v_now.group_id,
    coalesce(v_now.makeup_date, old.makeup_date, greatest(v_now.class_date, public.bogota_date(now())))
  ) as person (id)
  where v_state is distinct from (
    select n.data ->> 'state'
    from public.notices n
    where n.profile_id = person.id and n.kind = 'makeup_changed' and n.data ->> 'changeId' = v_now.id::text
    order by n.created_at desc
    limit 1
  );
  return null;
end;
$$;

revoke all on function public.makeup_changes_notify() from public, anon, authenticated;

create constraint trigger makeup_changes_notify
  after update on public.cancelled_group_classes
  deferrable initially deferred
  for each row
  when (
    (old.makeup, old.makeup_date, old.makeup_starts_at) is distinct from (new.makeup, new.makeup_date, new.makeup_starts_at)
  )
  execute function public.makeup_changes_notify();

-- ---------------------------------------------------------------------------
-- Personalized classes
-- ---------------------------------------------------------------------------

create function public.personalized_classes_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_data jsonb := jsonb_build_object(
    'classId', new.id,
    'coachName', public.profile_short_name(new.coach_id),
    'athleteName', public.profile_short_name(new.athlete_id),
    'date', new.class_date,
    'startsAt', to_char(new.starts_at, 'HH24:MI'),
    'endsAt', to_char(new.ends_at, 'HH24:MI')
  );
  v_was jsonb;
  v_moved_key text := 'personalized_moved:' || new.id || ':' || txid_current();
begin
  if tg_op = 'INSERT' then
    if new.status = 'scheduled' then
      perform public.notify_person(person, 'personalized_booked', v_data, 'personalized_booked:' || new.id)
      from unnest(array[new.athlete_id, new.coach_id]) as person;
    end if;
    return null;
  end if;

  if old.status = 'scheduled' and new.status = 'cancelled' then
    v_data := v_data || jsonb_build_object(
      'reason', new.cancel_reason,
      'byAthlete', new.cancelled_by is not distinct from new.athlete_id
    );
    perform public.notify_person(person, 'personalized_cancelled', v_data, 'personalized_cancelled:' || new.id)
    from unnest(array[new.athlete_id, new.coach_id]) as person;
    return null;
  end if;

  if new.status = 'scheduled'
     and (old.class_date, old.starts_at, old.coach_id) is distinct from (new.class_date, new.starts_at, new.coach_id) then
    v_was := jsonb_build_object(
      'wasDate', old.class_date, 'wasStartsAt', to_char(old.starts_at, 'HH24:MI'),
      'coachChanged', old.coach_id <> new.coach_id
    );
    perform public.notify_person(new.athlete_id, 'personalized_moved', v_data || v_was, v_moved_key);
    if old.coach_id = new.coach_id then
      perform public.notify_person(new.coach_id, 'personalized_moved', v_data || v_was, v_moved_key);
    else
      perform public.notify_person(new.coach_id, 'personalized_booked', v_data, v_moved_key);
      perform public.notify_person(old.coach_id, 'personalized_cancelled', v_data || jsonb_build_object(
        'date', old.class_date, 'startsAt', to_char(old.starts_at, 'HH24:MI'), 'endsAt', to_char(old.ends_at, 'HH24:MI'),
        'otherCoach', true
      ), v_moved_key);
    end if;
  end if;
  return null;
end;
$$;

revoke all on function public.personalized_classes_notify() from public, anon, authenticated;

create trigger personalized_classes_notify
  after insert or update on public.personalized_classes
  for each row execute function public.personalized_classes_notify();

-- ---------------------------------------------------------------------------
-- Payments
-- ---------------------------------------------------------------------------

create function public.payments_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period date := (select c.period from public.monthly_charges c where c.id = new.charge_id);
  v_data jsonb := jsonb_build_object('paymentId', new.id, 'period', v_period);
  v_key text := new.id || ':' || txid_current();
begin
  if new.status = 'to_confirm' then
    perform public.notify_person(
      p.id, 'receipt_received',
      v_data || jsonb_build_object('athleteName', public.profile_short_name(new.athlete_id)),
      'receipt_received:' || v_key
    )
    from public.profiles p
    where p.role = 'admin' and p.status = 'active';
  elsif new.status = 'confirmed' then
    perform public.notify_person(new.athlete_id, 'payment_confirmed', v_data, 'payment_confirmed:' || v_key);
  elsif old.status = 'to_confirm' then
    perform public.notify_person(
      new.athlete_id, 'payment_rejected',
      v_data || jsonb_build_object('reason', new.rejection_reason),
      'payment_rejected:' || v_key
    );
  end if;
  return null;
end;
$$;

revoke all on function public.payments_notify() from public, anon, authenticated;

create trigger payments_notify
  after update of status on public.payments
  for each row when (old.status is distinct from new.status)
  execute function public.payments_notify();

-- ---------------------------------------------------------------------------
-- Reminders: what is due at a moment. Running twice writes nothing new.
-- ---------------------------------------------------------------------------

create function public.reminder_setting(p_key text, p_default integer)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select (s.value)::integer from public.settings s where s.key = p_key), p_default);
$$;

revoke all on function public.reminder_setting(text, integer) from public, anon, authenticated;

create function public.queue_class_reminders(p_at timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamp := p_at at time zone 'America/Bogota';
  -- At most a day ahead, whatever the setting says.
  v_lead interval := make_interval(mins => least(public.reminder_setting('class_reminder_lead_minutes', 60), 1440));
  v_count integer;
begin
  with coming as (
    select m.athlete_id, c.class_date + c.starts_at as starts, 'group:' || c.group_id as class_key,
           jsonb_build_object(
             'groupId', c.group_id, 'groupName', g.name, 'date', c.class_date,
             'startsAt', to_char(c.starts_at, 'HH24:MI'), 'endsAt', to_char(c.ends_at, 'HH24:MI')
           ) as data
    from public.attendance_classes(v_now::date, (v_now + v_lead)::date) c
    join public.groups g on g.id = c.group_id
    join public.athlete_group_memberships m
      on m.group_id = c.group_id and m.from_date <= c.class_date and (m.to_date is null or m.to_date >= c.class_date)
    union all
    select x.athlete_id, x.class_date + x.starts_at, 'personalized:' || x.id,
           jsonb_build_object(
             'classId', x.id, 'coachName', public.profile_short_name(x.coach_id), 'date', x.class_date,
             'startsAt', to_char(x.starts_at, 'HH24:MI'), 'endsAt', to_char(x.ends_at, 'HH24:MI')
           )
    from public.personalized_classes x
    where x.status = 'scheduled' and x.class_date between v_now::date and (v_now + v_lead)::date
      -- Booked or moved within that time: she was just told of it.
      and x.updated_at at time zone 'America/Bogota' <= x.class_date + x.starts_at - v_lead
  )
  insert into public.notices (profile_id, kind, data, event_key)
  select c.athlete_id, 'class_reminder', c.data,
         'class_reminder:' || c.class_key || ':' || to_char(c.starts, 'YYYY-MM-DD"T"HH24:MI')
  from coming c
  join public.profiles p on p.id = c.athlete_id and p.status = 'active'
  where c.starts > v_now and c.starts <= v_now + v_lead
  on conflict on constraint notices_once do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

comment on function public.queue_class_reminders(timestamptz) is
  'Writes the reminder of each class that starts within class_reminder_lead_minutes (ADR-0010).';
revoke all on function public.queue_class_reminders(timestamptz) from public, anon, authenticated;
grant execute on function public.queue_class_reminders(timestamptz) to service_role;

-- One a day per athlete at most, with every payment she owes. A rejected receipt counts as
-- the last reminder: she has just been told, and they go on from there (ADR-0012).
create function public.queue_payment_reminders(p_at timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := public.bogota_date(p_at);
  v_every integer := public.reminder_setting('payment_reminder_every_days', 2);
  v_end_day integer := public.reminder_setting('payment_due_end_day', 5);
  v_count integer;
begin
  if extract(hour from p_at at time zone 'America/Bogota') <> public.reminder_setting('payment_reminder_hour', 9) then
    return 0;
  end if;

  insert into public.notices (profile_id, kind, data, event_key)
  select owed.athlete_id, 'payment_due', jsonb_build_object('periods', owed.periods), 'payment_due:' || v_today
  from (
    -- Same rule as isOverdue() in src/lib/payments/athlete.ts.
    select y.athlete_id, jsonb_agg(c.period order by c.period) as periods
    from public.payments y
    join public.monthly_charges c on c.id = y.charge_id
    where y.status = 'pending'
      and v_today > coalesce(c.due_on, least(c.period + v_end_day, (c.period + interval '1 month')::date) - 1)
    group by y.athlete_id
  ) owed
  join public.profiles p on p.id = owed.athlete_id and p.status = 'active'
  where not exists (
    select 1
    from public.notices n
    where n.profile_id = owed.athlete_id and n.kind in ('payment_due', 'payment_rejected')
      and public.bogota_date(n.created_at) > v_today - v_every
  )
  on conflict on constraint notices_once do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

comment on function public.queue_payment_reminders(timestamptz) is
  'At payment_reminder_hour, reminds who has an overdue payment without a receipt, every '
  'payment_reminder_every_days (ADR-0012).';
revoke all on function public.queue_payment_reminders(timestamptz) from public, anon, authenticated;
grant execute on function public.queue_payment_reminders(timestamptz) to service_role;

-- ---------------------------------------------------------------------------
-- Sending them
-- ---------------------------------------------------------------------------

-- Whether the class of a reminder is still at that hour, and hers.
create function public.reminded_class_stands(p_notice public.notices)
returns boolean
language sql
stable
set search_path = ''
as $$
  select case
    when p_notice.data ? 'groupId' then exists (
      select 1
      from public.attendance_classes((p_notice.data ->> 'date')::date, (p_notice.data ->> 'date')::date) c
      where c.group_id = (p_notice.data ->> 'groupId')::uuid
        and c.starts_at = (p_notice.data ->> 'startsAt')::time
        and public.in_group_on(p_notice.profile_id, c.group_id, c.class_date)
    )
    else exists (
      select 1
      from public.personalized_classes x
      where x.id = (p_notice.data ->> 'classId')::uuid and x.status = 'scheduled'
        and x.class_date = (p_notice.data ->> 'date')::date and x.starts_at = (p_notice.data ->> 'startsAt')::time
    )
  end;
$$;

revoke all on function public.reminded_class_stands(public.notices) from public, anon, authenticated;

-- Closes the ones there is no point in sending; the rest wait for the app.
create function public.settle_notices_without_push()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Cancelled or moved between the reminder and its sending.
  delete from public.notices n
  where n.push_status = 'pending' and n.kind = 'class_reminder' and not public.reminded_class_stands(n);

  update public.notices n
  set push_status = case
        when p.status <> 'active' or n.created_at < now() - interval '12 hours'
          or (n.kind = 'class_reminder'
              and (n.data ->> 'date')::date + (n.data ->> 'startsAt')::time <= public.bogota_now()) then 'skipped'
        when n.push_attempts >= 3 then 'failed'
        else 'no_device'
      end::public.notice_push_status,
      pushed_at = now()
  from public.profiles p
  where p.id = n.profile_id
    and n.push_status in ('pending', 'sending') and n.push_after <= now()
    and (
      p.status <> 'active'
      or n.created_at < now() - interval '12 hours'
      or n.push_attempts >= 3
      or (n.kind = 'class_reminder'
          and (n.data ->> 'date')::date + (n.data ->> 'startsAt')::time <= public.bogota_now())
      or not exists (select 1 from public.push_subscriptions s where s.profile_id = n.profile_id)
    );
end;
$$;

revoke all on function public.settle_notices_without_push() from public, anon, authenticated;

-- Hands over up to p_limit notices with the devices of each person. Two runs at the same
-- time get different ones; one that dies lets go of its own after 5 minutes.
create function public.claim_notices(p_limit integer default 50)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_claimed jsonb;
begin
  perform public.settle_notices_without_push();
  with due as (
    select n.id
    from public.notices n
    where n.push_status in ('pending', 'sending') and n.push_after <= now()
    order by n.created_at
    limit p_limit
    for update skip locked
  ),
  taken as (
    update public.notices n
    set push_status = 'sending', push_after = now() + interval '5 minutes', push_attempts = n.push_attempts + 1
    from due
    where n.id = due.id
    returning n.id, n.profile_id, n.kind, n.data, n.created_at
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'kind', t.kind, 'data', t.data, 'createdAt', t.created_at,
    'role', (select p.role from public.profiles p where p.id = t.profile_id),
    'devices', (
      select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'endpoint', d.endpoint, 'p256dh', d.p256dh, 'auth', d.auth)), '[]')
      from (
        select s.* from public.push_subscriptions s
        where s.profile_id = t.profile_id
        order by s.confirmed_at desc
        limit 10
      ) d
    )
  )), '[]') into v_claimed
  from taken t;
  return v_claimed;
end;
$$;

revoke all on function public.claim_notices(integer) from public, anon, authenticated;
grant execute on function public.claim_notices(integer) to service_role;

-- p_results: [{"id", "outcome"}] with sent, no_device, failed, or retry (a moment later, and
-- failed after the third time). p_gone: devices that no longer take notices.
create function public.settle_notices(p_results jsonb, p_gone uuid[] default '{}')
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_subscriptions s where s.id = any (p_gone);
  update public.notices n
  set push_status = case
        when r.outcome <> 'retry' then r.outcome
        when n.push_attempts >= 3 then 'failed'
        else 'pending'
      end::public.notice_push_status,
      push_after = now() + make_interval(mins => n.push_attempts * n.push_attempts),
      pushed_at = now()
  from jsonb_to_recordset(p_results) as r (id uuid, outcome text)
  where n.id = r.id and n.push_status = 'sending';
$$;

revoke all on function public.settle_notices(jsonb, uuid[]) from public, anon, authenticated;
grant execute on function public.settle_notices(jsonb, uuid[]) to service_role;

-- Where the app is and the secret its route asks for (CRON_SECRET). The app writes them each
-- time a device is confirmed, so nobody copies them by hand and a new secret arrives by
-- itself. Encrypted in Vault.
create function public.connect_notice_sender(p_url text, p_secret text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_value text := jsonb_build_object('url', p_url, 'secret', p_secret)::text;
  v_id uuid;
  v_saved text;
begin
  if p_url is null or p_url !~ '^https?://[^/]+/' or coalesce(char_length(p_secret), 0) < 16 then
    raise exception 'connect_notice_sender: an address and a secret are required' using errcode = '23514';
  end if;
  perform pg_advisory_xact_lock(hashtext('notice_sender'));
  select s.id, s.decrypted_secret into v_id, v_saved from vault.decrypted_secrets s where s.name = 'notice_sender';
  if v_id is null then
    perform vault.create_secret(v_value, 'notice_sender', 'Address and secret of the route that sends the notices');
  elsif v_saved is distinct from v_value then
    perform vault.update_secret(v_id, v_value);
  end if;
end;
$$;

revoke all on function public.connect_notice_sender(text, text) from public, anon, authenticated;
grant execute on function public.connect_notice_sender(text, text) to service_role;

-- Every minute. It calls the app only when there is something to send.
create function public.run_notices()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sender jsonb;
begin
  -- A reminder that fails must not hold back the cancellations.
  begin
    perform public.queue_class_reminders();
  exception when others then
    raise warning 'queue_class_reminders: % %', sqlstate, sqlerrm;
  end;
  begin
    perform public.queue_payment_reminders();
  exception when others then
    raise warning 'queue_payment_reminders: % %', sqlstate, sqlerrm;
  end;

  perform public.settle_notices_without_push();
  if exists (
    select 1 from public.notices n where n.push_status in ('pending', 'sending') and n.push_after <= now()
  ) then
    select s.decrypted_secret::jsonb into v_sender from vault.decrypted_secrets s where s.name = 'notice_sender';
    if v_sender is not null then
      perform net.http_post(
        url := v_sender ->> 'url',
        headers := jsonb_build_object(
          'Content-Type', 'application/json', 'Authorization', 'Bearer ' || (v_sender ->> 'secret')
        ),
        timeout_milliseconds := 55000
      );
    end if;
  end if;
end;
$$;

comment on function public.run_notices() is
  'Job of every minute (pg_cron): writes the reminders that are due and asks the app to send what is '
  'waiting (ADR-0028, ADR-0039).';
revoke all on function public.run_notices() from public, anon, authenticated;

do $$
begin
  perform cron.unschedule(j.jobname) from cron.job j where j.jobname in ('run-notices', 'trim-run-notices-log');
end;
$$;
select cron.schedule('run-notices', '* * * * *', 'select public.run_notices()');
-- 1440 lines a day: a week of them is enough. The log of the other jobs stays.
select cron.schedule('trim-run-notices-log', '20 5 * * *', $$
  delete from cron.job_run_details d
  using cron.job j
  where j.jobid = d.jobid and j.jobname = 'run-notices' and d.end_time < now() - interval '7 days'
$$);

-- An account that stops being active loses its devices.
create function public.profiles_drop_devices()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.push_subscriptions s where s.profile_id = new.id;
  return null;
end;
$$;

revoke all on function public.profiles_drop_devices() from public, anon, authenticated;

create trigger profiles_drop_devices
  after update of status on public.profiles
  for each row when (old.status = 'active' and new.status <> 'active')
  execute function public.profiles_drop_devices();

-- ---------------------------------------------------------------------------
-- Reading them
-- ---------------------------------------------------------------------------

-- Her own ones, or all of hers without p_ids.
create function public.mark_notices_read(p_ids uuid[] default null)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.notices n
  set read_at = now()
  where n.profile_id = (select auth.uid()) and n.read_at is null and (p_ids is null or n.id = any (p_ids));
$$;

revoke all on function public.mark_notices_read(uuid[]) from public, anon;
grant execute on function public.mark_notices_read(uuid[]) to authenticated, service_role;

-- History for the admin (ADR-0036): only the reminders, never the other notices of a person.
create function public.sent_reminders(p_kind public.notice_kind, p_limit integer default 50, p_offset integer default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'sent_reminders: only an admin' using errcode = '42501';
  end if;
  if p_kind not in ('class_reminder', 'payment_due') then
    raise exception 'sent_reminders: only reminders' using errcode = '23514';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', r.id, 'athleteName', public.profile_short_name(r.profile_id), 'data', r.data,
      'at', coalesce(r.pushed_at, r.created_at), 'status', r.push_status
    ) order by r.created_at desc, r.id)
    from (
      select n.*
      from public.notices n
      where n.kind = p_kind
      order by n.created_at desc, n.id
      limit least(p_limit, 200) offset p_offset
    ) r
  ), '[]');
end;
$$;

comment on function public.sent_reminders(public.notice_kind, integer, integer) is
  'Admin: class or payment reminders, last first, with what happened with each one (ADR-0036).';
revoke all on function public.sent_reminders(public.notice_kind, integer, integer) from public, anon;
grant execute on function public.sent_reminders(public.notice_kind, integer, integer) to authenticated, service_role;

notify pgrst, 'reload schema';
