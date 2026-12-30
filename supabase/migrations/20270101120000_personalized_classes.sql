-- Personalized classes: the athlete picks coach and hour among the free ones, moves or
-- cancels until some hours before, and the academy can do it for her (owner, L74, L75).
--
-- ADR-0038  An hour is free when the academy is open, the coach takes classes and neither
--           the coach nor the athlete has another class. Two bookings of the same hour are
--           decided by the exclusion constraints below, never by the screen.
-- ADR-0013  A class lasts 1 hour; it uses a credit of its month.
-- ADR-0037  Credits exist once the payment is confirmed. Only a class the academy cancels
--           returns a credit that also works the next month.
-- ADR-0016  RLS on every client-exposed table; schema only via migrations.
-- ADR-0036  Business values are settings.

-- ---------------------------------------------------------------------------
-- Settings
-- ---------------------------------------------------------------------------

create function public.settings_check_personalized()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_min integer := case new.key when 'personalized_class_minutes' then 15 else 0 end;
  v_max integer := case new.key when 'personalized_class_minutes' then 240 else 168 end;
begin
  if jsonb_typeof(new.value) <> 'number'
     or new.value::numeric <> trunc(new.value::numeric)
     or new.value::numeric not between v_min and v_max then
    raise exception 'settings: % must be an integer between % and %', new.key, v_min, v_max using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function public.settings_check_personalized() from public, anon, authenticated;

create trigger settings_check_personalized
  before insert or update on public.settings
  for each row
  when (new.key in ('personalized_class_minutes', 'personalized_notice_hours'))
  execute function public.settings_check_personalized();

alter table public.settings disable trigger settings_audit;
insert into public.settings (key, value, is_public) values
  ('personalized_class_minutes', '60', true),
  ('personalized_notice_hours', '24', true)
on conflict (key) do nothing;
alter table public.settings enable trigger settings_audit;

create function public.personalized_class_length()
returns interval
language sql
stable
security definer
set search_path = ''
as $$
  select make_interval(mins => coalesce(
    (select (s.value)::integer from public.settings s where s.key = 'personalized_class_minutes'), 60));
$$;

create function public.personalized_notice()
returns interval
language sql
stable
security definer
set search_path = ''
as $$
  select make_interval(hours => coalesce(
    (select (s.value)::integer from public.settings s where s.key = 'personalized_notice_hours'), 24));
$$;

comment on function public.personalized_notice() is
  'How long before a class the athlete can still book, move or cancel it. It does not bind the admin (L75).';

-- Local time of the academy.
create function public.bogota_now()
returns timestamp
language sql
stable
set search_path = ''
as $$
  select now() at time zone 'America/Bogota';
$$;

revoke all on function public.personalized_class_length() from public, anon, authenticated;
revoke all on function public.personalized_notice() from public, anon, authenticated;
revoke all on function public.bogota_now() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- personalized_classes
-- ---------------------------------------------------------------------------

create type public.personalized_class_status as enum ('scheduled', 'cancelled');

create table public.personalized_classes (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.profiles (id) on delete cascade,
  coach_id uuid not null references public.profiles (id) on delete restrict,
  class_date date not null,
  starts_at time not null,
  ends_at time not null,
  during tsrange not null generated always as (tsrange(class_date + starts_at, class_date + ends_at)) stored,
  status public.personalized_class_status not null default 'scheduled',
  moved_from timestamp,
  cancelled_at timestamptz,
  cancelled_by uuid references public.profiles (id) on delete set null,
  cancel_reason text,
  attendance public.attendance_status,
  marked_at timestamptz,
  marked_by uuid references public.profiles (id) on delete set null,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint personalized_classes_ends_after_starts check (starts_at < ends_at),
  constraint personalized_classes_cancelled check ((status = 'cancelled') = (cancelled_at is not null)),
  constraint personalized_classes_attendance check (
    (attendance is null) = (marked_at is null) and (attendance is null or status = 'scheduled')
  ),
  constraint personalized_classes_coach_free
    exclude using gist (coach_id extensions.gist_uuid_ops with =, during with &&) where (status = 'scheduled'),
  constraint personalized_classes_athlete_free
    exclude using gist (athlete_id extensions.gist_uuid_ops with =, during with &&) where (status = 'scheduled')
);

