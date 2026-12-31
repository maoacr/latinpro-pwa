-- A coach takes personalized classes in all the hours of the academy unless the admin says
-- otherwise: nobody loads the hours of each coach (owner, L81).
--
-- ADR-0038  The hours of a coach are read, not copied: a change of the usual week, a closure
--           or extra hours of the academy are hers too. Hours of her own replace that week,
--           and a coach can also take no personalized classes at all.
--
-- Coaches with hours keep them; the others start following the academy with this migration.

create table public.coaches_without_personalized (
  id uuid primary key references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

comment on table public.coaches_without_personalized is
  'Coaches who take no personalized classes (L81). Without a row, a coach has the hours of the academy, or '
  'her own when she has any in weekly_hours. Written only by save_weekly_hours().';

create trigger coaches_without_personalized_audit
  after insert or update or delete on public.coaches_without_personalized
  for each row execute function public.audit_row_write();
revoke all on table public.coaches_without_personalized from public, anon, authenticated;
grant select on table public.coaches_without_personalized to authenticated;
grant all on table public.coaches_without_personalized to service_role;
alter table public.coaches_without_personalized enable row level security;

create policy coaches_without_personalized_select on public.coaches_without_personalized
  for select to authenticated
  using ((select public.is_admin()) or id = (select auth.uid()));

comment on table public.weekly_hours is
  'Hours of a usual week, several per weekday (ADR-0038): of the academy when coach_id is null, or the '
  'own ones of a coach, who otherwise follows the academy (L81). Written only by save_weekly_hours().';

-- As in 20270101110000, and a coach without hours of her own has the ones of the academy.
create or replace function public.day_hours(p_coach_id uuid, p_date date)
returns tsmultirange
language sql
stable
set search_path = ''
as $$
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
  end;
$$;

comment on function public.day_hours(uuid, date) is
  'Hours of a date: of the academy (null) or of a coach, with its exceptions. A coach without hours of her '
  'own has the ones of the academy that day (ADR-0038, L81).';

-- As in 20270101130000, and for a coach p_hours also says whose week she has:
--   null  the one of the academy, as it is each day
--   []    none: she takes no personalized classes
create or replace function public.save_weekly_hours(p_coach_id uuid, p_hours jsonb, p_confirmed uuid[] default null)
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
  if (p_hours is null and p_coach_id is null) or jsonb_typeof(p_hours) <> 'array' or jsonb_array_length(p_hours) > 70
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
    delete from public.coaches_without_personalized o where o.id = p_coach_id and p_hours is distinct from '[]';
    insert into public.coaches_without_personalized (id)
    select p_coach_id where p_coach_id is not null and p_hours = '[]'
    on conflict (id) do nothing;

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
  'Admin: usual week of the academy or of a coach, who can also follow the academy (null) or take no '
  'personalized classes ([]) (ADR-0038, L81). Asks to confirm when a booked class or a group would be left '
  'outside.';

notify pgrst, 'reload schema';
