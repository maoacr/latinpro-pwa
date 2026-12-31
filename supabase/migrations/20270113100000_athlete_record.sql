-- The record of an athlete: the data that an admin already has when registering her (ADR-0036).
--
-- ADR-0021  Whoever accepts the terms is the main guardian. The academy never accepts them for her.
-- ADR-0022  The rest of the data is hers to complete on the first login, and she reviews what the
--           academy wrote. Health is sensitive: it waits for her authorization, so it is not here.
-- ADR-0035  After that, each person changes only her own data.
--
-- What an admin reads (contact, guardians, emergency, health, acceptances) was already allowed by
-- the policies of 20261228200000: this migration opens nothing new to read.

-- ---------------------------------------------------------------------------
-- What the academy wrote and she has not reviewed yet
-- ---------------------------------------------------------------------------

alter table public.personal_data add column preloaded_at timestamptz;

comment on column public.personal_data.preloaded_at is
  'When the academy wrote this data, while she has not reviewed it yet (ADR-0036): her '
  'first login starts at the first step. The app clears it when she saves that step.';

-- Same as before, with `preloaded_at` among the columns that nobody edits.
create or replace function public.changed_fields(p_old jsonb, p_new jsonb)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_agg(distinct f.field order by f.field), '{}')
  from (
    select case
        when k.key like 'address%' then 'address'
        when k.key ~ '^emergency_(name|first_name|second_name|first_surname|second_surname)$' then 'emergency_name'
        when k.key in ('first_name', 'second_name', 'first_surname', 'second_surname') then 'full_name'
        else k.key
      end as field
    from (select jsonb_object_keys(p_old) union select jsonb_object_keys(p_new)) as k (key)
    where k.key not in (
        'id', 'profile_id', 'athlete_id', 'is_primary', 'photo_path', 'completed_at', 'created_at', 'updated_at',
        'preloaded_at'
      )
      and coalesce(p_old -> k.key, 'null') <> coalesce(p_new -> k.key, 'null')
  ) f;
$$;

-- ---------------------------------------------------------------------------
-- Registering it
-- ---------------------------------------------------------------------------

-- Once, for an athlete who has not entered yet. `p_personal` has columns of personal_data and
-- `p_guardians` up to two rows of guardians, the main one first. The triggers of both tables
-- audit it with the admin as the author, without the values.
create function public.register_athlete_data(p_athlete_id uuid, p_personal jsonb, p_guardians jsonb default '[]')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_minor boolean;
begin
  if not public.is_admin() then
    raise exception 'register_athlete_data: only an active admin' using errcode = '42501';
  end if;

  select p.is_minor into v_is_minor
  from public.profiles p
  where p.id = p_athlete_id and p.role = 'athlete'
  for update;
  if not found then
    raise exception 'register_athlete_data: not an athlete' using errcode = 'P0002';
  end if;
  -- From her first acceptance on, the data is hers (ADR-0035).
  if exists (select 1 from public.consents c where c.profile_id = p_athlete_id)
     or exists (select 1 from public.personal_data d where d.profile_id = p_athlete_id) then
    raise exception 'register_athlete_data: she already has her own data' using errcode = '55000';
  end if;
  if not v_is_minor and jsonb_array_length(p_guardians) > 0 then
    raise exception 'register_athlete_data: an adult has no guardians' using errcode = '23514';
  end if;

  insert into public.personal_data (
    profile_id, preloaded_at, birth_date, phone, neighborhood, city,
    address, address_road_type, address_road_number, address_road_suffix, address_cross_number,
    address_cross_suffix, address_plate, address_other, address_place_type, address_place_name,
    address_tower, address_floor, address_unit, address_detail,
    emergency_name, emergency_first_name, emergency_second_name, emergency_first_surname,
    emergency_second_surname, emergency_phone
  )
  select
    p_athlete_id, now(), d.birth_date, d.phone, d.neighborhood, d.city,
    d.address, d.address_road_type, d.address_road_number, d.address_road_suffix, d.address_cross_number,
    d.address_cross_suffix, d.address_plate, d.address_other, d.address_place_type, d.address_place_name,
    d.address_tower, d.address_floor, d.address_unit, d.address_detail,
    d.emergency_name, d.emergency_first_name, d.emergency_second_name, d.emergency_first_surname,
    d.emergency_second_surname, d.emergency_phone
  from jsonb_populate_record(null::public.personal_data, p_personal) d;

  insert into public.guardians (
    athlete_id, is_primary, full_name, first_name, second_name, first_surname, second_surname, relationship, phone
  )
  select
    p_athlete_id, g.position = 1, r.full_name, r.first_name, r.second_name, r.first_surname, r.second_surname,
    r.relationship, r.phone
  from jsonb_array_elements(p_guardians) with ordinality as g (value, position)
  cross join lateral jsonb_populate_record(null::public.guardians, g.value) r
  order by g.position;
end;
$$;

comment on function public.register_athlete_data(uuid, jsonb, jsonb) is
  'Data that an admin already has when registering an athlete (ADR-0036): birth date, phone, address, '
  'emergency contact and guardians. Only once and before her first login; never health nor the terms.';

revoke all on function public.register_athlete_data(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.register_athlete_data(uuid, jsonb, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- The main guardian is the one who accepts
-- ---------------------------------------------------------------------------

-- The academy may have written another person as the main guardian. On the first login, whoever
-- accepts the terms takes that place (ADR-0021), and she writes her own phone in the next step.
-- After the first login nothing changes here: that is an open topic.
create function public.consents_settle_guardian()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.personal_data d where d.profile_id = new.profile_id and d.completed_at is not null
  ) then
    return null;
  end if;
  delete from public.guardians g
  where g.athlete_id = new.profile_id and g.is_primary
    and lower(btrim(g.full_name)) <> lower(btrim(new.guardian_full_name));
  update public.guardians g
  set relationship = new.guardian_relationship
  where g.athlete_id = new.profile_id and g.is_primary
    and g.relationship <> new.guardian_relationship;
  return null;
end;
$$;

revoke all on function public.consents_settle_guardian() from public, anon, authenticated;

create trigger consents_settle_guardian
  after insert on public.consents
  for each row
  when (new.guardian_full_name is not null)
  execute function public.consents_settle_guardian();

notify pgrst, 'reload schema';
