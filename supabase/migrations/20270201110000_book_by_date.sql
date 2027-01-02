-- Personalized classes by date: the athlete picks a day and an hour of the academy, and the admin
-- assigns the coach afterwards (owner, L109). It replaces the choice of coach of L74.
--
-- ADR-0038  An hour can be booked when the academy is open, the athlete has no other class then and
--           there is room: at most personalized_max_per_hour at the same time, which the admin sets.
--           The group classes of that hour are only information. Losing the coach no longer loses
--           the class: it waits for another one. Closing the academy still cancels it.
-- ADR-0037  Nothing changes in the credits.
-- ADR-0016  RLS on every client-exposed table; schema only via migrations.
--
-- The version of the app before this one still books with a coach: bookable_hours(),
-- book_personalized_class() and move_personalized_class() stay for it, with personalized_slots()
-- and personalized_slot_problem(). The next migration can drop the five.

-- ---------------------------------------------------------------------------
-- Settings: how many at the same hour
-- ---------------------------------------------------------------------------

create or replace function public.settings_check_range()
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
    ('personalized_max_per_hour', 1, 20),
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

drop trigger settings_check_range on public.settings;
create trigger settings_check_range
  before insert or update on public.settings
  for each row
  when (new.key in (
    'attendance_coach_days', 'personalized_class_minutes', 'personalized_max_per_hour', 'personalized_notice_hours',
    'receipt_retention_months'
  ))
  execute function public.settings_check_range();

alter table public.settings disable trigger settings_audit;
insert into public.settings (key, value, is_public) values ('personalized_max_per_hour', '3', true)
on conflict (key) do nothing;
alter table public.settings enable trigger settings_audit;

create function public.personalized_max_per_hour()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select (s.value)::integer from public.settings s where s.key = 'personalized_max_per_hour'), 3);
$$;

comment on function public.personalized_max_per_hour() is
  'How many personalized classes the academy gives at the same hour (L109). A lower one cancels nothing; an '
  'admin can go over it.';
revoke all on function public.personalized_max_per_hour() from public, anon, authenticated;

-- The same function with one rule more. The app before this one calls it without it.
drop function public.save_academy_rules(integer, date, integer, integer, integer);

create function public.save_academy_rules(
  p_due_day integer default null,
  p_due_from date default null,
  p_coach_days integer default null,
  p_notice_hours integer default null,
  p_retention_months integer default null,
  p_max_per_hour integer default null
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
    ('personalized_max_per_hour', p_max_per_hour),
    ('personalized_notice_hours', p_notice_hours),
    ('receipt_retention_months', p_retention_months)
  ) as v (key, value)
  where v.value is not null
  on conflict (key) do update set value = excluded.value where s.value <> excluded.value;

  return 'saved';
end;
$$;

comment on function public.save_academy_rules(integer, date, integer, integer, integer, integer) is
  'Admin: rules of the academy in "Configuración" (ADR-0036). The last day to pay starts next month; the '
  'other ones, at once, without touching booked classes or receipts already uploaded.';
revoke all on function public.save_academy_rules(integer, date, integer, integer, integer, integer) from public, anon;
grant execute on function public.save_academy_rules(integer, date, integer, integer, integer, integer)
  to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- A class without a coach
-- ---------------------------------------------------------------------------

-- The classes already booked keep theirs.
alter table public.personalized_classes alter column coach_id drop not null;
comment on column public.personalized_classes.coach_id is
  'Who gives it, assigned by an admin; null while nobody is (L109). The constraint personalized_classes_coach_free '
  'does not compare the nulls.';

alter table public.personalized_classes
  add column coach_despite text[] not null default '{}',
  add constraint personalized_classes_coach_despite check (
    coach_despite <@ array['hours', 'group'] and (coach_id is not null or coach_despite = '{}')
  );
comment on column public.personalized_classes.coach_despite is
  'What the admin knew when assigning the coach: hours, she does not work then; group, she has a group class '
  'then. Later changes do not take her out of the class because of it.';

create or replace function public.personalized_classes_check_people()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform public.assert_profile_role(new.athlete_id, 'athlete', false, 'personalized_classes');
  if new.coach_id is not null then
    perform public.assert_profile_role(new.coach_id, 'coach', false, 'personalized_classes');
  end if;
  return new;
end;
$$;

comment on table public.personalized_classes is
  'One-to-one classes with date and hour, chosen by the athlete, and a coach, assigned by an admin (ADR-0038, '
  'L109). A scheduled one holds a credit of the month of class_date. Written only by the functions of this '
  'module; the constraints *_free stop two classes of a coach or an athlete at the same time.';

