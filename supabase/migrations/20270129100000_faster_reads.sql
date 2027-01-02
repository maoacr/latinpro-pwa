-- The same answers, sooner (log L106). Nothing here changes a rule, a permission or what anybody
-- reads: each function has the body it had and answers the same.
--
-- 1. A function written in SQL that cannot be merged into the query that calls it is planned again
--    on every call. "Personalizados" asks for the credits of each athlete four times over, and the
--    hours to book ask for the hours of each coach on each day. In plpgsql the plan is kept while
--    the connection lasts.
-- 2. The attendance board looked, for every class, at every athlete of the academy. Now it starts
--    from the ones in the group that day and the ones marked in that class.

create or replace function public.personalized_credit_balance(p_athlete_id uuid, p_month date)
returns table (
  period date, purchased integer, scheduled integer, returned integer, absence_lost integer,
  carried_in integer, available integer
)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  return query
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
end;
$$;

create or replace function public.day_hours(p_coach_id uuid, p_date date)
returns tsmultirange
language plpgsql
stable
set search_path = ''
as $$
begin
  return (
    select case
      when exists (select 1 from public.coaches_without_personalized o where o.id = p_coach_id) then '{}'::tsmultirange
      else
        case
          when p_coach_id is not null and not exists (select 1 from public.weekly_hours w where w.coach_id = p_coach_id)
            then public.day_hours(null, p_date)
          else coalesce((
            select range_agg(public.hours_of(p_date, w.starts_at, w.ends_at))
            from public.weekly_hours w
            where w.coach_id is not distinct from p_coach_id and w.weekday = extract(isodow from p_date)
          ), '{}'::tsmultirange)
        end
        + coalesce((
          select range_agg(public.hours_of(p_date, e.starts_at, e.ends_at))
          from public.hours_exceptions e
          where e.coach_id is not distinct from p_coach_id and e.kind = 'open'
            and p_date between e.from_date and e.to_date
        ), '{}'::tsmultirange)
        - coalesce((
          select range_agg(public.hours_of(p_date, e.starts_at, e.ends_at))
          from public.hours_exceptions e
          where e.coach_id is not distinct from p_coach_id and e.kind = 'closed'
            and p_date between e.from_date and e.to_date
        ), '{}'::tsmultirange)
    end
  );
end;
$$;

create or replace function public.attendance_board(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role public.app_role := public.current_app_role();
begin
  if v_role is null or v_role not in ('admin', 'coach') then
    raise exception 'attendance_board: only coaches and admins' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to - p_from not between 0 and 31 then
    raise exception 'attendance_board: up to 31 days' using errcode = '23514';
  end if;

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'groupId', g.id,
        'groupName', g.name,
        'discipline', d.name,
        'hasLevels', d.has_levels,
        'levels', g.levels,
        'recreational', g.recreational,
        'coachId', g.coach_id,
        'coachName', public.profile_short_name(g.coach_id),
        'date', c.class_date,
        'startsAt', to_char(c.starts_at, 'HH24:MI'),
        'endsAt', to_char(c.ends_at, 'HH24:MI'),
        'athletes', coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'id', p.id,
              'name', p.first_name || ' ' || p.first_surname,
              'status', a.status,
              'markedAt', a.marked_at,
              'markedBy', m.first_name || ' ' || m.first_surname
            )
            order by p.first_name, p.first_surname, p.id
          )
          from (
            -- In the group that day, as in in_group_on().
            select s.athlete_id
            from public.athlete_group_memberships s
            where s.group_id = c.group_id
              and s.from_date <= c.class_date and (s.to_date is null or s.to_date >= c.class_date)
            union
            select x.athlete_id
            from public.attendance x
            where x.group_id = c.group_id and x.class_date = c.class_date and x.starts_at = c.starts_at
          ) who
          join public.profiles p on p.id = who.athlete_id and p.role = 'athlete'
          left join public.attendance a
            on a.athlete_id = p.id and a.group_id = c.group_id
           and a.class_date = c.class_date and a.starts_at = c.starts_at
          left join public.profiles m on m.id = a.marked_by
          where a.id is not null or p.status = 'active'
        ), '[]'::jsonb)
      )
      order by c.class_date, c.starts_at, g.name, g.id
    )
    from public.attendance_classes(p_from, p_to) c
    join public.groups g on g.id = c.group_id
    join public.disciplines d on d.id = g.discipline_id
    where v_role = 'admin' or g.coach_id = (select auth.uid())
  ), '[]'::jsonb);
end;
$$;

notify pgrst, 'reload schema';
