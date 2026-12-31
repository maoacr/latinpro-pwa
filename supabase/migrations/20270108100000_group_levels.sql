-- A group with several levels (owner, L84): one timetable is created once, and every level
-- that trains then belongs to the same group.
--
-- ADR-0009  An athlete keeps one level per enrollment, and packages are still of one level:
--           she sees and buys only the ones of hers. Nothing here touches a price or a charge.
-- ADR-0010  A group is a discipline, the levels it admits, a coach and its weekly slots.
-- ADR-0016  RLS: an athlete reads the groups that admit one of her enrollments.
-- ADR-0036  A coach reads the data of the athletes of her groups, not of everyone of a level.
--
-- groups.modality and groups.level become groups.levels (0 = Prenivel, 1 to 5) and
-- groups.recreational. Every group keeps the level it had. Membership, attendance and
-- charges refer to the group and stay as they are.

-- ---------------------------------------------------------------------------
-- groups.levels and groups.recreational
-- ---------------------------------------------------------------------------

alter table public.groups
  add column levels smallint[] not null default '{}',
  add column recreational boolean not null default false;

-- The same data in another shape: not a change to audit, nor to date.
alter table public.groups disable trigger user;
update public.groups
set levels = case when level is null then '{}' else array[level] end,
    recreational = modality = 'recreational';
alter table public.groups enable trigger user;

-- ---------------------------------------------------------------------------
-- What a group admits: the only place that compares a group with a level
-- ---------------------------------------------------------------------------

create function public.group_admits(
  p_group public.groups,
  p_discipline_id uuid,
  p_modality public.modality,
  p_level smallint
)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_group.discipline_id = p_discipline_id
    and case p_modality
      when 'recreational' then p_group.recreational
      else coalesce(p_level = any (p_group.levels), false)
    end;
$$;

comment on function public.group_admits(public.groups, uuid, public.modality, smallint) is
  'Whether a group trains a discipline, modality and level (ADR-0010, L84). Mirrored by groupAdmits() in '
  'src/lib/groups/options.ts.';
revoke all on function public.group_admits(public.groups, uuid, public.modality, smallint) from public, anon, authenticated;

create function public.athlete_fits_group(p_athlete_id uuid, p_group public.groups)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.enrollments e
    where e.athlete_id = p_athlete_id
      and public.group_admits(p_group, e.discipline_id, e.modality, e.level)
  );
$$;

comment on function public.athlete_fits_group(uuid, public.groups) is
  'Whether a group admits one of the enrollments of an athlete (ADR-0010).';
revoke all on function public.athlete_fits_group(uuid, public.groups) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