-- How a coach is at some hours: whether she is active, works and already has a personalized class,
-- and her group classes. p_ignore is the class being assigned or moved.
create function public.personalized_coach_at(p_coach_id uuid, p_during tsrange, p_ignore uuid default null)
returns table (active boolean, works boolean, busy boolean, group_classes jsonb)
language sql
stable
set search_path = ''
as $$
  select
    exists (select 1 from public.profiles p where p.id = p_coach_id and p.role = 'coach' and p.status = 'active'),
    p_during <@ public.day_hours(p_coach_id, lower(p_during)::date),
    exists (
      select 1 from public.personalized_classes x
      where x.coach_id = p_coach_id and x.status = 'scheduled' and x.during && p_during and x.id is distinct from p_ignore
    ),
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', g.name, 'startsAt', to_char(c.starts_at, 'HH24:MI'), 'endsAt', to_char(c.ends_at, 'HH24:MI')
      ) order by c.starts_at, g.name)
      from public.attendance_classes(lower(p_during)::date, lower(p_during)::date) c
      join public.groups g on g.id = c.group_id
      where g.coach_id = p_coach_id and public.hours_of(c.class_date, c.starts_at, c.ends_at) && p_during
    ), '[]'::jsonb);
$$;

revoke all on function public.personalized_coach_at(uuid, tsrange, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The hours of the academy, for an athlete
-- ---------------------------------------------------------------------------

-- The one definition of an hour that can be booked, for the calendar and for the booking itself.
-- Hours go one after another from the start of each open range, from p_from_time on. booked: the
-- personalized classes of the academy then; hers: she already has a class then. p_ignore is the
-- class being moved.
create function public.personalized_hours(
  p_athlete_id uuid, p_from date, p_to date, p_from_time timestamp, p_ignore uuid default null
)
returns table (starts timestamp, booked integer, hers boolean)
language sql
stable
set search_path = ''
as $$
  with
  slots as materialized (
    select start.at as starts, tsrange(start.at, start.at + l.length) as during
    from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') as day (at)
    cross join (select public.personalized_class_length() as length) l
    cross join lateral unnest(public.day_hours(null, day.at::date)) as span
    cross join lateral generate_series(lower(span), upper(span) - l.length, l.length) as start (at)
    where start.at >= p_from_time
  ),
  classes as materialized (
    select x.athlete_id, x.during
    from public.personalized_classes x
    where x.status = 'scheduled' and x.class_date between p_from and p_to and x.id is distinct from p_ignore
  ),
  hers as materialized (
    select public.hours_of(c.class_date, c.starts_at, c.ends_at) as during
    from public.attendance_classes(p_from, p_to) c
    where public.in_group_on(p_athlete_id, c.group_id, c.class_date)
    union all
    select x.during from classes x where x.athlete_id = p_athlete_id
  )
  select s.starts,
         (select count(*) from classes x where x.during && s.during)::integer,
         exists (select 1 from hers h where h.during && s.during)
  from slots s;
$$;

comment on function public.personalized_hours(uuid, date, date, timestamp, uuid) is
  'Hours of the academy for a personalized class of an athlete, and how each one is (ADR-0038, L109).';
revoke all on function public.personalized_hours(uuid, date, date, timestamp, uuid) from public, anon, authenticated;

-- Null when the hour can be booked now; otherwise why not.
create function public.personalized_hour_problem(
  p_athlete_id uuid, p_starts timestamp, p_over_limit boolean, p_ignore uuid default null
)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_hour record;
begin
  if p_starts is null then
    return 'unavailable';
  elsif p_starts < public.personalized_limit() then
    return 'too_late';
  elsif not exists (
    select 1 from public.profiles p where p.id = p_athlete_id and p.role = 'athlete' and p.status = 'active'
  ) then
    return 'unavailable';
  end if;

  select h.booked, h.hers into v_hour
  from public.personalized_hours(p_athlete_id, p_starts::date, p_starts::date, p_starts, p_ignore) h
  where h.starts = p_starts;
  if not found or v_hour.hers then
    return 'unavailable';
  elsif v_hour.booked >= public.personalized_max_per_hour() and not (public.is_admin() and coalesce(p_over_limit, false)) then
    return 'full';
  end if;
  return null;
end;
$$;

revoke all on function public.personalized_hour_problem(uuid, timestamp, boolean, uuid) from public, anon, authenticated;

-- What the calendar shows: the days with hours of the months in which she has a credit, this one or
-- the next (to move a class, also the ones of its own month), each hour with its state, and the group
-- classes of those days, which are only information: group and levels, never who trains in them.
--   free | full | hers (she has another class) | current (the class being moved)
create function public.bookable_calendar(p_athlete_id uuid default null, p_class_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_athlete uuid := public.personalized_athlete(p_athlete_id);
  v_is_admin boolean := public.is_admin();
  v_this date := public.bogota_month(now());
  v_next date := (v_this + interval '1 month')::date;
  v_max integer := public.personalized_max_per_hour();
  v_available integer[] := array[
    public.personalized_available(v_athlete, v_this), public.personalized_available(v_athlete, v_next)
  ];
  v_class timestamp;
  v_from date;
  v_to date;
begin
  if p_class_id is not null then
    select c.class_date + c.starts_at into v_class
    from public.personalized_classes c
    where c.id = p_class_id and c.athlete_id = v_athlete;
    if not found then
      raise exception 'bookable_calendar: unknown class' using errcode = 'P0002';
    end if;
  end if;

  if v_available[1] > 0 or date_trunc('month', v_class) = v_this then
    v_from := public.bogota_date(now());
    v_to := v_next - 1;
  end if;
  if v_available[2] > 0 or date_trunc('month', v_class) = v_next then
    v_from := coalesce(v_from, v_next);
    v_to := (v_next + interval '1 month - 1 day')::date;
  end if;

  return jsonb_build_object(
    'classMinutes', extract(epoch from public.personalized_class_length()) / 60,
    'noticeHours', extract(epoch from public.personalized_notice()) / 3600,
    'maxPerHour', v_max,
    'months', jsonb_build_array(
      jsonb_build_object('month', v_this, 'available', v_available[1]),
      jsonb_build_object('month', v_next, 'available', v_available[2])
    ),
    'bookable', public.personalized_bookable(v_athlete),
    'days', coalesce((
      select jsonb_agg(jsonb_build_object('date', day.date, 'hours', day.hours) order by day.date)
      from (
        select h.starts::date as date,
               jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
                 'startsAt', to_char(h.starts, 'HH24:MI'),
                 'state', case
                   when h.starts = v_class then 'current'
                   when h.hers then 'hers'
                   when h.booked >= v_max then 'full'
                   else 'free'
                 end,
                 'booked', case when v_is_admin then h.booked end
               )) order by h.starts) as hours
        from public.personalized_hours(v_athlete, v_from, v_to, public.personalized_limit(), p_class_id) h
        where v_from is not null
        group by h.starts::date
      ) day
    ), '[]'::jsonb),
    'groups', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', g.id, 'name', g.name, 'discipline', d.name, 'hasLevels', d.has_levels,
        'levels', g.levels, 'recreational', g.recreational
      ) order by g.name, g.id)
      from public.groups g
      join public.disciplines d on d.id = g.discipline_id
      where v_from is not null
    ), '[]'::jsonb),
    'groupClasses', coalesce((
      select jsonb_agg(jsonb_build_object(
        'groupId', c.group_id, 'date', c.class_date,
        'startsAt', to_char(c.starts_at, 'HH24:MI'), 'endsAt', to_char(c.ends_at, 'HH24:MI')
      ) order by c.class_date, c.starts_at, c.group_id)
      from public.attendance_classes(v_from, v_to) c
      where v_from is not null
    ), '[]'::jsonb)
  );