comment on table public.personalized_classes is
  'One-to-one classes with date, hour and coach (ADR-0038). A scheduled one holds a credit of the month '
  'of class_date. Written only by the functions of this module; the constraints *_free stop two '
  'classes of a coach or an athlete at the same time.';
comment on column public.personalized_classes.moved_from is 'Where it was before its last move, in local time.';
comment on column public.personalized_classes.cancelled_by is
  'The athlete herself or an admin; null when a change of the account cancelled it.';
comment on column public.personalized_classes.cancel_reason is
  'Required when the academy cancels; the athlete and the coach read it (ADR-0037).';

create index personalized_classes_date_idx on public.personalized_classes (class_date);
create index personalized_classes_athlete_idx on public.personalized_classes (athlete_id, class_date);
create index personalized_classes_coach_idx on public.personalized_classes (coach_id, class_date);

create function public.personalized_classes_check_people()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform public.assert_profile_role(new.athlete_id, 'athlete', false, 'personalized_classes');
  perform public.assert_profile_role(new.coach_id, 'coach', false, 'personalized_classes');
  return new;
end;
$$;

revoke all on function public.personalized_classes_check_people() from public, anon, authenticated;

create trigger personalized_classes_check_people
  before insert or update of athlete_id, coach_id on public.personalized_classes
  for each row execute function public.personalized_classes_check_people();
create trigger personalized_classes_set_updated_at before update on public.personalized_classes
  for each row execute function public.set_updated_at();
create trigger personalized_classes_audit
  after insert or update or delete on public.personalized_classes
  for each row execute function public.audit_row_write();

revoke all on table public.personalized_classes from public, anon, authenticated;
grant select on table public.personalized_classes to authenticated;
grant all on table public.personalized_classes to service_role;
alter table public.personalized_classes enable row level security;

create policy personalized_classes_select on public.personalized_classes
  for select to authenticated
  using (
    (select public.is_admin())
    or (athlete_id = (select auth.uid()) and (select public.current_app_role()) = 'athlete')
    or (coach_id = (select auth.uid()) and (select public.current_app_role()) = 'coach')
  );

-- The ledger has waited for this table since 20261229090000. The append-only guard stops
-- deleting a class with entries; deleting the athlete deletes both.
alter table public.personalized_credit_entries
  add constraint personalized_credit_entries_class_fkey
  foreign key (class_session_id) references public.personalized_classes (id) on delete cascade;
comment on column public.personalized_credit_entries.class_session_id is
  'Personalized class concerned (scheduled, returned, released).';

-- ---------------------------------------------------------------------------
-- Credits
-- ---------------------------------------------------------------------------

-- As in 20261229090000; a released booking counts as if it had never been made.
create or replace function public.personalized_credit_balance(p_athlete_id uuid, p_month date)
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
      (coalesce(sum(e.quantity) filter (where e.kind = 'scheduled'), 0)
        - coalesce(sum(e.quantity) filter (where e.kind = 'released'), 0))::integer as scheduled,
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

-- Credits that can still be booked in a month. The balance of a month does not know that a
-- returned credit was already used in the next one; those are taken out here, or the same
-- credit could be booked twice.
create function public.personalized_available(p_athlete_id uuid, p_month date)
returns integer
language sql
stable
set search_path = ''
as $$
  select greatest(this.available - greatest(next.scheduled - next.purchased - next.returned, 0), 0)
  from public.personalized_credit_balance(p_athlete_id, p_month) this,
       public.personalized_credit_balance(p_athlete_id, (date_trunc('month', p_month) + interval '1 month')::date) next;
$$;

revoke all on function public.personalized_available(uuid, date) from public, anon, authenticated;

