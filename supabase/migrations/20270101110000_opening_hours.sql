-- When the academy opens, when each coach takes personalized classes, and the group
-- classes that do not happen (owner, L74, L75).
--
-- ADR-0038  Weekly hours and dated exceptions, the same shape for the academy and a coach.
-- ADR-0010  Classes are weekly slots of a group; times are local (Bogotá).
-- ADR-0013  A class nobody could attend uses up nothing.
-- ADR-0016  RLS on every client-exposed table; schema only via migrations.

-- Exclusion constraints on a uuid and a range (personalized classes).
create extension if not exists btree_gist with schema extensions;

-- ---------------------------------------------------------------------------
-- weekly_hours and hours_exceptions
-- ---------------------------------------------------------------------------

create table public.weekly_hours (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid references public.profiles (id) on delete cascade,
  weekday smallint not null,
  starts_at time not null,
  ends_at time not null,
  created_at timestamptz not null default now(),

  constraint weekly_hours_weekday_iso check (weekday between 1 and 7),
  constraint weekly_hours_ends_after_starts check (starts_at < ends_at)
);

comment on table public.weekly_hours is
  'Hours of a usual week, several per weekday (ADR-0038): of the academy when coach_id is null, or the '
  'hours in which a coach takes personalized classes. Written only by save_weekly_hours().';
comment on column public.weekly_hours.weekday is 'ISO 8601 weekday: 1 = Monday ... 7 = Sunday.';

create index weekly_hours_coach_idx on public.weekly_hours (coach_id, weekday);

create type public.hours_exception_kind as enum ('closed', 'open');
comment on type public.hours_exception_kind is
  'closed: no classes in those hours; open: hours added to the usual ones. closed wins.';

create table public.hours_exceptions (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid references public.profiles (id) on delete cascade,
  kind public.hours_exception_kind not null,
  from_date date not null,
  to_date date not null,
  starts_at time,
  ends_at time,
  reason text,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),

  constraint hours_exceptions_dates check (from_date <= to_date),
  constraint hours_exceptions_hours check (
    (starts_at is null and ends_at is null and kind = 'closed') or coalesce(starts_at < ends_at, false)
  ),
  constraint hours_exceptions_reason_length check (char_length(reason) between 1 and 120),
  constraint hours_exceptions_closure_reason check (coach_id is not null or kind = 'open' or reason is not null)
);

comment on table public.hours_exceptions is
  'Dates that are not a usual week (ADR-0038): of the academy when coach_id is null, or of a coach. '
  'Without hours, the whole day. Written only by save_hours_exception() and delete_hours_exception().';
comment on column public.hours_exceptions.reason is
  'Required to close the academy; athletes and coaches read it. The one of a coach is only for her and admins.';

create index hours_exceptions_dates_idx on public.hours_exceptions (from_date, to_date);

-- The academy opens every day from 8 to 12 and from 14 to 20 until the admin says otherwise.
insert into public.weekly_hours (weekday, starts_at, ends_at)
select day, hours.starts_at, hours.ends_at
from generate_series(1, 7) as day
cross join (values (time '08:00', time '12:00'), (time '14:00', time '20:00')) as hours (starts_at, ends_at);

create function public.hours_of(p_date date, p_starts_at time, p_ends_at time)
returns tsrange
language sql
immutable
set search_path = ''
as $$
  select case
    when p_starts_at is null then tsrange(p_date::timestamp, p_date::timestamp + interval '1 day')
    else tsrange(p_date + p_starts_at, p_date + p_ends_at)
  end;
$$;

comment on function public.hours_of(date, time, time) is 'Local range of some hours of a date; without hours, the whole day.';
revoke all on function public.hours_of(date, time, time) from public, anon, authenticated;

create function public.day_hours(p_coach_id uuid, p_date date)
returns tsmultirange
language sql
stable
set search_path = ''
as $$
  select
    coalesce((
      select range_agg(public.hours_of(p_date, h.starts_at, h.ends_at))
      from (
        select w.starts_at, w.ends_at
        from public.weekly_hours w
        where w.coach_id is not distinct from p_coach_id and w.weekday = extract(isodow from p_date)
        union all
        select e.starts_at, e.ends_at
        from public.hours_exceptions e
        where e.coach_id is not distinct from p_coach_id and e.kind = 'open'
          and p_date between e.from_date and e.to_date
      ) h
    ), '{}'::tsmultirange)
    - coalesce((
      select range_agg(public.hours_of(p_date, e.starts_at, e.ends_at))
      from public.hours_exceptions e
      where e.coach_id is not distinct from p_coach_id and e.kind = 'closed'
        and p_date between e.from_date and e.to_date
    ), '{}'::tsmultirange);