end;
$$;

comment on function public.bookable_calendar(uuid, uuid) is
  'Athlete (herself) or admin (any athlete): credits of this month and the next, the hours of the academy in '
  'the months with credits and the group classes then (ADR-0038, L109). booked: only for an admin.';
revoke all on function public.bookable_calendar(uuid, uuid) from public, anon;
grant execute on function public.bookable_calendar(uuid, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Book and move
-- ---------------------------------------------------------------------------

-- The hour is already checked and the agenda locked: takes the credit and writes the class.
create function public.personalized_book(p_athlete_id uuid, p_coach_id uuid, p_starts timestamp)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_class public.personalized_classes;
begin
  if public.personalized_available(p_athlete_id, p_starts::date) < 1 then
    return jsonb_build_object('status', 'no_credits');
  end if;
  insert into public.personalized_classes (athlete_id, coach_id, class_date, starts_at, ends_at)
  values (p_athlete_id, p_coach_id, p_starts::date, p_starts::time, p_starts::time + public.personalized_class_length())
  returning * into v_class;
  perform public.personalized_ledger(v_class, 'scheduled');
  return jsonb_build_object('status', 'saved', 'class', public.personalized_class_json(v_class));
exception
  when exclusion_violation then
    return jsonb_build_object('status', 'unavailable');
end;
$$;

revoke all on function public.personalized_book(uuid, uuid, timestamp) from public, anon, authenticated;

-- Answers {"status": "saved", "class"} or a status that explains why not:
--   unavailable  the academy does not open then, or she has another class
--   full         personalized_max_per_hour reached; an admin can go over it with p_over_limit
--   too_late     less than personalized_notice_hours left (never for an admin, unless it is past)
--   no_credits   no credit for the month of that date
create function public.book_personalized_hour(
  p_date date, p_starts_at time, p_athlete_id uuid default null, p_over_limit boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_athlete uuid := public.personalized_athlete(p_athlete_id);
  v_problem text;
begin
  -- Two athletes after the last place wait for each other here.
  perform public.lock_agenda();
  v_problem := public.personalized_hour_problem(v_athlete, p_date + p_starts_at, p_over_limit);
  if v_problem is not null then
    return jsonb_build_object('status', v_problem);
  end if;
  return public.personalized_book(v_athlete, null, p_date + p_starts_at);
end;
$$;

comment on function public.book_personalized_hour(date, time, uuid, boolean) is
  'Athlete (herself) or admin: books an hour of the academy with a credit of its month. The class waits for its '
  'coach (ADR-0038, L109).';
revoke all on function public.book_personalized_hour(date, time, uuid, boolean) from public, anon;
grant execute on function public.book_personalized_hour(date, time, uuid, boolean) to authenticated, service_role;

-- The hour is already checked and the agenda locked. Frees the credit and uses one of the month of the
-- new date.
create function public.personalized_move(p_class public.personalized_classes, p_coach_id uuid, p_starts timestamp)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_class public.personalized_classes := p_class;
  v_other_month boolean := date_trunc('month', p_starts) <> date_trunc('month', p_class.class_date);
begin
  if v_other_month then
    perform public.personalized_ledger(v_class, 'released', 'Reprogramada');
    if public.personalized_available(v_class.athlete_id, p_starts::date) < 1 then
      raise exception using errcode = 'LP001';
    end if;
  end if;

  update public.personalized_classes c
  set coach_id = p_coach_id,
      coach_despite = '{}',
      class_date = p_starts::date,
      starts_at = p_starts::time,
      ends_at = p_starts::time + public.personalized_class_length(),
      moved_from = p_class.class_date + p_class.starts_at
  where c.id = p_class.id
  returning c.* into v_class;

  if v_other_month then
    perform public.personalized_ledger(v_class, 'scheduled', 'Reprogramada');
  end if;
  return jsonb_build_object('status', 'saved', 'class', public.personalized_class_json(v_class));
exception
  when sqlstate 'LP001' then
    return jsonb_build_object('status', 'no_credits');
  when exclusion_violation then
    return jsonb_build_object('status', 'unavailable');
end;
$$;

revoke all on function public.personalized_move(public.personalized_classes, uuid, timestamp) from public, anon, authenticated;

-- Same answers as book_personalized_hour, and the ones of personalized_change_problem. Her coach goes on
-- with her when she is free at the new hour; otherwise the class waits for another one.
create function public.move_personalized_hour(
  p_class_id uuid, p_date date, p_starts_at time, p_over_limit boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_class public.personalized_classes;
  v_starts timestamp := p_date + p_starts_at;
  v_problem text;
  v_keeps boolean;
begin
  perform public.lock_agenda();
  v_class := public.personalized_class_to_change(p_class_id);
  v_problem := coalesce(
    public.personalized_change_problem(v_class),
    case when v_starts = v_class.class_date + v_class.starts_at then 'unavailable' end,
    public.personalized_hour_problem(v_class.athlete_id, v_starts, p_over_limit, v_class.id)
  );
  if v_problem is not null then
    return jsonb_build_object('status', v_problem);
  end if;

  select a.active and a.works and not a.busy and a.group_classes = '[]' into v_keeps
  from public.personalized_coach_at(
    v_class.coach_id, tsrange(v_starts, v_starts + public.personalized_class_length()), v_class.id
  ) a;
  return public.personalized_move(v_class, case when v_keeps then v_class.coach_id end, v_starts);
end;
$$;

comment on function public.move_personalized_hour(uuid, date, time, boolean) is
  'Athlete (her class, in time) or admin: another day or hour (ADR-0038, L109).';
revoke all on function public.move_personalized_hour(uuid, date, time, boolean) from public, anon;
grant execute on function public.move_personalized_hour(uuid, date, time, boolean) to authenticated, service_role;

-- For the version of the app before this one, with the limit of today. To be dropped with it.
create or replace function public.book_personalized_class(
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
begin
  perform public.lock_agenda();
  v_problem := coalesce(
    public.personalized_slot_problem(v_athlete, p_coach_id, p_date + p_starts_at),
    public.personalized_hour_problem(v_athlete, p_date + p_starts_at, true)
  );
  if v_problem is not null then
    return jsonb_build_object('status', case v_problem when 'full' then 'unavailable' else v_problem end);
  end if;
  return public.personalized_book(v_athlete, p_coach_id, p_date + p_starts_at);
end;
$$;

create or replace function public.move_personalized_class(p_class_id uuid, p_coach_id uuid, p_date date, p_starts_at time)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_class public.personalized_classes;
  v_problem text;
begin
  perform public.lock_agenda();
  v_class := public.personalized_class_to_change(p_class_id);
  v_problem := coalesce(
    public.personalized_change_problem(v_class),
    public.personalized_slot_problem(v_class.athlete_id, p_coach_id, p_date + p_starts_at, v_class.id),
    public.personalized_hour_problem(v_class.athlete_id, p_date + p_starts_at, true, v_class.id)
  );
  if v_problem is not null then
    return jsonb_build_object('status', case v_problem when 'full' then 'unavailable' else v_problem end);
  end if;
  return public.personalized_move(v_class, p_coach_id, p_date + p_starts_at);
end;
$$;

comment on function public.book_personalized_class(uuid, date, time, uuid) is
  'Only for the version of the app before L109, which chose the coach. Use book_personalized_hour().';
comment on function public.move_personalized_class(uuid, uuid, date, time) is
  'Only for the version of the app before L109, which chose the coach. Use move_personalized_hour().';
comment on function public.bookable_hours(uuid, uuid) is
  'Only for the version of the app before L109, which chose the coach. Use bookable_calendar().';

-- ---------------------------------------------------------------------------
-- The admin assigns the coach
-- ---------------------------------------------------------------------------

-- Active coaches for a class, the free ones first. busy: another personalized class then, so she
-- cannot; not working then or a group class is a warning, and the admin decides.
create function public.class_coaches(p_class_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_during tsrange;
begin
  perform public.assert_admin('class_coaches');
  select c.during into v_during from public.personalized_classes c where c.id = p_class_id;
  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'id', p.id, 'name', public.profile_short_name(p.id),
        'works', a.works, 'busy', a.busy, 'groupClasses', a.group_classes
      )
      order by a.busy, not a.works, a.group_classes <> '[]', p.first_name, p.first_surname, p.id
    )
    from public.profiles p
    cross join lateral public.personalized_coach_at(p.id, v_during, p_class_id) a
    where p.role = 'coach' and p.status = 'active' and v_during is not null
  ), '[]'::jsonb);
end;
$$;

comment on function public.class_coaches(uuid) is
  'Admin: who can give a personalized class, and what each one has then (ADR-0038, L109).';
revoke all on function public.class_coaches(uuid) from public, anon;
grant execute on function public.class_coaches(uuid) to authenticated, service_role;

-- p_coach_id null leaves the class without a coach. p_was: the coach the admin saw. Also for a class
-- that passed with nobody assigned, so it can say who gave it.
--   saved | cancelled | marked (its attendance is recorded, and its coach with it)
--   changed            another admin assigned somebody else meanwhile
--   coach_busy         she has another personalized class then
--   coach_unavailable  she is not an active coach any more
create function public.assign_personalized_coach(p_class_id uuid, p_coach_id uuid, p_was uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_class public.personalized_classes;
  v_at record;
  v_despite text[] := '{}';
begin
  perform public.assert_admin('assign_personalized_coach');
  perform public.lock_agenda();
  v_class := public.personalized_class_to_change(p_class_id);

  if v_class.status = 'cancelled' then
    return jsonb_build_object('status', 'cancelled');
  elsif v_class.coach_id is not distinct from p_coach_id then
    return jsonb_build_object('status', 'saved', 'class', public.personalized_class_json(v_class));
  elsif v_class.attendance is not null and v_class.coach_id is not null then
    return jsonb_build_object('status', 'marked');
  elsif v_class.coach_id is distinct from p_was then
    return jsonb_build_object('status', 'changed');
  end if;

  if p_coach_id is not null then
    select * into v_at from public.personalized_coach_at(p_coach_id, v_class.during, v_class.id);
    if not v_at.active then
      return jsonb_build_object('status', 'coach_unavailable');
    elsif v_at.busy then
      return jsonb_build_object('status', 'coach_busy');
    end if;
    v_despite := case when v_at.works then '{}'::text[] else array['hours'] end
      || case when v_at.group_classes = '[]' then '{}'::text[] else array['group'] end;
  end if;

  update public.personalized_classes c
  set coach_id = p_coach_id, coach_despite = v_despite
  where c.id = v_class.id
  returning c.* into v_class;
  return jsonb_build_object('status', 'saved', 'class', public.personalized_class_json(v_class));
end;
$$;

comment on function public.assign_personalized_coach(uuid, uuid, uuid) is
  'Admin: who gives a personalized class, or nobody for now (ADR-0038, L109).';
revoke all on function public.assign_personalized_coach(uuid, uuid, uuid) from public, anon;
grant execute on function public.assign_personalized_coach(uuid, uuid, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Changes of the admin: what loses the class and what only loses the coach
-- ---------------------------------------------------------------------------

-- As in 20270101130000, without the coach: the academy, and the athlete.
create or replace function public.agenda_misfits()
returns uuid[]
language sql
stable
set search_path = ''
as $$
  select coalesce(array_agg(c.id), '{}')
  from public.personalized_classes c
  join public.profiles athlete on athlete.id = c.athlete_id
  where c.status = 'scheduled' and c.attendance is null
    and c.class_date + c.starts_at > public.bogota_now()
    and (
      athlete.status <> 'active'
      or not c.during <@ public.day_hours(null, c.class_date)
      or exists (
        select 1
        from public.attendance_classes(c.class_date, c.class_date) k
        where public.hours_of(k.class_date, k.starts_at, k.ends_at) && c.during
          and public.in_group_on(c.athlete_id, k.group_id, c.class_date)
      )
    );
$$;

comment on function public.agenda_misfits() is
  'Coming personalized classes that cannot be given: the academy is closed, or the athlete has a group class '
  'then or is no longer active.';

create function public.agenda_without_coach()
returns uuid[]
language sql
stable
set search_path = ''
as $$
  select coalesce(array_agg(c.id), '{}')
  from public.personalized_classes c
  cross join lateral public.personalized_coach_at(c.coach_id, c.during, c.id) a
  where c.status = 'scheduled' and c.attendance is null and c.coach_id is not null
    and c.class_date + c.starts_at > public.bogota_now()
    and (
      not a.active
      or (not a.works and not 'hours' = any (c.coach_despite))
      or (a.group_classes <> '[]' and not 'group' = any (c.coach_despite))
    );
$$;

comment on function public.agenda_without_coach() is
  'Coming personalized classes whose coach cannot give them any more: hours, a group class or her account. What '
  'the admin knew when assigning her does not count (coach_despite).';
revoke all on function public.agenda_without_coach() from public, anon, authenticated;

-- The classes already booked that are in that case keep their coach, as if the admin had seen it.
update public.personalized_classes c
set coach_despite = case when a.works then '{}'::text[] else array['hours'] end
  || case when a.group_classes = '[]' then '{}'::text[] else array['group'] end
from (
  select x.id, at.works, at.group_classes
  from public.personalized_classes x
  cross join lateral public.personalized_coach_at(x.coach_id, x.during, x.id) at
  where x.id = any (public.agenda_without_coach())
) a
where a.id = c.id;

create function public.personalized_loses_coach(p_class_ids uuid[])
returns void
language sql
set search_path = ''
as $$
  update public.personalized_classes c set coach_id = null, coach_despite = '{}' where c.id = any (p_class_ids);
$$;

revoke all on function public.personalized_loses_coach(uuid[]) from public, anon, authenticated;

-- As in 20270101130000. The list to confirm also has the classes that only lose their coach, with
-- "keepsClass": confirmed, those stay booked and wait for another one.
create or replace function public.settle_misfits(p_before uuid[], p_confirmed uuid[], p_reason text)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_misfits uuid[] := public.agenda_misfits();
  v_lost uuid[];
  v_waiting uuid[];
  v_id uuid;
begin
  select coalesce(array_agg(m.id), '{}') into v_lost from unnest(v_misfits) as m (id) where m.id <> all (p_before);
  select coalesce(array_agg(w.id), '{}') into v_waiting
  from unnest(public.agenda_without_coach()) as w (id)
  where w.id <> all (v_misfits);

  if not (v_lost || v_waiting) <@ coalesce(p_confirmed, '{}') then
    return (
      select jsonb_agg(
        public.personalized_class_json(c) || jsonb_build_object('keepsClass', c.id = any (v_waiting))
        order by c.class_date, c.starts_at, public.profile_short_name(c.athlete_id)
      )
      from public.personalized_classes c
      where c.id = any (v_lost || v_waiting)
    );
  end if;
  foreach v_id in array v_lost loop
    perform public.academy_cancels_class(v_id, p_reason);
  end loop;
  perform public.personalized_loses_coach(v_waiting);
  return null;
end;
$$;

-- An athlete who stops being active loses her coming classes; the ones of a coach wait for another.
create or replace function public.profiles_cancel_agenda()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
  v_id uuid;
begin
  perform public.lock_agenda();
  select coalesce(array_agg(c.id), '{}') into v_ids
  from public.personalized_classes c
  where new.id in (c.athlete_id, c.coach_id)
    and c.status = 'scheduled' and c.attendance is null
    and c.class_date + c.starts_at > public.bogota_now();

  if new.role = 'coach' then
    perform public.personalized_loses_coach(v_ids);
  else
    foreach v_id in array v_ids loop
      perform public.academy_cancels_class(v_id, 'La cuenta dejó de estar activa');
    end loop;
  end if;
  return null;
end;
$$;

-- As in 20270104100000: her classes, and the ones the new coaches of her groups cannot give any more,
-- stay booked without a coach. The admin still sees them before anything changes.
create or replace function public.retire_coach(
  p_coach_id uuid,
  p_reason_kind public.status_reason_kind,
  p_reason text default null,
  p_groups jsonb default '[]',
  p_confirmed uuid[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := case when p_reason_kind = 'other' then nullif(btrim(p_reason), '') end;
  v_status public.account_status;
  v_waiting uuid[];
  v_classes jsonb;
begin
  perform public.assert_admin('retire_coach');
  if p_reason_kind is null or (p_reason_kind = 'other' and v_reason is null) or char_length(v_reason) > 300 then
    raise exception 'retire_coach: a reason of up to 300 characters is required' using errcode = '23514';
  end if;
  if p_groups is null or jsonb_typeof(p_groups) <> 'array' then
    raise exception 'retire_coach: a list of groups is required' using errcode = '23514';
  end if;

  perform public.lock_agenda();
  select p.status into v_status
  from public.profiles p
  where p.id = p_coach_id and p.role = 'coach'
  for update;
  if v_status is null then
    return jsonb_build_object('status', 'not_found');
  elsif v_status = 'retired' then
    return jsonb_build_object('status', 'conflict');
  end if;

  if exists (
    select 1
    from public.groups g
    where g.coach_id = p_coach_id
      and not exists (
        select 1
        from jsonb_to_recordset(p_groups) as r (group_id uuid, coach_id uuid)
        join public.profiles c on c.id = r.coach_id and c.role = 'coach' and c.status = 'active'
        where r.group_id = g.id and r.coach_id <> p_coach_id
      )
  ) then
    return jsonb_build_object('status', 'groups');
  end if;

  begin
    update public.groups g
    set coach_id = r.coach_id
    from jsonb_to_recordset(p_groups) as r (group_id uuid, coach_id uuid)
    where g.id = r.group_id and g.coach_id = p_coach_id;

    select coalesce(array_agg(c.id), '{}') into v_waiting
    from public.personalized_classes c
    where c.status = 'scheduled' and c.attendance is null
      and c.class_date + c.starts_at > public.bogota_now()
      and (c.coach_id = p_coach_id or c.id = any (public.agenda_without_coach()));

    if not v_waiting <@ coalesce(p_confirmed, '{}') then
      select jsonb_agg(
        public.personalized_class_json(c) || '{"keepsClass": true}' order by c.class_date, c.starts_at, public.profile_short_name(c.athlete_id)
      ) into v_classes
      from public.personalized_classes c
      where c.id = any (v_waiting);
      raise exception using errcode = 'LP002';
    end if;

    -- Takes her out of her own classes (profiles_cancel_agenda) and forgets her devices.
    update public.profiles p
    set status = 'retired', status_reason_kind = p_reason_kind, status_reason = v_reason
    where p.id = p_coach_id;
    -- And the coaches who take her groups, out of theirs.
    perform public.personalized_loses_coach(v_waiting);
  exception
    when sqlstate 'LP002' then
      return jsonb_build_object('status', 'confirm', 'classes', v_classes);
  end;

  insert into public.audit_log (actor_id, action, entity, entity_id, details)
  values ((select auth.uid()), 'coach.retired', 'profiles', p_coach_id::text, jsonb_build_object(
    'previous_status', v_status, 'reason_kind', p_reason_kind, 'reason', v_reason,
    'classes_without_coach', cardinality(v_waiting)
  ));
  return jsonb_build_object('status', 'saved');
end;
$$;

comment on function public.retire_coach(uuid, public.status_reason_kind, text, jsonb, uuid[]) is
  'Admin: "Dar de baja" a coach, with a reason and who takes each of her groups (ADR-0036, L80). Asks to '
  'confirm when booked classes are left without a coach. Her history stays and reactivate_coach() brings her back.';

-- ---------------------------------------------------------------------------
-- Notices
-- ---------------------------------------------------------------------------

create function public.personalized_notice_data(p_class public.personalized_classes)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'classId', p_class.id,
    'coachName', public.profile_short_name(p_class.coach_id),
    'athleteName', public.profile_short_name(p_class.athlete_id),
    'date', p_class.class_date,
    'startsAt', to_char(p_class.starts_at, 'HH24:MI'),
    'endsAt', to_char(p_class.ends_at, 'HH24:MI')
  );
$$;

revoke all on function public.personalized_notice_data(public.personalized_classes) from public, anon, authenticated;

create function public.notify_admins(p_kind public.notice_kind, p_data jsonb, p_key text)
returns void
language sql
security definer
set search_path = ''
as $$
  select public.notify_person(p.id, p_kind, p_data, p_key)
  from public.profiles p
  where p.role = 'admin' and p.status = 'active';
$$;

revoke all on function public.notify_admins(public.notice_kind, jsonb, text) from public, anon, authenticated;

-- Each one reads what changes for her: the athlete, her class and her coach; a coach, the classes she
-- gives; the admins, the ones that are booked or moved and the ones that wait for a coach.
create or replace function public.personalized_classes_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_data jsonb := public.personalized_notice_data(new);
  v_was jsonb;
  v_changed_key text;
  v_moved boolean;
  v_other_coach boolean;
begin
  if tg_op = 'INSERT' then
    if new.status = 'scheduled' then
      perform public.notify_person(person, 'personalized_booked', v_data, 'personalized_booked:' || new.id)
      from unnest(array[new.athlete_id, new.coach_id]) as person;
      if new.coach_id is null then
        perform public.notify_admins('personalized_to_assign', v_data, 'personalized_to_assign:' || new.id);
      end if;
    end if;
    return null;
  end if;

  -- Nothing is left to assign, or not at that hour: whoever did not read it yet does not need to.
  if old.coach_id is null and (
    new.coach_id is not null or new.status <> 'scheduled'
    or (old.class_date, old.starts_at) is distinct from (new.class_date, new.starts_at)
  ) then
    delete from public.notices n
    where n.kind = 'personalized_to_assign' and n.data ->> 'classId' = new.id::text and n.read_at is null;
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

  v_moved := (old.class_date, old.starts_at) is distinct from (new.class_date, new.starts_at);
  v_other_coach := old.coach_id is distinct from new.coach_id;
  if new.status <> 'scheduled' or not (v_moved or v_other_coach)
     -- Saying afterwards who gave a class is news to nobody.
     or (not v_moved and new.class_date + new.ends_at <= public.bogota_now()) then
    return null;
  end if;

  v_changed_key := new.id || ':' || txid_current();
  v_was := jsonb_build_object(
    'wasDate', old.class_date, 'wasStartsAt', to_char(old.starts_at, 'HH24:MI'), 'coachChanged', v_other_coach
  );

  if v_moved then
    perform public.notify_person(new.athlete_id, 'personalized_moved', v_data || v_was, 'personalized_moved:' || v_changed_key);
    if new.coach_id is not null then
      perform public.notify_admins('personalized_moved', v_data || v_was, 'personalized_moved:' || v_changed_key);
    end if;
  else
    perform public.notify_person(
      new.athlete_id, 'personalized_coach',
      v_data || jsonb_build_object('wasCoachName', public.profile_short_name(old.coach_id)),
      'personalized_coach:' || v_changed_key
    );
  end if;

  if not v_other_coach then
    perform public.notify_person(new.coach_id, 'personalized_moved', v_data || v_was, 'personalized_moved:' || v_changed_key);
  else
    perform public.notify_person(new.coach_id, 'personalized_booked', v_data, 'personalized_moved:' || v_changed_key);
    perform public.notify_person(
      old.coach_id, 'personalized_cancelled',
      public.personalized_notice_data(old) || '{"otherCoach": true}', 'personalized_moved:' || v_changed_key
    );
  end if;
  if new.coach_id is null then
    perform public.notify_admins(
      'personalized_to_assign',
      v_data || jsonb_build_object('wasCoachName', public.profile_short_name(old.coach_id))
        || case when v_moved then v_was else '{}' end,
      'personalized_to_assign:' || v_changed_key
    );
  end if;
  return null;
end;
$$;

-- A day before, the admins are told again of the classes nobody gives yet. Not of one that changed
-- within the last hour: they were just told.
create function public.queue_unassigned_reminders(p_at timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamp := p_at at time zone 'America/Bogota';
  v_count integer;
begin
  insert into public.notices (profile_id, kind, data, event_key)
  select p.id, 'personalized_to_assign', public.personalized_notice_data(c) || '{"soon": true}',
         'personalized_to_assign_soon:' || c.id || ':' || to_char(c.class_date + c.starts_at, 'YYYY-MM-DD"T"HH24:MI')
  from public.personalized_classes c
  join public.profiles p on p.role = 'admin' and p.status = 'active'
  where c.status = 'scheduled' and c.coach_id is null and c.attendance is null
    and c.class_date + c.starts_at > v_now and c.class_date + c.starts_at <= v_now + interval '1 day'
    and c.updated_at <= p_at - interval '1 hour'
  on conflict on constraint notices_once do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

comment on function public.queue_unassigned_reminders(timestamptz) is
  'Tells the admins, a day before, of each personalized class without a coach (ADR-0039, L109).';
revoke all on function public.queue_unassigned_reminders(timestamptz) from public, anon, authenticated;
grant execute on function public.queue_unassigned_reminders(timestamptz) to service_role;

create or replace function public.run_notices()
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
  begin
    perform public.queue_unassigned_reminders();
  exception when others then
    raise warning 'queue_unassigned_reminders: % %', sqlstate, sqlerrm;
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

notify pgrst, 'reload schema';