-- SECURITY DEFINER for the same reason as athlete_has_scope: the policies of enrollments and
-- groups must not recurse into each other.
create function public.athlete_reads_group(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.current_app_role() = 'athlete'
    and exists (
      select 1 from public.groups g
      where g.id = p_group_id and public.athlete_fits_group((select auth.uid()), g)
    );
$$;

comment on function public.athlete_reads_group(uuid) is
  'The current user is an active athlete and the group admits one of her enrollments.';
revoke all on function public.athlete_reads_group(uuid) from public, anon;
grant execute on function public.athlete_reads_group(uuid) to authenticated, service_role;

drop policy groups_select on public.groups;
create policy groups_select
  on public.groups
  for select
  to authenticated
  using (
    (select public.is_admin())
    or (
      (select public.current_app_role()) = 'coach'
      and coach_id = (select auth.uid())
    )
    or public.athlete_reads_group(id)
  );

drop policy schedules_select on public.schedules;
create policy schedules_select
  on public.schedules
  for select
  to authenticated
  using (
    (select public.is_admin())
    or exists (
      select 1
      from public.groups g
      where g.id = schedules.group_id
        and (
          (
            (select public.current_app_role()) = 'coach'
            and g.coach_id = (select auth.uid())
          )
          or public.athlete_reads_group(g.id)
        )
    )
  );

-- A coach read the enrollments of everyone of the levels she coaches. With several levels in
-- a group that would reach further, so it asks for the group itself, as the profiles and the
-- level history already do.
drop policy enrollments_select on public.enrollments;
create policy enrollments_select
  on public.enrollments
  for select
  to authenticated
  using (
    (select public.is_admin())
    or (
      (select public.current_app_role()) = 'athlete'
      and athlete_id = (select auth.uid())
    )
    or public.coach_teaches_athlete(athlete_id)
  );
drop function public.coach_has_scope(uuid, public.modality, smallint);

comment on function public.coach_teaches_athlete(uuid) is
  'True when the current user is an active coach and the athlete, with an active account, is today '
  '(Bogotá) in one of her groups (ADR-0036). A past or future membership does not count, nor does '
  'sharing the level. Used by the policies of profiles, personal_data, health_data, enrollments and '
  'enrollment_level_history.';

-- ---------------------------------------------------------------------------
-- First month and the group of an athlete
-- ---------------------------------------------------------------------------

create or replace function public.first_month_attendance(
  p_athlete_id uuid,
  p_discipline_id uuid,
  p_modality public.modality,
  p_level smallint,
  p_month date
)
returns table (join_date date, group_id uuid, sessions integer)
language sql
stable
set search_path = ''
as $$
  with month as (
    select p_month as first_day, (p_month + interval '1 month - 1 day')::date as last_day
  ),
  membership as (
    select m.group_id, m.from_date, m.to_date, m.created_at
    from public.athlete_group_memberships m
    join public.groups g on g.id = m.group_id
    where m.athlete_id = p_athlete_id
      and public.group_admits(g, p_discipline_id, p_modality, p_level)
  )
  select
    (select min(m.from_date) from membership m),
    (select m.group_id from membership m where m.to_date is null
     order by m.from_date desc, m.created_at desc limit 1),
    (select coalesce(sum(public.group_sessions_between(
       m.group_id, greatest(m.from_date, month.first_day), least(m.to_date, month.last_day)
     )), 0)::integer
     from membership m cross join month);
$$;

revoke all on function public.first_month_attendance(uuid, uuid, public.modality, smallint, date)
  from public, anon, authenticated;

-- One of her enrollments is enough, as before; only how a group is compared changes.
create or replace function public.create_manual_first_month_charge_at(
  p_athlete_id uuid,
  p_period date,
  p_classes_included integer,
  p_amount_cop integer,
  p_note text,
  p_group_id uuid,
  p_at timestamptz
)
returns public.monthly_charges
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_month date := public.bogota_month(p_at);
  v_next_month date := (public.bogota_month(p_at) + interval '1 month')::date;
  v_group public.groups;
  v_charge public.monthly_charges;
  v_payment public.payments;
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'create_manual_first_month_charge: only an admin can create a manual charge'
      using errcode = '42501';
  end if;

  if p_period is null or extract(day from p_period) <> 1 then
    raise exception 'create_manual_first_month_charge: period % must be the first day of a month', p_period
      using errcode = '22023';
  end if;

  if p_period not in (v_month, v_next_month) then
    raise exception 'create_manual_first_month_charge: period % must be the current month (%) or the next month (%)',
      p_period, v_month, v_next_month
      using errcode = '23514';
  end if;

  if p_classes_included is null or p_classes_included < 1 then
    raise exception 'create_manual_first_month_charge: the number of classes must be more than 0'
      using errcode = '23514';
  end if;

  if p_amount_cop is null or p_amount_cop < 1 then
    raise exception 'create_manual_first_month_charge: the amount must be more than 0' using errcode = '23514';
  end if;

  perform public.assert_profile_role(p_athlete_id, 'athlete', false, 'create_manual_first_month_charge');

  if not exists (select 1 from public.profiles p where p.id = p_athlete_id and p.status = 'active') then
    raise exception 'create_manual_first_month_charge: athlete % is not active', p_athlete_id
      using errcode = '23514';
  end if;

  if p_group_id is not null then
    select g.* into v_group from public.groups g where g.id = p_group_id;

    if v_group.id is null then
      raise exception 'create_manual_first_month_charge: group % not found', p_group_id using errcode = '23514';
    end if;

    if not public.athlete_fits_group(p_athlete_id, v_group) then
      raise exception 'create_manual_first_month_charge: group % does not match the discipline, modality and level '
        'of any enrollment of athlete %', p_group_id, p_athlete_id
        using errcode = '23514';
    end if;
  end if;

  -- Same lock as choose_plan_at, which may create her first-plan charge.
  perform pg_advisory_xact_lock(hashtext('plan_selections:' || p_athlete_id::text));

  insert into public.monthly_charges (athlete_id, period, kind, classes_included, total_cop, note, group_id, created_by)
  values (p_athlete_id, p_period, 'manual_prorated', p_classes_included, p_amount_cop, v_note, p_group_id, v_uid)
  on conflict (athlete_id, period) do nothing
  returning * into v_charge;

  if v_charge.id is null then
    raise exception 'create_manual_first_month_charge: athlete % already has a charge for %', p_athlete_id, p_period
      using errcode = '23505';
  end if;

  insert into public.payments (charge_id, athlete_id)
  values (v_charge.id, p_athlete_id)
  returning * into v_payment;

  perform public.payment_record_event(v_payment, null, 'created', null);

  insert into public.audit_log (actor_id, action, entity, entity_id, details)
  values (
    v_uid,
    'charge.manual_created',
    'monthly_charges',
    v_charge.id::text,
    jsonb_strip_nulls(jsonb_build_object(
      'athlete_id', p_athlete_id,
      'period', p_period,
      'classes_included', p_classes_included,
      'total_cop', p_amount_cop,
      'note', v_note,
      'group_id', p_group_id,
      'payment_id', v_payment.id
    ))
  );

  if p_group_id is not null then
    insert into public.athlete_group_memberships (athlete_id, group_id, from_date, created_by)
    values (
      p_athlete_id, p_group_id,
      greatest((p_at at time zone 'America/Bogota')::date, p_period),
      v_uid
    )
    on conflict (athlete_id, group_id) where to_date is null do nothing;
  end if;

  return v_charge;
end;
$$;

revoke all on function public.create_manual_first_month_charge_at(uuid, date, integer, integer, text, uuid, timestamptz)
  from public, anon, authenticated;

-- The admin puts an athlete in a group that admits one of her enrollments, from the Bogotá
-- day of p_at. Each enrollment trains in one group: any other group of hers ends the day
-- before (or is removed when it started that same day), unless it still takes an enrollment
-- that the new one does not. Moving her never creates a charge. The same group again changes
-- nothing.
--   42501  caller is not an active admin
--   P0002  unknown group
--   23514  not an athlete, or the group admits none of her enrollments
create or replace function public.set_athlete_group_at(p_athlete_id uuid, p_group_id uuid, p_at timestamptz)
returns public.athlete_group_memberships
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (p_at at time zone 'America/Bogota')::date;
  v_group public.groups;
  v_row public.athlete_group_memberships;
  v_other record;
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'set_athlete_group: only an admin can set the group' using errcode = '42501';
  end if;

  -- Shared with save_group, which may be taking a level away from the group.
  select g.* into v_group from public.groups g where g.id = p_group_id for share;
  if v_group.id is null then
    raise exception 'set_athlete_group: group % not found', p_group_id using errcode = 'P0002';
  end if;

  perform public.assert_profile_role(p_athlete_id, 'athlete', false, 'set_athlete_group');

  if not public.athlete_fits_group(p_athlete_id, v_group) then
    raise exception 'set_athlete_group: group % matches no enrollment of athlete %', p_group_id, p_athlete_id
      using errcode = '23514';
  end if;

  -- Same lock as choose_plan_at, which reads her groups for the first charge.
  perform pg_advisory_xact_lock(hashtext('plan_selections:' || p_athlete_id::text));

  -- One at a time: two groups that cover each other must not end together.
  for v_other in
    select m.id, m.from_date, g as grp
    from public.athlete_group_memberships m
    join public.groups g on g.id = m.group_id
    where m.athlete_id = p_athlete_id and m.to_date is null and m.group_id <> p_group_id
    order by m.from_date, m.created_at
  loop
    -- She stays only for an enrollment that no other group of hers would take.
    continue when exists (
      select 1
      from public.enrollments e
      where e.athlete_id = p_athlete_id
        and public.group_admits(v_other.grp, e.discipline_id, e.modality, e.level)
        and not public.group_admits(v_group, e.discipline_id, e.modality, e.level)
        and not exists (
          select 1
          from public.athlete_group_memberships m
          join public.groups g on g.id = m.group_id
          where m.athlete_id = p_athlete_id and m.to_date is null and m.id <> v_other.id
            and public.group_admits(g, e.discipline_id, e.modality, e.level)
        )
    );
    if v_other.from_date >= v_today then
      delete from public.athlete_group_memberships m where m.id = v_other.id;
    else
      update public.athlete_group_memberships m set to_date = v_today - 1 where m.id = v_other.id;
    end if;
  end loop;

  insert into public.athlete_group_memberships (athlete_id, group_id, from_date)
  values (p_athlete_id, p_group_id, v_today)
  on conflict (athlete_id, group_id) where to_date is null do nothing;

  select m.* into v_row
  from public.athlete_group_memberships m
  where m.athlete_id = p_athlete_id and m.group_id = p_group_id and m.to_date is null;

  return v_row;
end;
$$;

revoke all on function public.set_athlete_group_at(uuid, uuid, timestamptz) from public, anon, authenticated;

comment on function public.set_athlete_group(uuid, uuid) is
  'Admin: puts the athlete in a group that admits one of her enrollments from today (Bogotá), ending the '
  'groups that no enrollment of hers needs any more (ADR-0010, ADR-0037 L59). Audited by trigger.';

-- ---------------------------------------------------------------------------
-- Attendance: each class says the levels of its group
-- ---------------------------------------------------------------------------

create or replace function public.attendance_board(p_from date, p_to date)
returns jsonb
language plpgsql
stable SECURITY DEFINER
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
              'markedBy', public.profile_short_name(a.marked_by)
            )
            order by p.first_name, p.first_surname, p.id
          )
          from public.profiles p
          left join public.attendance a
            on a.athlete_id = p.id and a.group_id = c.group_id
           and a.class_date = c.class_date and a.starts_at = c.starts_at
          where p.role = 'athlete'
            and (a.id is not null or (p.status = 'active' and public.in_group_on(p.id, c.group_id, c.class_date)))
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

