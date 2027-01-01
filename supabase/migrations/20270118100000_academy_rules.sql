-- The admin changes from "Configuración" the rules of the academy that only the database had:
-- last day to pay, days of a coach to mark a class, notice of an athlete to change a
-- personalized class, and months a receipt is kept.
--
-- ADR-0036  Business values are settings. No change touches what already exists:
--           * the last day to pay belongs to a month, so a charge keeps the one of its own;
--           * a booked class keeps the notice it was booked with, or a shorter one;
--           * a receipt keeps the date it already has (payments.receipt_expires_at).

-- ---------------------------------------------------------------------------
-- Ranges. One check for the whole numbers with a minimum and a maximum
-- ---------------------------------------------------------------------------

create function public.settings_check_range()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_min integer;
  v_max integer;
begin
  select r.min_value, r.max_value
  into v_min, v_max
  from (values
    ('attendance_coach_days', 1, 14),
    ('personalized_class_minutes', 15, 240),
    -- At least a day (owner, L75).
    ('personalized_notice_hours', 24, 168),
    ('receipt_retention_months', 6, 60)
  ) as r (key, min_value, max_value)
  where r.key = new.key;

  if jsonb_typeof(new.value) <> 'number'
     or new.value::numeric <> trunc(new.value::numeric)
     or new.value::numeric not between v_min and v_max then
    raise exception 'settings: % must be an integer between % and %', new.key, v_min, v_max using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function public.settings_check_range() from public, anon, authenticated;

drop trigger settings_check_attendance_days on public.settings;
drop function public.settings_check_attendance_days();
drop trigger settings_check_personalized on public.settings;
drop function public.settings_check_personalized();

create trigger settings_check_range
  before insert or update on public.settings
  for each row
  when (new.key in (
    'attendance_coach_days', 'personalized_class_minutes', 'personalized_notice_hours', 'receipt_retention_months'
  ))
  execute function public.settings_check_range();

-- ---------------------------------------------------------------------------
-- Last day to pay, by month
-- ---------------------------------------------------------------------------

create table public.payment_due_days (
  id uuid primary key default gen_random_uuid(),
  from_month date not null unique,
  last_day integer not null,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),

  constraint payment_due_days_month check (from_month = date_trunc('month', from_month)::date),
  -- The charge exists since day 1. Later than 15 a month would be half over, and whoever joins
  -- until that day pays it in full (ADR-0037 L58).
  constraint payment_due_days_range check (last_day between 3 and 15)
);

comment on table public.payment_due_days is
  'Last day to pay from a month on (ADR-0012, ADR-0036). Before the first row counts the setting '
  'payment_due_end_day. Written only by save_academy_rules(), always for the next month: the rule of a '
  'month that started never changes, and with it neither its charges.';

create trigger payment_due_days_audit after insert or update or delete on public.payment_due_days
  for each row execute function public.audit_row_write();

revoke all on table public.payment_due_days from public, anon, authenticated;
grant select on table public.payment_due_days to authenticated;
grant all on table public.payment_due_days to service_role;

alter table public.payment_due_days enable row level security;

-- Athletes read until when they can pay.
create policy payment_due_days_select
  on public.payment_due_days
  for select
  to authenticated
  using (true);

create function public.payment_due_day(p_month date)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select d.last_day from public.payment_due_days d where d.from_month <= p_month order by d.from_month desc limit 1),
    (select (s.value)::integer from public.settings s where s.key = 'payment_due_end_day'),
    5
  );
$$;

comment on function public.payment_due_day(date) is
  'Last day to pay the charge of a month, and to join it paying it in full (ADR-0012, ADR-0037 L58).';
revoke all on function public.payment_due_day(date) from public, anon, authenticated;

-- Same function as before: each month is judged by its own last day.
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
    select a.* into v_attendance
    from public.first_month_attendance(
      v_uid, v_package.discipline_id, v_package.modality, v_package.level, v_month
    ) a;

    -- Without a group today there is no join date to go by.
    if v_attendance.group_id is not null then
      v_join_month := date_trunc('month', v_attendance.join_date)::date;
      v_joined_on_time := extract(day from v_attendance.join_date) <= public.payment_due_day(v_join_month);
    end if;

    if extract(day from p_at at time zone 'America/Bogota') <= public.payment_due_day(v_month)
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