-- Classes she can still book in both months together. A returned credit is available in the
-- two of them, so adding the months would count it twice.
create function public.personalized_bookable(p_athlete_id uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select greatest(this.available - next.carried_in, 0) + public.personalized_available(p_athlete_id, next.period)
  from public.personalized_credit_balance(p_athlete_id, public.bogota_month(now())) this,
       public.personalized_credit_balance(p_athlete_id, (public.bogota_month(now()) + interval '1 month')::date) next;
$$;

revoke all on function public.personalized_bookable(uuid) from public, anon, authenticated;

create or replace function public.personalized_credit_entries_before_insert()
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
    v_available := public.personalized_available(new.athlete_id, new.period);
    if v_available < new.quantity then
      raise exception 'personalized_credit_entries: not enough available credits in % (available %, requested %)',
        new.period, v_available, new.quantity
        using errcode = '23514';
    end if;
  elsif new.kind in ('returned', 'released', 'absence_lost') then
    select
      coalesce(sum(e.quantity) filter (where e.kind = 'scheduled'), 0),
      coalesce(sum(e.quantity) filter (where e.kind in ('returned', 'released', 'absence_lost')), 0)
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

-- One entry of a class, in the month of the class.
create function public.personalized_ledger(
  p_class public.personalized_classes,
  p_kind public.credit_entry_kind,
  p_reason text default null
)
returns void
language sql
set search_path = ''
as $$
  insert into public.personalized_credit_entries (athlete_id, period, kind, quantity, class_session_id, reason)
  values (p_class.athlete_id, date_trunc('month', p_class.class_date)::date, p_kind, 1, p_class.id, p_reason);
$$;

revoke all on function public.personalized_ledger(public.personalized_classes, public.credit_entry_kind, text)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Free hours
-- ---------------------------------------------------------------------------

-- The one definition of a free hour, for the list and for the booking itself. Hours go one
-- after another from the start of each open range of the academy, from p_from_time on. p_ignore
-- is the class being moved, which does not block itself.
create function public.personalized_slots(
  p_athlete_id uuid,
  p_from date,
  p_to date,
  p_from_time timestamp,
  p_ignore uuid default null
)
returns table (coach_id uuid, starts timestamp)
language sql
stable
set search_path = ''
as $$
  with
  days as materialized (
    select day.at::date as class_date, public.day_hours(null, day.at::date) as hours
    from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') as day (at)
  ),
  slots as materialized (
    select d.class_date, start.at as starts, tsrange(start.at, start.at + l.length) as during
    from days d
    cross join (select public.personalized_class_length() as length) l
    cross join lateral unnest(d.hours) as span
    cross join lateral generate_series(lower(span), upper(span) - l.length, l.length) as start (at)
    where start.at >= p_from_time
  ),
  coaches as materialized (
    select p.id, d.class_date, public.day_hours(p.id, d.class_date) as hours
    from public.profiles p
    cross join days d
    where p.role = 'coach' and p.status = 'active'
  ),
  busy as materialized (
    select g.coach_id, public.in_group_on(p_athlete_id, g.id, c.class_date) as hers,
           public.hours_of(c.class_date, c.starts_at, c.ends_at) as during
    from public.attendance_classes(p_from, p_to) c
    join public.groups g on g.id = c.group_id
    union all
    select x.coach_id, x.athlete_id = p_athlete_id, x.during
    from public.personalized_classes x
    where x.status = 'scheduled' and x.class_date between p_from and p_to and x.id is distinct from p_ignore
  )
  select c.id, s.starts
  from coaches c
  join slots s on s.class_date = c.class_date and s.during <@ c.hours
  where not exists (
    select 1 from busy b where (b.coach_id = c.id or b.hers) and b.during && s.during
  );
$$;

comment on function public.personalized_slots(uuid, date, date, timestamp, uuid) is
  'Free hours for a personalized class of an athlete, by coach (ADR-0038).';
revoke all on function public.personalized_slots(uuid, date, date, timestamp, uuid) from public, anon, authenticated;

-- Who the call is about: an athlete, herself; an admin, the athlete she names.
create function public.personalized_athlete(p_athlete_id uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role public.app_role := public.current_app_role();
  v_uid uuid := (select auth.uid());
begin
  if v_role = 'athlete' and coalesce(p_athlete_id, v_uid) = v_uid then
    return v_uid;
  end if;
  if v_role = 'admin' and p_athlete_id is not null then
    return p_athlete_id;
  end if;
  raise exception 'personalized classes: only the athlete or an admin' using errcode = '42501';
end;
$$;

revoke all on function public.personalized_athlete(uuid) from public, anon, authenticated;

-- First moment that can be booked, moved or cancelled: the notice binds only the athlete.
create function public.personalized_limit()
returns timestamp
language sql
stable
security definer
set search_path = ''
as $$
  select public.bogota_now()
    + case when public.is_admin() then interval '0' else public.personalized_notice() end;
$$;

revoke all on function public.personalized_limit() from public, anon, authenticated;

create function public.personalized_class_json(p_class public.personalized_classes)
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
    -- Whether whoever asks can still move or cancel it.
    'canChange', p_class.status = 'scheduled' and p_class.attendance is null and case
      when public.is_admin() then true
      when p_class.athlete_id = (select auth.uid())
        then p_class.class_date + p_class.starts_at >= public.personalized_limit()
      else false
    end
  );
$$;

revoke all on function public.personalized_class_json(public.personalized_classes) from public, anon, authenticated;

-- Free hours of the months in which the athlete has a credit, this one or the next, by
-- coach and day. To move a class, also the ones of its own month.
create function public.bookable_hours(p_athlete_id uuid default null, p_class_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_athlete uuid := public.personalized_athlete(p_athlete_id);
  v_this date := public.bogota_month(now());
  v_next date := (v_this + interval '1 month')::date;
  v_class_month date;
  v_from date;
  v_to date;
begin
  if p_class_id is not null then
    select date_trunc('month', c.class_date)::date into v_class_month
    from public.personalized_classes c
    where c.id = p_class_id and c.athlete_id = v_athlete;
    if not found then
      raise exception 'bookable_hours: unknown class' using errcode = 'P0002';
    end if;
  end if;

  if public.personalized_available(v_athlete, v_this) > 0 or v_class_month = v_this then
    v_from := public.bogota_date(now());
    v_to := v_next - 1;
  end if;
  if public.personalized_available(v_athlete, v_next) > 0 or v_class_month = v_next then
    v_from := coalesce(v_from, v_next);
    v_to := (v_next + interval '1 month - 1 day')::date;
  end if;

  return jsonb_build_object(
    'classMinutes', extract(epoch from public.personalized_class_length()) / 60,
    'noticeHours', extract(epoch from public.personalized_notice()) / 3600,
    'months', jsonb_build_array(
      jsonb_build_object('month', v_this, 'available', public.personalized_available(v_athlete, v_this)),
      jsonb_build_object('month', v_next, 'available', public.personalized_available(v_athlete, v_next))
    ),
    'bookable', public.personalized_bookable(v_athlete),
    'coaches', coalesce((
      select jsonb_agg(
        jsonb_build_object('id', coach.id, 'name', coach.name, 'days', coach.days)
        order by coach.name, coach.id
      )
      from (
        select day.coach_id as id, public.profile_short_name(day.coach_id) as name,
               jsonb_agg(jsonb_build_object('date', day.class_date, 'hours', day.hours) order by day.class_date) as days
        from (
          select s.coach_id, s.starts::date as class_date,
                 jsonb_agg(to_char(s.starts, 'HH24:MI') order by s.starts) as hours
          from public.personalized_slots(v_athlete, v_from, v_to, public.personalized_limit(), p_class_id) s
          where v_from is not null
          group by s.coach_id, s.starts::date
        ) day
        group by day.coach_id
      ) coach
    ), '[]'::jsonb)
  );
end;
$$;

comment on function public.bookable_hours(uuid, uuid) is
  'Athlete (herself) or admin (any athlete): credits of this month and the next, and the free hours by '
  'coach and day of the months with credits (ADR-0038).';
revoke all on function public.bookable_hours(uuid, uuid) from public, anon;
grant execute on function public.bookable_hours(uuid, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Book, move and cancel
-- ---------------------------------------------------------------------------

-- Bookings, and the changes of hours that could affect them, wait for each other.
create function public.lock_agenda()
returns void
language sql
set search_path = ''
as $$
  select pg_advisory_xact_lock(hashtext('agenda'));
$$;

revoke all on function public.lock_agenda() from public, anon, authenticated;

-- Null when the hour can be booked now; otherwise why not.
create function public.personalized_slot_problem(
  p_athlete_id uuid, p_coach_id uuid, p_starts timestamp, p_ignore uuid default null
)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_starts is null then 'unavailable'
    when p_starts < public.personalized_limit() then 'too_late'
    when not exists (select 1 from public.profiles p where p.id = p_athlete_id and p.role = 'athlete' and p.status = 'active')
      then 'unavailable'
    when not exists (
      select 1
      from public.personalized_slots(p_athlete_id, p_starts::date, p_starts::date, public.personalized_limit(), p_ignore) s
      where s.coach_id = p_coach_id and s.starts = p_starts
    ) then 'unavailable'
  end;
$$;

revoke all on function public.personalized_slot_problem(uuid, uuid, timestamp, uuid) from public, anon, authenticated;

-- Answers {"status": "saved", "class"} or a status that explains why not:
--   unavailable  the hour is not free any more, or never was
--   too_late     less than personalized_notice_hours left (never for an admin, unless it is past)
--   no_credits   no credit for the month of that date
create function public.book_personalized_class(
  p_coach_id uuid, p_date date, p_starts_at time, p_athlete_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_athlete uuid := public.personalized_athlete(p_athlete_id);
  v_problem text;
  v_class public.personalized_classes;
begin
  perform public.lock_agenda();

  v_problem := public.personalized_slot_problem(v_athlete, p_coach_id, p_date + p_starts_at);
  if v_problem is not null then
    return jsonb_build_object('status', v_problem);
  end if;
  if public.personalized_available(v_athlete, p_date) < 1 then
    return jsonb_build_object('status', 'no_credits');
  end if;

  insert into public.personalized_classes (athlete_id, coach_id, class_date, starts_at, ends_at)
  values (v_athlete, p_coach_id, p_date, p_starts_at, p_starts_at + public.personalized_class_length())
  returning * into v_class;
  perform public.personalized_ledger(v_class, 'scheduled');

  return jsonb_build_object('status', 'saved', 'class', public.personalized_class_json(v_class));
exception
  when exclusion_violation then
    return jsonb_build_object('status', 'unavailable');
end;
$$;

comment on function public.book_personalized_class(uuid, date, time, uuid) is
  'Athlete (herself) or admin: books a free hour with a credit of its month (ADR-0038).';
revoke all on function public.book_personalized_class(uuid, date, time, uuid) from public, anon;
grant execute on function public.book_personalized_class(uuid, date, time, uuid) to authenticated, service_role;

-- The class, locked, when whoever asks may change it. 42501 or P0002 otherwise.
create function public.personalized_class_to_change(p_class_id uuid)
returns public.personalized_classes
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_class public.personalized_classes;
begin
  if public.current_app_role() is null or public.current_app_role() = 'coach' then
    raise exception 'personalized classes: only the athlete or an admin' using errcode = '42501';
  end if;
  select c.* into v_class
  from public.personalized_classes c
  where c.id = p_class_id and (public.is_admin() or c.athlete_id = (select auth.uid()))
  for update;
  if v_class.id is null then
    raise exception 'personalized classes: unknown class' using errcode = 'P0002';
  end if;
  return v_class;
end;
$$;

revoke all on function public.personalized_class_to_change(uuid) from public, anon, authenticated;

-- Null when the class can still be moved or cancelled; otherwise why not:
--   cancelled  it already was
--   marked     its attendance is recorded, so it happened
--   too_late   less than personalized_notice_hours left (never for an admin)
create function public.personalized_change_problem(p_class public.personalized_classes)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_class.status = 'cancelled' then 'cancelled'
    when p_class.attendance is not null then 'marked'
    when not public.is_admin() and p_class.class_date + p_class.starts_at < public.personalized_limit() then 'too_late'
  end;
$$;

revoke all on function public.personalized_change_problem(public.personalized_classes) from public, anon, authenticated;

-- Same answers as book_personalized_class, and the ones of personalized_change_problem.
-- Moving frees the credit and uses one of the month of the new date.
create function public.move_personalized_class(p_class_id uuid, p_coach_id uuid, p_date date, p_starts_at time)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_class public.personalized_classes;
  v_problem text;
  v_other_month boolean;
begin
  perform public.lock_agenda();
  v_class := public.personalized_class_to_change(p_class_id);

  v_problem := coalesce(
    public.personalized_change_problem(v_class),
    public.personalized_slot_problem(v_class.athlete_id, p_coach_id, p_date + p_starts_at, v_class.id)
  );
  if v_problem is not null then
    return jsonb_build_object('status', v_problem);
  end if;

  v_other_month := date_trunc('month', p_date) <> date_trunc('month', v_class.class_date);
  begin
    if v_other_month then
      perform public.personalized_ledger(v_class, 'released', 'Reprogramada');
      if public.personalized_available(v_class.athlete_id, p_date) < 1 then
        raise exception using errcode = 'LP001';
      end if;
    end if;

    update public.personalized_classes c
    set coach_id = p_coach_id,
        class_date = p_date,
        starts_at = p_starts_at,
        ends_at = p_starts_at + public.personalized_class_length(),
        moved_from = v_class.class_date + v_class.starts_at
    where c.id = v_class.id
    returning c.* into v_class;

    if v_other_month then
      perform public.personalized_ledger(v_class, 'scheduled', 'Reprogramada');
    end if;
  exception
    when sqlstate 'LP001' then
      return jsonb_build_object('status', 'no_credits');
    when exclusion_violation then
      return jsonb_build_object('status', 'unavailable');
  end;

  return jsonb_build_object('status', 'saved', 'class', public.personalized_class_json(v_class));
end;
$$;

comment on function public.move_personalized_class(uuid, uuid, date, time) is
  'Athlete (her class, in time) or admin: another hour, day or coach (ADR-0038).';
revoke all on function public.move_personalized_class(uuid, uuid, date, time) from public, anon;
grant execute on function public.move_personalized_class(uuid, uuid, date, time) to authenticated, service_role;

-- The academy cancels: the credit comes back and works this month or the next (ADR-0037).
create function public.academy_cancels_class(p_class_id uuid, p_reason text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_class public.personalized_classes;
begin
  update public.personalized_classes c
  set status = 'cancelled', cancelled_at = now(), cancelled_by = (select auth.uid()), cancel_reason = p_reason
  where c.id = p_class_id and c.status = 'scheduled'
  returning c.* into v_class;
  if v_class.id is not null then
    perform public.personalized_ledger(v_class, 'returned', p_reason);
  end if;
end;
$$;

revoke all on function public.academy_cancels_class(uuid, text) from public, anon, authenticated;

create function public.cancel_personalized_class(p_class_id uuid, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_class public.personalized_classes;
  v_problem text;
  v_reason text := nullif(btrim(p_reason), '');
begin
  perform public.lock_agenda();
  v_class := public.personalized_class_to_change(p_class_id);
  v_problem := public.personalized_change_problem(v_class);
  if v_problem is not null then
    return jsonb_build_object('status', v_problem);
  end if;

  if public.is_admin() then
    if v_reason is null or char_length(v_reason) > 200 then
      raise exception 'cancel_personalized_class: a reason of up to 200 characters is required' using errcode = '23514';
    end if;
    perform public.academy_cancels_class(v_class.id, v_reason);
  else
    update public.personalized_classes c
    set status = 'cancelled', cancelled_at = now(), cancelled_by = v_class.athlete_id
    where c.id = v_class.id;
    perform public.personalized_ledger(v_class, 'released', 'Cancelada por la deportista');
  end if;

  select c.* into v_class from public.personalized_classes c where c.id = p_class_id;
  return jsonb_build_object('status', 'saved', 'class', public.personalized_class_json(v_class));
end;
$$;

comment on function public.cancel_personalized_class(uuid, text) is
  'Admin, with a reason: returns the credit, also for the next month. Athlete, in time: frees the credit, '
  'which still ends with its month (ADR-0037).';
revoke all on function public.cancel_personalized_class(uuid, text) from public, anon;
grant execute on function public.cancel_personalized_class(uuid, text) to authenticated, service_role;

-- Same days as the attendance of a group class (ADR-0013). A missed class does not return
-- the credit: nothing is written in the ledger, it was already used.
create function public.mark_personalized_class(p_class_id uuid, p_status public.attendance_status)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_admin boolean := public.is_admin();
  v_today date := public.bogota_date(now());
  v_class public.personalized_classes;
begin
  if p_status is null then
    raise exception 'mark_personalized_class: a mark is required' using errcode = '23514';
  end if;
  select c.* into v_class
  from public.personalized_classes c
  where c.id = p_class_id
    and (v_is_admin or (public.current_app_role() = 'coach' and c.coach_id = (select auth.uid())))
  for update;
  if v_class.id is null then
    raise exception 'mark_personalized_class: only the coach of the class or an admin' using errcode = '42501';
  end if;

  if v_class.status = 'cancelled' then
    return jsonb_build_object('status', 'cancelled');
  end if;
  if v_class.class_date > v_today
     or (not v_is_admin and v_today > v_class.class_date + public.attendance_coach_days() - 1) then
    return jsonb_build_object('status', 'out_of_window');
  end if;

  update public.personalized_classes c
  set attendance = p_status, marked_at = now(), marked_by = (select auth.uid())
  where c.id = v_class.id
  returning c.* into v_class;
  return jsonb_build_object('status', 'saved', 'class', public.personalized_class_json(v_class));
end;
$$;

comment on function public.mark_personalized_class(uuid, public.attendance_status) is
  'Coach of the class or admin: whether she came (ADR-0013).';
revoke all on function public.mark_personalized_class(uuid, public.attendance_status) from public, anon;
grant execute on function public.mark_personalized_class(uuid, public.attendance_status) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Reads
-- ---------------------------------------------------------------------------

-- Personalized classes between two dates, cancelled ones included, in order: all for an
-- admin (or of one athlete), her own for a coach and for an athlete.
create function public.personalized_agenda(p_from date, p_to date, p_athlete_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role public.app_role := public.current_app_role();
  v_uid uuid := (select auth.uid());
begin
  if v_role is null then
    raise exception 'personalized_agenda: an active account is required' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(public.personalized_class_json(c) order by c.class_date, c.starts_at, c.created_at)
    from public.personalized_classes c
    where c.class_date between p_from and p_to
      and case v_role
        when 'admin' then p_athlete_id is null or c.athlete_id = p_athlete_id
        when 'coach' then c.coach_id = v_uid
        else c.athlete_id = v_uid
      end
  ), '[]'::jsonb);
end;
$$;

comment on function public.personalized_agenda(date, date, uuid) is
  'Personalized classes between two dates: all for an admin, her own for a coach or an athlete.';
revoke all on function public.personalized_agenda(date, date, uuid) from public, anon;
grant execute on function public.personalized_agenda(date, date, uuid) to authenticated, service_role;

-- One class, for whoever can read it (RLS of the table); null otherwise.
create function public.personalized_class(p_class_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.personalized_class_json(c)
  from public.personalized_classes c
  where c.id = p_class_id
    and case public.current_app_role()
      when 'admin' then true
      when 'coach' then c.coach_id = (select auth.uid())
      when 'athlete' then c.athlete_id = (select auth.uid())
      else false
    end;
$$;

comment on function public.personalized_class(uuid) is
  'A personalized class with the names of both, for an admin, its coach or its athlete; null otherwise.';
revoke all on function public.personalized_class(uuid) from public, anon;
grant execute on function public.personalized_class(uuid) to authenticated, service_role;

-- Counters of this month (ADR-0037): bought + carried in = scheduled + available. Taken and
-- missed are part of the scheduled ones.
create function public.personalized_summary(p_athlete_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_athlete uuid := public.personalized_athlete(p_athlete_id);
  v_month date := public.bogota_month(now());
  v_next date := (v_month + interval '1 month')::date;
begin
  return (
    select jsonb_build_object(
      'month', v_month,
      'purchased', b.purchased,
      'carriedIn', b.carried_in,
      'scheduled', count(c.id),
      'taken', count(c.id) filter (where c.attendance = 'present'),
      'missed', count(c.id) filter (where c.attendance = 'absent'),
      'available', public.personalized_available(v_athlete, v_month),
      -- This month and the next one together.
      'bookable', public.personalized_bookable(v_athlete)
    )
    from public.personalized_credit_balance(v_athlete, v_month) b
    left join public.personalized_classes c
      on c.athlete_id = v_athlete and c.status = 'scheduled'
     and c.class_date >= v_month and c.class_date < v_next
    group by b.purchased, b.carried_in
  );
end;
$$;

comment on function public.personalized_summary(uuid) is
  'Athlete (herself) or admin: personalized classes bought, scheduled, taken and available this month.';
revoke all on function public.personalized_summary(uuid) from public, anon;
grant execute on function public.personalized_summary(uuid) to authenticated, service_role;

-- Active athletes the admin can book for: the ones with a credit this month or the next.
create function public.athletes_with_personalized_credits()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'athletes_with_personalized_credits: only an admin' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'available', a.available) order by a.name, a.id)
    from (
      select p.id, public.profile_short_name(p.id) as name,
             public.personalized_bookable(p.id) as available
      from public.profiles p
      where p.role = 'athlete' and p.status = 'active'
        and exists (select 1 from public.personalized_credit_entries e where e.athlete_id = p.id)
    ) a
    where a.available > 0
  ), '[]'::jsonb);
end;
$$;

comment on function public.athletes_with_personalized_credits() is
  'Admin: active athletes with a personalized class to book, and how many.';
revoke all on function public.athletes_with_personalized_credits() from public, anon;
grant execute on function public.athletes_with_personalized_credits() to authenticated, service_role;

notify pgrst, 'reload schema';