revoke all on function public.attendance_board(date, date) from public, anon;
grant execute on function public.attendance_board(date, date) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- save_group: the levels together, and none taken away from under its athletes
-- ---------------------------------------------------------------------------

drop function public.save_group(text, uuid, public.modality, uuid, jsonb, smallint, uuid, uuid[]);

create function public.save_group(
  p_name text,
  p_discipline_id uuid,
  p_coach_id uuid,
  p_slots jsonb,
  p_levels smallint[] default '{}',
  p_recreational boolean default false,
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
  v_group public.groups;
  v_next public.groups;
  v_in_use jsonb;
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

  if p_group_id is not null then
    select g.* into v_group from public.groups g where g.id = p_group_id for update;
    if v_group.id is null then
      raise exception 'save_group: group % not found', p_group_id using errcode = 'P0002';
    end if;

    -- A level leaves the group after its athletes: with it gone, they would stay in the
    -- lists of a group that they no longer see.
    v_next := v_group;
    v_next.discipline_id := p_discipline_id;
    v_next.levels := p_levels;
    v_next.recreational := p_recreational;
    select jsonb_agg(
      jsonb_build_object('modality', u.modality, 'level', u.level, 'athletes', u.athletes)
      order by u.level nulls last
    ) into v_in_use
    from (
      select e.modality, e.level, count(*) as athletes
      from public.athlete_group_memberships m
      join public.profiles p on p.id = m.athlete_id and p.status = 'active'
      join public.enrollments e on e.athlete_id = m.athlete_id
      where m.group_id = p_group_id and m.to_date is null
        and public.group_admits(v_group, e.discipline_id, e.modality, e.level)
        and not public.athlete_fits_group(m.athlete_id, v_next)
      group by e.modality, e.level
    ) u;
    if v_in_use is not null then
      return jsonb_build_object('status', 'level_in_use', 'levels', v_in_use);
    end if;
  end if;

  v_before := public.agenda_misfits();

  begin
    if p_group_id is null then
      insert into public.groups (name, discipline_id, levels, recreational, coach_id)
      values (btrim(p_name), p_discipline_id, p_levels, p_recreational, p_coach_id)
      returning id into v_group_id;
    else
      update public.groups g
      set name = btrim(p_name),
          discipline_id = p_discipline_id,
          levels = p_levels,
          recreational = p_recreational,
          coach_id = p_coach_id
      where g.id = p_group_id
      returning g.id into v_group_id;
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

comment on function public.save_group(text, uuid, uuid, jsonb, smallint[], boolean, uuid, uuid[]) is
  'Admin: creates (p_group_id null) or updates a group with the levels it admits and replaces its weekly '
  'slots ([{weekday, starts_at, ends_at}], ISO weekday) atomically (ADR-0010). Answers saved with the id; '
  'outside_hours with the weekdays that do not fit in the hours of the academy; level_in_use with the '
  'levels that would leave active athletes of the group out, and how many (L84); or confirm with the '
  'booked classes it takes the hour from (ADR-0038). Errors: 42501 not an active admin; P0002 unknown '
  'group; 23514 no slots, overlapping slots, inactive discipline or coach, no level, or an invalid one.';
revoke all on function public.save_group(text, uuid, uuid, jsonb, smallint[], boolean, uuid, uuid[]) from public, anon;
grant execute on function public.save_group(text, uuid, uuid, jsonb, smallint[], boolean, uuid, uuid[]) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- The old columns go, with their index, rule and trigger
-- ---------------------------------------------------------------------------

drop trigger groups_check_discipline_modality on public.groups;
alter table public.groups drop column modality, drop column level;

alter table public.groups
  add constraint groups_levels_rule check (
    levels <@ array[0, 1, 2, 3, 4, 5]::smallint[]
    and (recreational or cardinality(levels) > 0)
  );
create index groups_discipline_id_idx on public.groups (discipline_id);

-- Keeps the levels in order and once each, and a discipline without levels without them.
create function public.groups_check_levels()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if cardinality(new.levels) > 0 then
    perform public.assert_discipline_modality(new.discipline_id, 'competitive');
    new.levels := array(select distinct l from unnest(new.levels) as l order by l);
  end if;
  return new;
end;
$$;

revoke all on function public.groups_check_levels() from public, anon, authenticated;

create trigger groups_check_levels
  before insert or update of discipline_id, levels on public.groups
  for each row execute function public.groups_check_levels();

comment on table public.groups is
  'Training group: discipline, the levels it admits and its coach (ADR-0010, L84). An athlete can be in it '
  'when it admits one of her enrollments (group_admits); who is in it is athlete_group_memberships. '
  'Several groups may admit the same level (owner, L49): no uniqueness rule.';
comment on column public.groups.levels is
  'Levels of Competitivo it admits, in order: 0 = Prenivel, 1 to 5 (ADR-0009). Empty in a group that is '
  'only Recreativo or of a discipline without levels.';
comment on column public.groups.recreational is
  'It admits Recreativo, alone or with some levels. Always true in a discipline without levels (Porras, L65).';
comment on column public.groups.name is
  'Name the admin gives the group (1-60 characters). Not unique: groups may share discipline and levels (L49).';

notify pgrst, 'reload schema';
