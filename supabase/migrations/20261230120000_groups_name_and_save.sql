-- Admin groups and schedules (G2): the group name of the "Admin · … · grupo nuevo"
-- artboard, an atomic save of a group with its weekly slots, and deleting a group that a
-- first-month charge refers to.
--
-- ADR-0009  The prices of a charge are frozen.
-- ADR-0010  A group is a discipline, modality and level that trains on weekdays and times.
-- ADR-0016  RLS on every client-exposed table; schema only via migrations.
-- ADR-0036  Several groups may share the same discipline, modality and level (L49), so
--           the name tells them apart and is not unique; no rooms.

-- ---------------------------------------------------------------------------
-- groups.name
-- ---------------------------------------------------------------------------

alter table public.groups add column name text;

-- Existing groups get the name the artboards use ("Gimnasia artística · Nivel 2").
update public.groups g
set name = left(
  d.name || ' · ' || case when g.level is null then 'Recreativo' else 'Nivel ' || g.level end,
  60
)
from public.disciplines d
where d.id = g.discipline_id;

alter table public.groups
  alter column name set not null,
  add constraint groups_name_length check (char_length(btrim(name)) between 1 and 60);

comment on column public.groups.name is
  'Name the admin gives the group (1-60 characters). Not unique: groups may share discipline, modality and level (L49).';

-- ---------------------------------------------------------------------------
-- save_group: creates or updates a group and replaces its weekly slots in one
-- transaction, so a group is never left without its schedule.
--
-- SECURITY INVOKER: the RLS policies of groups and schedules still apply (admins write);
-- the explicit check turns a silent "0 rows" into an error. Slots that did not change
-- keep their row, so whatever refers to a schedule survives an edit.
-- ---------------------------------------------------------------------------

create function public.save_group(
  p_name text,
  p_discipline_id uuid,
  p_modality public.modality,
  p_coach_id uuid,
  p_slots jsonb,
  p_level smallint default null,
  p_group_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_group_id uuid;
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

  return v_group_id;
end;
$$;

comment on function public.save_group(text, uuid, public.modality, uuid, jsonb, smallint, uuid) is
  'Admin: creates (p_group_id null) or updates a group and replaces its weekly slots '
  '([{weekday, starts_at, ends_at}], ISO weekday) atomically (ADR-0010). Returns the group id. '
  'Errors: 42501 not an active admin; P0002 unknown group; 23514 no slots, overlapping slots, '
  'inactive discipline or coach, or an invalid level.';

revoke all on function public.save_group(text, uuid, public.modality, uuid, jsonb, smallint, uuid)
  from public, anon;
grant execute on function public.save_group(text, uuid, public.modality, uuid, jsonb, smallint, uuid)
  to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Deleting a group keeps its first-month charges. monthly_charges.group_id is "on delete
-- set null", but the trigger that freezes charges refused that update too, so a group
-- with a charge could never be deleted. The only change allowed is the link to a group
-- that no longer exists; everything else stays frozen.
-- ---------------------------------------------------------------------------

create or replace function public.monthly_charges_frozen()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.group_id is not null
     and new.group_id is null
     and to_jsonb(new) - 'group_id' = to_jsonb(old) - 'group_id'
     and not exists (select 1 from public.groups g where g.id = old.group_id)
  then
    return new;
  end if;

  raise exception 'monthly_charges: a charge cannot be changed once created (prices are frozen)'
    using errcode = '42501';
end;
$$;

revoke all on function public.monthly_charges_frozen() from public, anon, authenticated;

notify pgrst, 'reload schema';