$$;

comment on function public.day_hours(uuid, date) is
  'Hours of a date: of the academy (null) or of a coach, with its exceptions (ADR-0038).';
revoke all on function public.day_hours(uuid, date) from public, anon, authenticated;

create function public.academy_closed_during(p_date date, p_starts_at time, p_ends_at time)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.hours_exceptions e
    where e.coach_id is null and e.kind = 'closed'
      and p_date between e.from_date and e.to_date
      and public.hours_of(p_date, e.starts_at, e.ends_at) && public.hours_of(p_date, p_starts_at, p_ends_at)
      -- Closing the rest of today does not undo the classes that already started.
      and p_date + p_starts_at > e.created_at at time zone 'America/Bogota'
  );
$$;

comment on function public.academy_closed_during(date, time, time) is
  'Whether a closure takes any part of those hours. Hours outside the usual week are not a closure: a '
  'group saved before the hours changed still trains.';
revoke all on function public.academy_closed_during(date, time, time) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- cancelled_group_classes
-- ---------------------------------------------------------------------------

create table public.cancelled_group_classes (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  class_date date not null,
  starts_at time not null,
  ends_at time not null,
  reason text not null,
  makeup boolean not null,
  makeup_date date,
  makeup_starts_at time,
  makeup_ends_at time,
  exception_id uuid references public.hours_exceptions (id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint cancelled_group_classes_unique unique (group_id, class_date, starts_at),
  constraint cancelled_group_classes_ends_after_starts check (starts_at < ends_at),
  constraint cancelled_group_classes_reason_not_blank check (btrim(reason) <> ''),
  constraint cancelled_group_classes_makeup check (
    num_nonnulls(makeup_date, makeup_starts_at, makeup_ends_at) = 0
    or (makeup and num_nonnulls(makeup_date, makeup_starts_at, makeup_ends_at) = 3 and makeup_starts_at < makeup_ends_at)
  )
);

comment on table public.cancelled_group_classes is
  'Group classes that do not happen, by a closure (exception_id) or one by one, and their make-up (L75). '
  'makeup with no date: still to be scheduled. Written only by the admin functions.';

create index cancelled_group_classes_makeup_idx on public.cancelled_group_classes (makeup_date);
create index cancelled_group_classes_exception_idx on public.cancelled_group_classes (exception_id);

create trigger cancelled_group_classes_set_updated_at before update on public.cancelled_group_classes
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Audit, grants and RLS of the three tables
-- ---------------------------------------------------------------------------

do $$
declare
  v_table text;
begin
  foreach v_table in array array['weekly_hours', 'hours_exceptions', 'cancelled_group_classes'] loop
    execute format(
      'create trigger %I after insert or update or delete on public.%I '
      'for each row execute function public.audit_row_write()', v_table || '_audit', v_table);
    execute format('revoke all on table public.%I from public, anon, authenticated', v_table);
    execute format('grant select on table public.%I to authenticated', v_table);
    execute format('grant all on table public.%I to service_role', v_table);
    execute format('alter table public.%I enable row level security', v_table);
  end loop;
end;
$$;

create policy weekly_hours_select on public.weekly_hours
  for select to authenticated
  using (
    (coach_id is null and (select public.current_app_role()) is not null)
    or (select public.is_admin())
    or coach_id = (select auth.uid())
  );

create policy hours_exceptions_select on public.hours_exceptions
  for select to authenticated
  using (
    (coach_id is null and (select public.current_app_role()) is not null)
    or (select public.is_admin())
    or coach_id = (select auth.uid())
  );

-- Athletes read the changes of their groups through group_class_changes().
create policy cancelled_group_classes_select on public.cancelled_group_classes
  for select to authenticated
  using ((select public.is_admin()) or public.coach_leads_group(group_id));

-- ---------------------------------------------------------------------------
-- Attendance: closed and cancelled classes disappear, make-ups appear, and each class
-- counts in the month it belongs to
-- ---------------------------------------------------------------------------

alter table public.attendance add column counts_on date;
-- Filling a new column is not a mark: updated_at stays, and the audit ignores it.
alter table public.attendance disable trigger attendance_set_updated_at;
update public.attendance set counts_on = class_date;
alter table public.attendance enable trigger attendance_set_updated_at;
alter table public.attendance alter column counts_on set not null;

create function public.attendance_default_counts_on()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.counts_on := coalesce(new.counts_on, new.class_date);
  return new;
end;
$$;

revoke all on function public.attendance_default_counts_on() from public, anon, authenticated;

create trigger attendance_default_counts_on before insert on public.attendance
  for each row execute function public.attendance_default_counts_on();

comment on column public.attendance.counts_on is
  'Date whose month pays for the class: its own, or the one of the cancelled class it makes up (L75).';

create index attendance_athlete_counts_on_idx on public.attendance (athlete_id, counts_on);

drop function public.attendance_classes(date, date);

-- Classes of the existing groups between two dates: the weekly schedule, from the day each
-- slot was created and without closures or cancelled classes; the make-ups; and the
-- classes already marked, also when their slot is gone. A marked class keeps its hours.
create function public.attendance_classes(p_from date, p_to date)
returns table (group_id uuid, class_date date, starts_at time, ends_at time, counts_on date)
language sql
stable
set search_path = ''
as $$
  select distinct on (c.group_id, c.class_date, c.starts_at)
    c.group_id, c.class_date, c.starts_at, c.ends_at, c.counts_on
  from (
    select a.group_id, a.class_date, a.starts_at, a.ends_at, a.counts_on, 0 as source
    from public.attendance a
    where a.group_id is not null and a.class_date between p_from and p_to
    union all
    select x.group_id, x.makeup_date, x.makeup_starts_at, x.makeup_ends_at, x.class_date, 1
    from public.cancelled_group_classes x
    where x.makeup_date between p_from and p_to
    union all
    select s.group_id, day.at::date, s.starts_at, s.ends_at, day.at::date, 2
    from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') as day (at)
    join public.schedules s on s.weekday = extract(isodow from day.at)
    where public.bogota_date(s.created_at) <= day.at::date
      and not public.academy_closed_during(day.at::date, s.starts_at, s.ends_at)
      and not exists (
        select 1 from public.cancelled_group_classes x
        where x.group_id = s.group_id and x.class_date = day.at::date and x.starts_at = s.starts_at
      )
  ) c
  order by c.group_id, c.class_date, c.starts_at, c.source;
$$;

revoke all on function public.attendance_classes(date, date) from public, anon, authenticated;

-- As in 20261231200000, and the mark keeps the month that pays for the class.
create or replace function public.save_attendance(
  p_group_id uuid,
  p_class_date date,
  p_starts_at time,
  p_marks jsonb,
  p_sent_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_admin boolean := public.is_admin();
  v_group_name text;
  v_ends_at time;
  v_counts_on date;
  v_last_day date;
  v_mark record;
  v_at timestamptz;
  v_row public.attendance;
  v_outcome text;
  v_reason text;
  v_results jsonb := '[]'::jsonb;
begin
  if not v_is_admin and not public.coach_leads_group(p_group_id) then
    raise exception 'save_attendance: only the coach of the group or an admin' using errcode = '42501';
  end if;

  if p_sent_at is null or p_marks is null or jsonb_typeof(p_marks) <> 'array'
     or jsonb_array_length(p_marks) not between 1 and 500 then
    raise exception 'save_attendance: between 1 and 500 marks are required' using errcode = '23514';
  end if;

  if p_class_date is null or p_class_date > public.bogota_date(now()) then
    raise exception 'save_attendance: the class has not happened yet' using errcode = '23514';
  end if;

  select g.name into v_group_name from public.groups g where g.id = p_group_id;

  select c.ends_at, c.counts_on into v_ends_at, v_counts_on
  from public.attendance_classes(p_class_date, p_class_date) c
  where c.group_id = p_group_id and c.starts_at = p_starts_at;

  if v_group_name is null or v_ends_at is null then
    raise exception 'save_attendance: the group has no class on % at %', p_class_date, p_starts_at
      using errcode = 'P0002';
  end if;

  if not v_is_admin then
    v_last_day := p_class_date + public.attendance_coach_days() - 1;
  end if;

  -- Two devices marking the same class wait for each other.
  perform pg_advisory_xact_lock(
    hashtext('attendance:' || p_group_id::text || p_class_date::text || p_starts_at::text)
  );

  for v_mark in
    select r.id, r.athlete_id, r.status, r.marked_at
    from jsonb_to_recordset(p_marks)
      as r (id uuid, athlete_id uuid, status public.attendance_status, marked_at timestamptz)
    order by r.marked_at
  loop
    if v_mark.id is null or v_mark.athlete_id is null or v_mark.status is null or v_mark.marked_at is null then
      raise exception 'save_attendance: incomplete mark' using errcode = '23514';
    end if;

    v_at := now() - greatest(p_sent_at - v_mark.marked_at, interval '0');
    v_reason := null;

    select a.* into v_row
    from public.attendance a
    where a.group_id = p_group_id and a.class_date = p_class_date
      and a.starts_at = p_starts_at and a.athlete_id = v_mark.athlete_id;

    if v_row.mark_id = v_mark.id then
      v_outcome := 'applied';
    elsif v_row.id is null and not public.in_group_on(v_mark.athlete_id, p_group_id, p_class_date) then
      v_outcome := 'rejected';
      v_reason := 'not_in_group';
    elsif public.bogota_date(v_at) < p_class_date or public.bogota_date(v_at) > v_last_day then
      v_outcome := 'rejected';
      v_reason := 'out_of_window';
    elsif v_row.marked_at > v_at then
      v_outcome := 'superseded';
    else
      insert into public.attendance as a (
        group_id, group_name, class_date, starts_at, ends_at, counts_on,
        athlete_id, status, mark_id, marked_at, marked_by
      )
      values (
        p_group_id, v_group_name, p_class_date, p_starts_at, v_ends_at, v_counts_on,
        v_mark.athlete_id, v_mark.status, v_mark.id, v_at, (select auth.uid())
      )
      on conflict on constraint attendance_one_per_class do update
      set status = excluded.status,
          mark_id = excluded.mark_id,
          marked_at = excluded.marked_at,
          marked_by = excluded.marked_by
      returning a.* into v_row;
      v_outcome := 'applied';
    end if;

    v_results := v_results || jsonb_build_object(
      'markId', v_mark.id,
      'athleteId', v_mark.athlete_id,
      'outcome', v_outcome,
      'reason', v_reason,
      'status', v_row.status,
      'markedAt', v_row.marked_at,
      'markedBy', public.profile_short_name(v_row.marked_by)
    );
  end loop;

  return v_results;
end;
$$;

-- As in 20261231200000, with the classes that count in the month: a make-up held the next
-- month is still of the month of the class it makes up.
create or replace function public.athlete_attendance(p_athlete_id uuid, p_month date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_from date := date_trunc('month', p_month)::date;
  v_to date := (v_from + interval '1 month - 1 day')::date;
  v_today date := public.bogota_date(now());
begin
  if not public.is_admin() then
    raise exception 'athlete_attendance: only an admin' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'paidClasses', (
      select coalesce(c.classes_included, c.package_classes_per_month)
      from public.monthly_charges c
      where c.athlete_id = p_athlete_id and c.period = v_from
    ),
    'classes', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'groupId', k.group_id,
          'groupName', k.group_name,
          'date', k.class_date,
          'startsAt', to_char(k.starts_at, 'HH24:MI'),
          'status', k.status,
          'markedAt', k.marked_at,
          'markedBy', public.profile_short_name(k.marked_by)
        )
        order by k.class_date desc, k.starts_at desc, k.group_name
      )
      from (
        select a.group_id, coalesce(g.name, a.group_name) as group_name,
               a.class_date, a.starts_at, a.status, a.marked_at, a.marked_by
        from public.attendance a
        left join public.groups g on g.id = a.group_id
        where a.athlete_id = p_athlete_id and a.counts_on between v_from and v_to
        union all
        select c.group_id, g.name, c.class_date, c.starts_at, null, null, null
        from public.attendance_classes(v_from, v_today) c
        join public.groups g on g.id = c.group_id
        where c.counts_on between v_from and v_to
          and public.in_group_on(p_athlete_id, c.group_id, c.class_date)
          and not exists (
            select 1 from public.attendance a
            where a.athlete_id = p_athlete_id and a.group_id = c.group_id
              and a.class_date = c.class_date and a.starts_at = c.starts_at
          )
      ) k
    ), '[]'::jsonb)
  );
end;
$$;

-- As in 20261231234500, by the month that pays for each class.
create or replace function public.my_class_usage(p_month date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_from date := date_trunc('month', p_month)::date;
  v_athlete uuid := (select auth.uid());
begin
  if public.current_app_role() is distinct from 'athlete'::public.app_role then
    raise exception 'my_class_usage: only an athlete' using errcode = '42501';
  end if;
  if v_from is null then
    raise exception 'my_class_usage: a month is required' using errcode = '23514';
  end if;

  return (
    select jsonb_build_object(
      -- Same count as public.athlete_attendance().
      'paidClasses', (
        select coalesce(c.classes_included, c.package_classes_per_month)
        from public.monthly_charges c
        where c.athlete_id = v_athlete and c.period = v_from
      ),
      'takenClasses', count(*) filter (where a.status = 'present'),
      'missedClasses', count(*) filter (where a.status = 'absent')
    )
    from public.attendance a
    where a.athlete_id = v_athlete
      and a.counts_on >= v_from
      and a.counts_on < v_from + interval '1 month'
  );
end;
$$;

notify pgrst, 'reload schema';
