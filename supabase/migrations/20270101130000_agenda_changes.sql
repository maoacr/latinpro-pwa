-- Changes of the admin that can take away a class somebody already has: hours, closures,
-- groups and accounts (owner, L74, L75).
--
-- ADR-0038  The admin sees which classes are affected before anything changes. Each function
--           applies the change, looks at what no longer fits and, unless the admin already
--           confirmed exactly that, undoes everything and answers
--             {"status": "confirm", "classes": [...], ...}
--           Sent again with the ids of those classes, the change is saved and they are
--           cancelled by the academy, which returns their credits (ADR-0037). A class
--           booked in between is not confirmed, so the admin is asked again.
-- ADR-0010  Several groups at the same time are normal (L65); groups train inside the hours.
-- ADR-0013  A group class the academy cancels uses up nothing; the admin decides whether it
--           is made up, for all its athletes (L75).

-- ---------------------------------------------------------------------------
-- Booked classes that no longer fit
-- ---------------------------------------------------------------------------

create function public.agenda_misfits()
returns uuid[]
language sql
stable
set search_path = ''
as $$
  select coalesce(array_agg(c.id), '{}')
  from public.personalized_classes c
  join public.profiles coach on coach.id = c.coach_id
  join public.profiles athlete on athlete.id = c.athlete_id
  where c.status = 'scheduled' and c.attendance is null
    and c.class_date + c.starts_at > public.bogota_now()
    and (
      coach.status <> 'active'
      or athlete.status <> 'active'
      or not c.during <@ (public.day_hours(null, c.class_date) * public.day_hours(c.coach_id, c.class_date))
      or exists (
        select 1
        from public.attendance_classes(c.class_date, c.class_date) k
        join public.groups g on g.id = k.group_id
        where public.hours_of(k.class_date, k.starts_at, k.ends_at) && c.during
          and (g.coach_id = c.coach_id or public.in_group_on(c.athlete_id, g.id, c.class_date))
      )
    );
$$;

comment on function public.agenda_misfits() is
  'Coming personalized classes outside the hours of the academy or the coach, over a group class of '
  'either, or of an account that is no longer active.';
revoke all on function public.agenda_misfits() from public, anon, authenticated;

-- What the change that just ran left without a place, as the list to confirm; null when
-- there is nothing to ask, and then those classes are cancelled. What did not fit before
-- is not blamed on this change.
create function public.settle_misfits(p_before uuid[], p_confirmed uuid[], p_reason text)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_new uuid[];
  v_id uuid;
begin
  select coalesce(array_agg(m.id), '{}') into v_new
  from unnest(public.agenda_misfits()) as m (id)
  where m.id <> all (p_before);

  if not v_new <@ coalesce(p_confirmed, '{}') then
    return (
      select jsonb_agg(public.personalized_class_json(c) order by c.class_date, c.starts_at)
      from public.personalized_classes c
      where c.id = any (v_new)
    );
  end if;
  foreach v_id in array v_new loop
    perform public.academy_cancels_class(v_id, p_reason);
  end loop;
  return null;
end;
$$;

revoke all on function public.settle_misfits(uuid[], uuid[], text) from public, anon, authenticated;