create or replace function public.queue_payment_reminders(p_at timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := public.bogota_date(p_at);
  v_every integer := public.reminder_setting('payment_reminder_every_days', 2);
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
      and v_today > coalesce(c.due_on, least(c.period + public.payment_due_day(c.period), (c.period + interval '1 month')::date) - 1)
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

-- ---------------------------------------------------------------------------
-- A booked class keeps its notice
-- ---------------------------------------------------------------------------

-- The classes already booked take the value of today.
alter table public.personalized_classes
  add column notice interval not null default public.personalized_notice();

comment on column public.personalized_classes.notice is
  'personalized_notice_hours when it was booked: a longer notice set later does not reach this class.';

create function public.personalized_class_notice(p_class public.personalized_classes)
returns interval
language sql
stable
security definer
set search_path = ''
as $$
  select least(p_class.notice, public.personalized_notice());
$$;

comment on function public.personalized_class_notice(public.personalized_classes) is
  'How long before this class its athlete can still move or cancel it: the notice it was booked with, or '
  'the current one when it is shorter. It does not bind the admin (L75).';
revoke all on function public.personalized_class_notice(public.personalized_classes) from public, anon, authenticated;

create or replace function public.personalized_class_json(p_class public.personalized_classes)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_class.id,
    'athleteId', p_class.athlete_id,
    'athleteName', public.profile_short_name(p_class.athlete_id),
    'coachId', p_class.coach_id,
    'coachName', public.profile_short_name(p_class.coach_id),
    'date', p_class.class_date,
    'startsAt', to_char(p_class.starts_at, 'HH24:MI'),
    'endsAt', to_char(p_class.ends_at, 'HH24:MI'),
    'status', p_class.status,
    'attendance', p_class.attendance,
    'movedFrom', to_char(p_class.moved_from, 'YYYY-MM-DD HH24:MI'),
    'cancelReason', p_class.cancel_reason,
    'cancelledByAthlete', p_class.status = 'cancelled' and p_class.cancelled_by is not distinct from p_class.athlete_id,
    'noticeHours', (extract(epoch from public.personalized_class_notice(p_class)) / 3600)::integer,
    -- Whether whoever asks can still move or cancel it.
    'canChange', p_class.status = 'scheduled' and p_class.attendance is null and case
      when public.is_admin() then true
      when p_class.athlete_id = (select auth.uid())
        then p_class.class_date + p_class.starts_at >= public.bogota_now() + public.personalized_class_notice(p_class)
      else false
    end
  );
$$;

create or replace function public.personalized_change_problem(p_class public.personalized_classes)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_class.status = 'cancelled' then 'cancelled'
    when p_class.attendance is not null then 'marked'
    when not public.is_admin()
      and p_class.class_date + p_class.starts_at < public.bogota_now() + public.personalized_class_notice(p_class)
      then 'too_late'
  end;
$$;

-- ---------------------------------------------------------------------------
-- save_academy_rules: only what the admin changed, all or nothing
-- ---------------------------------------------------------------------------

-- Null leaves a value as it is. p_due_from is the month the admin read next to the day: always
-- the next one. Answers 'saved', or 'month_changed' when that month already started and the
-- admin has to look again.
--   42501  caller is not an active admin
--   23514  a value out of its range
create function public.save_academy_rules(
  p_due_day integer default null,
  p_due_from date default null,
  p_coach_days integer default null,
  p_notice_hours integer default null,
  p_retention_months integer default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_this_month date := public.bogota_month(now());
  v_next_month date := (v_this_month + interval '1 month')::date;
begin
  perform public.assert_admin('save_academy_rules');

  if p_due_day is not null then
    if p_due_from is distinct from v_next_month then
      return 'month_changed';
    end if;
    if p_due_day = public.payment_due_day(v_this_month) then
      -- Back to the day of this month: nothing changes next month.
      delete from public.payment_due_days d where d.from_month = v_next_month;
    else
      insert into public.payment_due_days as d (from_month, last_day)
      values (v_next_month, p_due_day)
      on conflict (from_month) do update
        set last_day = excluded.last_day, created_by = excluded.created_by, created_at = now()
        where d.last_day <> excluded.last_day;
    end if;
  end if;

  insert into public.settings as s (key, value, is_public)
  select v.key, to_jsonb(v.value), true
  from (values
    ('attendance_coach_days', p_coach_days),
    ('personalized_notice_hours', p_notice_hours),
    ('receipt_retention_months', p_retention_months)
  ) as v (key, value)
  where v.value is not null
  on conflict (key) do update set value = excluded.value where s.value <> excluded.value;

  return 'saved';
end;
$$;

comment on function public.save_academy_rules(integer, date, integer, integer, integer) is
  'Admin: rules of the academy in "Configuración" (ADR-0036). The last day to pay starts next month; the '
  'other ones, at once, without touching booked classes or receipts already uploaded.';
revoke all on function public.save_academy_rules(integer, date, integer, integer, integer) from public, anon;
grant execute on function public.save_academy_rules(integer, date, integer, integer, integer) to authenticated, service_role;

notify pgrst, 'reload schema';