create function public.assert_admin(p_context text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception '%: only an active admin', p_context using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.assert_admin(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Weekly hours
-- ---------------------------------------------------------------------------

-- Hours of a usual weekday, as minutes, to compare the groups with them.
create function public.within_weekly_hours(p_weekday integer, p_starts_at time, p_ends_at time)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    int4range(
      (extract(epoch from p_starts_at) / 60)::integer, (extract(epoch from p_ends_at) / 60)::integer
    ) <@ range_agg(int4range(
      (extract(epoch from w.starts_at) / 60)::integer, (extract(epoch from w.ends_at) / 60)::integer
    )),
    false
  )
  from public.weekly_hours w
  where w.coach_id is null and w.weekday = p_weekday;
$$;

comment on function public.within_weekly_hours(integer, time, time) is
  'Whether a weekly class fits in the usual hours of the academy (ADR-0010, L74).';
revoke all on function public.within_weekly_hours(integer, time, time) from public, anon, authenticated;

-- Replaces the usual week of the academy (p_coach_id null) or of a coach.
-- p_hours: [{"weekday", "starts_at", "ends_at"}]; a coach can have none.
-- p_confirmed: null the first time; then the ids of the classes to cancel.
-- "confirm" also lists the groups that would train outside the new hours: they keep their
-- timetable, and the admin moves them.
create function public.save_weekly_hours(p_coach_id uuid, p_hours jsonb, p_confirmed uuid[] default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before uuid[];
  v_inside uuid[];
  v_groups jsonb := '[]'::jsonb;
  v_classes jsonb;
begin
  perform public.assert_admin('save_weekly_hours');
  if p_coach_id is not null then
    perform public.assert_profile_role(p_coach_id, 'coach', false, 'save_weekly_hours');
  end if;
  if p_hours is null or jsonb_typeof(p_hours) <> 'array' or jsonb_array_length(p_hours) > 70
     or (p_coach_id is null and jsonb_array_length(p_hours) = 0) then
    raise exception 'save_weekly_hours: a list of hours is required' using errcode = '23514';
  end if;
  if exists (
    with hour as (
      select h.position, r.weekday, r.starts_at, r.ends_at
      from jsonb_array_elements(p_hours) with ordinality as h (item, position)
      cross join lateral jsonb_to_record(h.item) as r (weekday smallint, starts_at time, ends_at time)
    )
    select 1
    from hour a
    join hour b on a.position < b.position and a.weekday = b.weekday
      and a.starts_at < b.ends_at and b.starts_at < a.ends_at
  ) then
    raise exception 'save_weekly_hours: two ranges of a day overlap' using errcode = '23514';
  end if;

  perform public.lock_agenda();
  v_before := public.agenda_misfits();
  select coalesce(array_agg(s.id), '{}') into v_inside
  from public.schedules s
  where p_coach_id is null and public.within_weekly_hours(s.weekday, s.starts_at, s.ends_at);

  begin
    delete from public.weekly_hours w
    where w.coach_id is not distinct from p_coach_id
      and not exists (
        select 1
        from jsonb_to_recordset(p_hours) as r (weekday smallint, starts_at time, ends_at time)
        where r.weekday = w.weekday and r.starts_at = w.starts_at and r.ends_at = w.ends_at
      );
    insert into public.weekly_hours (coach_id, weekday, starts_at, ends_at)
    select p_coach_id, r.weekday, r.starts_at, r.ends_at
    from jsonb_to_recordset(p_hours) as r (weekday smallint, starts_at time, ends_at time)
    where not exists (
      select 1 from public.weekly_hours w
      where w.coach_id is not distinct from p_coach_id
        and w.weekday = r.weekday and w.starts_at = r.starts_at and w.ends_at = r.ends_at
    );

    select coalesce(jsonb_agg(
      jsonb_build_object(
        'name', g.name, 'weekday', s.weekday,
        'startsAt', to_char(s.starts_at, 'HH24:MI'), 'endsAt', to_char(s.ends_at, 'HH24:MI')
      ) order by s.weekday, s.starts_at, g.name
    ), '[]'::jsonb) into v_groups
    from public.schedules s
    join public.groups g on g.id = s.group_id
    where s.id = any (v_inside) and not public.within_weekly_hours(s.weekday, s.starts_at, s.ends_at);

    v_classes := public.settle_misfits(v_before, p_confirmed, case
      when p_coach_id is null then 'Cambió el horario de la academia'
      else 'Cambió el horario del entrenador'
    end);
    if v_classes is not null or (p_confirmed is null and v_groups <> '[]'::jsonb) then
      raise exception using errcode = 'LP002';
    end if;
  exception
    when sqlstate 'LP002' then
      return jsonb_build_object(
        'status', 'confirm', 'classes', coalesce(v_classes, '[]'::jsonb), 'groups', v_groups
      );
  end;
  return jsonb_build_object('status', 'saved');
end;
$$;

comment on function public.save_weekly_hours(uuid, jsonb, uuid[]) is
  'Admin: usual week of the academy or of a coach (ADR-0038). Asks to confirm when a booked class or a '
  'group would be left outside.';
revoke all on function public.save_weekly_hours(uuid, jsonb, uuid[]) from public, anon;
grant execute on function public.save_weekly_hours(uuid, jsonb, uuid[]) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Closures and other dates
-- ---------------------------------------------------------------------------

-- Closes some dates (whole days without hours) or opens extra hours, for the academy or a
-- coach. Closing the academy cancels the group classes that touch those hours; p_makeup
-- says whether they will be made up, and is required when there are any.
-- "confirm" lists the booked classes and how many classes each group loses.
create function public.save_hours_exception(
  p_coach_id uuid,
  p_kind public.hours_exception_kind,
  p_from date,
  p_to date,
  p_starts_at time default null,
  p_ends_at time default null,
  p_reason text default null,
  p_makeup boolean default null,
  p_confirmed uuid[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := nullif(btrim(p_reason), '');
  v_before uuid[];
  v_lost jsonb := '[]'::jsonb;
  v_classes jsonb;
  v_id uuid;
begin
  perform public.assert_admin('save_hours_exception');
  if p_coach_id is not null then
    perform public.assert_profile_role(p_coach_id, 'coach', false, 'save_hours_exception');
  end if;
  if p_from is null or p_to is null or p_from < public.bogota_date(now()) or p_to - p_from not between 0 and 92 then
    raise exception 'save_hours_exception: from today, up to 93 days' using errcode = '23514';
  end if;

  perform public.lock_agenda();
  v_before := public.agenda_misfits();

  if p_coach_id is null and p_kind = 'closed' then
    -- Not the ones that already started, nor the ones with attendance.
    select coalesce(jsonb_agg(jsonb_build_object(
      'group_id', c.group_id, 'name', g.name, 'class_date', c.class_date,
      'starts_at', c.starts_at, 'ends_at', c.ends_at,
      'is_makeup', exists (
        select 1 from public.cancelled_group_classes x
        where x.group_id = c.group_id and x.makeup_date = c.class_date and x.makeup_starts_at = c.starts_at
      )
    )), '[]'::jsonb) into v_lost
    from public.attendance_classes(p_from, p_to) c
    join public.groups g on g.id = c.group_id
    where public.hours_of(c.class_date, c.starts_at, c.ends_at) && public.hours_of(c.class_date, p_starts_at, p_ends_at)
      and c.class_date + c.starts_at > public.bogota_now()
      and not exists (
        select 1 from public.attendance a
        where a.group_id = c.group_id and a.class_date = c.class_date and a.starts_at = c.starts_at
      );
  end if;

  begin
    insert into public.hours_exceptions (coach_id, kind, from_date, to_date, starts_at, ends_at, reason)
    values (p_coach_id, p_kind, p_from, p_to, p_starts_at, p_ends_at, v_reason)
    returning id into v_id;

    -- A make-up that falls in the closure goes back to "por reponer", or is given up.
    update public.cancelled_group_classes x
    set makeup = coalesce(p_makeup, false), makeup_date = null, makeup_starts_at = null, makeup_ends_at = null
    from jsonb_to_recordset(v_lost) as l (group_id uuid, class_date date, starts_at time, is_makeup boolean)
    where l.is_makeup and x.group_id = l.group_id and x.makeup_date = l.class_date and x.makeup_starts_at = l.starts_at;

    insert into public.cancelled_group_classes (group_id, class_date, starts_at, ends_at, reason, makeup, exception_id)
    select l.group_id, l.class_date, l.starts_at, l.ends_at, v_reason, coalesce(p_makeup, false), v_id
    from jsonb_to_recordset(v_lost) as l (group_id uuid, class_date date, starts_at time, ends_at time, is_makeup boolean)
    where not l.is_makeup;

    v_classes := public.settle_misfits(v_before, p_confirmed, case
      when p_coach_id is null then left('La academia cierra: ' || v_reason, 200)
      else 'El entrenador no puede a esa hora'
    end);
    if v_classes is not null or (v_lost <> '[]'::jsonb and (p_confirmed is null or p_makeup is null)) then
      raise exception using errcode = 'LP002';
    end if;
  exception
    when sqlstate 'LP002' then
      return jsonb_build_object(
        'status', 'confirm',
        'classes', coalesce(v_classes, '[]'::jsonb),
        'groupClasses', (
          select coalesce(jsonb_agg(jsonb_build_object('name', t.name, 'count', t.count) order by t.name), '[]'::jsonb)
          from (
            select l.name, count(*) as count
            from jsonb_to_recordset(v_lost) as l (group_id uuid, name text)
            group by l.group_id, l.name
          ) t
        )
      );
  end;
  return jsonb_build_object('status', 'saved');
end;
$$;

comment on function public.save_hours_exception(uuid, public.hours_exception_kind, date, date, time, time, text, boolean, uuid[]) is
  'Admin: closes dates or opens extra hours, for the academy or a coach (ADR-0038). Asks to confirm when '
  'there are classes in them.';
revoke all on function public.save_hours_exception(uuid, public.hours_exception_kind, date, date, time, time, text, boolean, uuid[])
  from public, anon;
grant execute on function public.save_hours_exception(uuid, public.hours_exception_kind, date, date, time, time, text, boolean, uuid[])
  to authenticated, service_role;

-- Takes an exception back. The group classes of a closure return to their hour and their
-- make-ups disappear, unless one already has attendance ("in_use"). The personalized ones
-- stay cancelled: their credit may already be used. The days that already passed stay closed.
create function public.delete_hours_exception(p_id uuid, p_confirmed uuid[] default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := public.bogota_date(now());
  v_before uuid[];
  v_classes jsonb;
begin
  perform public.assert_admin('delete_hours_exception');
  perform public.lock_agenda();
  if not exists (select 1 from public.hours_exceptions e where e.id = p_id and e.to_date >= v_today) then
    return jsonb_build_object('status', 'not_found');
  end if;
  if exists (
    select 1
    from public.cancelled_group_classes x
    join public.attendance a
      on a.group_id = x.group_id and a.class_date = x.makeup_date and a.starts_at = x.makeup_starts_at
    where x.exception_id = p_id and x.class_date >= v_today
  ) then
    return jsonb_build_object('status', 'in_use');
  end if;

  v_before := public.agenda_misfits();
  begin
    delete from public.hours_exceptions e where e.id = p_id and e.from_date >= v_today;
    if not found then
      delete from public.cancelled_group_classes x where x.exception_id = p_id and x.class_date >= v_today;
      update public.hours_exceptions e set to_date = v_today - 1 where e.id = p_id;
    end if;
    v_classes := public.settle_misfits(v_before, p_confirmed, 'Cambió el horario');
    if v_classes is not null then
      raise exception using errcode = 'LP002';
    end if;
  exception
    when sqlstate 'LP002' then
      return jsonb_build_object('status', 'confirm', 'classes', v_classes);
  end;
  return jsonb_build_object('status', 'saved');
end;
$$;

comment on function public.delete_hours_exception(uuid, uuid[]) is 'Admin: takes back a closure or some extra hours (ADR-0038).';
revoke all on function public.delete_hours_exception(uuid, uuid[]) from public, anon;
grant execute on function public.delete_hours_exception(uuid, uuid[]) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- One group class, and make-ups
-- ---------------------------------------------------------------------------

-- Cancels one coming class of a group (ADR-0037: only the admin, with a reason).
--   saved | marked (it has attendance) | not_found (no such class from now on)
create function public.cancel_group_class(
  p_group_id uuid, p_class_date date, p_starts_at time, p_reason text, p_makeup boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := nullif(btrim(p_reason), '');
  v_ends_at time;
begin
  perform public.assert_admin('cancel_group_class');
  if v_reason is null or char_length(v_reason) > 120 or p_makeup is null then
    raise exception 'cancel_group_class: a reason and whether it is made up are required' using errcode = '23514';
  end if;
  perform public.lock_agenda();

  select c.ends_at into v_ends_at
  from public.attendance_classes(p_class_date, p_class_date) c
  where c.group_id = p_group_id and c.starts_at = p_starts_at
    and c.class_date + c.starts_at > public.bogota_now();
  if v_ends_at is null then
    return jsonb_build_object('status', 'not_found');
  end if;
  if exists (
    select 1 from public.attendance a
    where a.group_id = p_group_id and a.class_date = p_class_date and a.starts_at = p_starts_at
  ) then
    return jsonb_build_object('status', 'marked');
  end if;

  update public.cancelled_group_classes x
  set makeup = p_makeup, makeup_date = null, makeup_starts_at = null, makeup_ends_at = null, reason = v_reason
  where x.group_id = p_group_id and x.makeup_date = p_class_date and x.makeup_starts_at = p_starts_at;
  if not found then
    insert into public.cancelled_group_classes (group_id, class_date, starts_at, ends_at, reason, makeup)
    values (p_group_id, p_class_date, p_starts_at, v_ends_at, v_reason, p_makeup);
  end if;
  return jsonb_build_object('status', 'saved');
end;
$$;

comment on function public.cancel_group_class(uuid, date, time, text, boolean) is
  'Admin: cancels one coming class of a group and says whether it is made up (ADR-0013, ADR-0037).';
revoke all on function public.cancel_group_class(uuid, date, time, text, boolean) from public, anon;
grant execute on function public.cancel_group_class(uuid, date, time, text, boolean) to authenticated, service_role;

-- Date of the make-up of a cancelled class, for the whole group and as long as the original.
-- p_makeup false: it is not made up after all. True without a date: still to be scheduled.
--   saved | not_found | marked (the make-up already has attendance) | past
--   closed      outside the hours of the academy that day
--   group_busy  the group already trains at that time
--   confirm     the coach or an athlete of the group has a personalized class then
create function public.schedule_makeup(
  p_id uuid, p_makeup boolean, p_date date default null, p_starts_at time default null, p_confirmed uuid[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.cancelled_group_classes;
  v_during tsrange;
  v_before uuid[];
  v_problem text;
  v_classes jsonb;
begin
  perform public.assert_admin('schedule_makeup');
  if p_makeup is null or num_nonnulls(p_date, p_starts_at) = 1 or (not p_makeup and p_date is not null) then
    raise exception 'schedule_makeup: a date and a time, or none' using errcode = '23514';
  end if;
  perform public.lock_agenda();

  select x.* into v_row from public.cancelled_group_classes x where x.id = p_id for update;
  if v_row.id is null then
    return jsonb_build_object('status', 'not_found');
  end if;
  if exists (
    select 1 from public.attendance a
    where a.group_id = v_row.group_id and a.class_date = v_row.makeup_date and a.starts_at = v_row.makeup_starts_at
  ) then
    return jsonb_build_object('status', 'marked');
  end if;

  v_before := public.agenda_misfits();
  begin
    update public.cancelled_group_classes x
    set makeup = p_makeup, makeup_date = null, makeup_starts_at = null, makeup_ends_at = null
    where x.id = p_id;

    if p_date is not null then
      v_during := tsrange(p_date + p_starts_at, p_date + p_starts_at + (v_row.ends_at - v_row.starts_at));
      v_problem := case
        when lower(v_during) <= public.bogota_now() then 'past'
        when not v_during <@ public.day_hours(null, p_date) then 'closed'
        when exists (
          select 1 from public.attendance_classes(p_date, p_date) c
          where c.group_id = v_row.group_id and public.hours_of(c.class_date, c.starts_at, c.ends_at) && v_during
        ) then 'group_busy'
      end;
      if v_problem is not null then
        raise exception using errcode = 'LP002';
      end if;

      update public.cancelled_group_classes x
      set makeup_date = p_date, makeup_starts_at = p_starts_at, makeup_ends_at = upper(v_during)::time
      where x.id = p_id;
      v_classes := public.settle_misfits(v_before, p_confirmed, 'A esa hora se repone una clase de grupo');
      if v_classes is not null then
        raise exception using errcode = 'LP002';
      end if;
    end if;
  exception
    when sqlstate 'LP002' then
      return case
        when v_problem is not null then jsonb_build_object('status', v_problem)
        else jsonb_build_object('status', 'confirm', 'classes', v_classes)
      end;
  end;
  return jsonb_build_object('status', 'saved');
end;
$$;

comment on function public.schedule_makeup(uuid, boolean, date, time, uuid[]) is
  'Admin: when a cancelled group class is made up, or that it is not (ADR-0013, L75).';
revoke all on function public.schedule_makeup(uuid, boolean, date, time, uuid[]) from public, anon;
grant execute on function public.schedule_makeup(uuid, boolean, date, time, uuid[]) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- save_group: inside the hours, and asking when it takes a booked hour
-- ---------------------------------------------------------------------------

drop function public.save_group(text, uuid, public.modality, uuid, jsonb, smallint, uuid);

create function public.save_group(
  p_name text,
  p_discipline_id uuid,
  p_modality public.modality,
  p_coach_id uuid,
  p_slots jsonb,
  p_level smallint default null,
  p_group_id uuid default null,
  p_confirmed uuid[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_group_id uuid;
  v_before uuid[];
  v_outside jsonb;
  v_classes jsonb;
begin
  if not public.is_admin() then
    raise exception 'save_group: only an active admin can save groups' using errcode = '42501';
  end if;

  if p_slots is null or jsonb_typeof(p_slots) <> 'array' or jsonb_array_length(p_slots) = 0 then
    raise exception 'save_group: at least one weekly slot is required' using errcode = '23514';
  end if;

  if not exists (
    select 1 from public.disciplines d where d.id = p_discipline_id and d.active
  ) then
    raise exception 'save_group: discipline % is not active', p_discipline_id using errcode = '23514';
  end if;

  if exists (
    with slot as (
      select s.position, r.weekday, r.starts_at, r.ends_at
      from jsonb_array_elements(p_slots) with ordinality as s (item, position)
      cross join lateral jsonb_to_record(s.item)
        as r (weekday smallint, starts_at time, ends_at time)
    )
    select 1
    from slot a
    join slot b
      on a.position < b.position
     and a.weekday = b.weekday
     and a.starts_at < b.ends_at
     and b.starts_at < a.ends_at
  ) then
    raise exception 'save_group: two slots of the group overlap' using errcode = '23514';
  end if;

  -- A slot the group already had is not questioned: the hours may have changed after it.
  select jsonb_agg(r.weekday order by r.weekday) into v_outside
  from jsonb_to_recordset(p_slots) as r (weekday smallint, starts_at time, ends_at time)
  where r.starts_at < r.ends_at
    and not public.within_weekly_hours(r.weekday, r.starts_at, r.ends_at)
    and not exists (
      select 1 from public.schedules s
      where s.group_id = p_group_id
        and s.weekday = r.weekday and s.starts_at = r.starts_at and s.ends_at = r.ends_at
    );
  if v_outside is not null then
    return jsonb_build_object('status', 'outside_hours', 'weekdays', v_outside);
  end if;

  perform public.lock_agenda();
  v_before := public.agenda_misfits();

  begin
    if p_group_id is null then
      insert into public.groups (name, discipline_id, modality, level, coach_id)
      values (btrim(p_name), p_discipline_id, p_modality, p_level, p_coach_id)
      returning id into v_group_id;
    else
      update public.groups g
      set name = btrim(p_name),
          discipline_id = p_discipline_id,
          modality = p_modality,
          level = p_level,
          coach_id = p_coach_id
      where g.id = p_group_id
      returning g.id into v_group_id;

      if v_group_id is null then
        raise exception 'save_group: group % not found', p_group_id using errcode = 'P0002';
      end if;
    end if;

    delete from public.schedules s
    where s.group_id = v_group_id
      and not exists (
        select 1
        from jsonb_to_recordset(p_slots) as r (weekday smallint, starts_at time, ends_at time)
        where r.weekday = s.weekday and r.starts_at = s.starts_at and r.ends_at = s.ends_at
      );

    insert into public.schedules (group_id, weekday, starts_at, ends_at)
    select v_group_id, r.weekday, r.starts_at, r.ends_at
    from jsonb_to_recordset(p_slots) as r (weekday smallint, starts_at time, ends_at time)
    where not exists (
      select 1
      from public.schedules s
      where s.group_id = v_group_id
        and s.weekday = r.weekday and s.starts_at = r.starts_at and s.ends_at = r.ends_at
    );

    v_classes := public.settle_misfits(v_before, p_confirmed, 'A esa hora hay una clase de grupo');
    if v_classes is not null then
      raise exception using errcode = 'LP002';
    end if;
  exception
    when sqlstate 'LP002' then
      return jsonb_build_object('status', 'confirm', 'classes', v_classes);
  end;

  return jsonb_build_object('status', 'saved', 'id', v_group_id);
end;
$$;

comment on function public.save_group(text, uuid, public.modality, uuid, jsonb, smallint, uuid, uuid[]) is
  'Admin: creates (p_group_id null) or updates a group and replaces its weekly slots '
  '([{weekday, starts_at, ends_at}], ISO weekday) atomically (ADR-0010). Answers saved with the id; '
  'outside_hours with the weekdays that do not fit in the hours of the academy; or confirm with the '
  'booked classes it takes the hour from (ADR-0038). Errors: 42501 not an active admin; P0002 unknown '
  'group; 23514 no slots, overlapping slots, inactive discipline or coach, or an invalid level.';
revoke all on function public.save_group(text, uuid, public.modality, uuid, jsonb, smallint, uuid, uuid[]) from public, anon;
grant execute on function public.save_group(text, uuid, public.modality, uuid, jsonb, smallint, uuid, uuid[]) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- An account that stops being active leaves its coming classes, however it changes
-- ---------------------------------------------------------------------------

create function public.profiles_cancel_agenda()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform public.lock_agenda();
  for v_id in
    select c.id
    from public.personalized_classes c
    where new.id in (c.athlete_id, c.coach_id)
      and c.status = 'scheduled' and c.attendance is null
      and c.class_date + c.starts_at > public.bogota_now()
  loop
    perform public.academy_cancels_class(v_id, case new.role
      when 'coach' then 'El entrenador ya no está disponible'
      else 'La cuenta dejó de estar activa'
    end);
  end loop;
  return null;
end;
$$;

revoke all on function public.profiles_cancel_agenda() from public, anon, authenticated;

create trigger profiles_cancel_agenda
  after update of status on public.profiles
  for each row
  when (old.status = 'active' and new.status <> 'active' and new.role in ('athlete', 'coach'))
  execute function public.profiles_cancel_agenda();

-- ---------------------------------------------------------------------------
-- Reads
-- ---------------------------------------------------------------------------

-- Group classes that do not happen and their make-ups, from a date on: the ones cancelled or
-- made up from then, and the ones still to be scheduled. All for an admin, of her groups for
-- a coach or an athlete.
create function public.group_class_changes(p_from date)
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
    raise exception 'group_class_changes: an active account is required' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'id', x.id,
        'groupId', x.group_id,
        'groupName', g.name,
        'date', x.class_date,
        'startsAt', to_char(x.starts_at, 'HH24:MI'),
        'endsAt', to_char(x.ends_at, 'HH24:MI'),
        'reason', x.reason,
        'makeup', x.makeup,
        'makeupDate', x.makeup_date,
        'makeupStartsAt', to_char(x.makeup_starts_at, 'HH24:MI'),
        'makeupEndsAt', to_char(x.makeup_ends_at, 'HH24:MI')
      )
      order by x.class_date, x.starts_at, g.name
    )
    from public.cancelled_group_classes x
    join public.groups g on g.id = x.group_id
    where (x.class_date >= p_from or x.makeup_date >= p_from or (x.makeup and x.makeup_date is null))
      and case v_role
        when 'admin' then true
        when 'coach' then g.coach_id = v_uid
        else public.in_group_on(v_uid, x.group_id, greatest(x.class_date, p_from))
      end
  ), '[]'::jsonb);
end;
$$;

comment on function public.group_class_changes(date) is
  'Cancelled group classes and make-ups from a date on, and the ones still to be made up (L75).';
revoke all on function public.group_class_changes(date) from public, anon;
grant execute on function public.group_class_changes(date) to authenticated, service_role;

-- Dated classes of the groups an athlete is in: closures out, make-ups in. For her next class.
create function public.my_group_classes(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if public.current_app_role() is distinct from 'athlete'::public.app_role then
    raise exception 'my_group_classes: only an athlete' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to - p_from not between 0 and 31 then
    raise exception 'my_group_classes: up to 32 days' using errcode = '23514';
  end if;
  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'groupId', c.group_id,
        'date', c.class_date,
        'startsAt', to_char(c.starts_at, 'HH24:MI'),
        'endsAt', to_char(c.ends_at, 'HH24:MI')
      )
      order by c.class_date, c.starts_at, c.group_id
    )
    from public.attendance_classes(p_from, p_to) c
    where public.in_group_on(v_uid, c.group_id, c.class_date)
  ), '[]'::jsonb);
end;
$$;

comment on function public.my_group_classes(date, date) is
  'Athlete: the classes of her groups between two dates, without the cancelled ones and with the make-ups.';
revoke all on function public.my_group_classes(date, date) from public, anon;
grant execute on function public.my_group_classes(date, date) to authenticated, service_role;

notify pgrst, 'reload schema';
