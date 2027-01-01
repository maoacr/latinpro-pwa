-- An admin corrects the contact, the guardians and the emergency contact of an athlete (owner, L96).
--
-- ADR-0021  Who accepted the terms is evidence: of the main guardian only the phone changes.
-- ADR-0035  The athlete keeps changing the same data in "Mi cuenta". Both go through this function, so
--           neither of them overwrites without knowing what the other has just saved.
-- ADR-0036  Health, the birth date and the acceptances stay out: an admin only reads them.
--
-- The triggers of personal_data and guardians audit the change with its author, without the values.

-- `p_section` is a section of the personal data (ADR-0022), with the columns of its tables:
--   contacto    phone, address, neighborhood and city
--   emergencia  name and phone
--   acudiente   {phone, second}: the phone of the main guardian, and the second one or null
-- `p_seen` is that section as it was when the form opened; `acudiente` also brings the name of the
-- main guardian, because another one means that the phone is of somebody else.
--
--   saved        also when it already was like this: sending it twice changes nothing
--   changed      somebody saved that section in the meantime; nothing is written
--   in_progress  she accepted the terms and is filling in her data: it is hers until she finishes
--   not_found    no athlete with this id
create function public.save_athlete_contact(p_athlete_id uuid, p_section text, p_seen jsonb, p_values jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_contact constant text[] := array[
    'phone', 'neighborhood', 'city', 'address', 'address_road_type', 'address_road_number', 'address_road_suffix',
    'address_cross_number', 'address_cross_suffix', 'address_plate', 'address_other', 'address_place_type',
    'address_place_name', 'address_tower', 'address_floor', 'address_unit', 'address_detail'
  ];
  v_emergency constant text[] := array[
    'emergency_name', 'emergency_first_name', 'emergency_second_name', 'emergency_first_surname',
    'emergency_second_surname', 'emergency_phone'
  ];
  v_guardian constant text[] := array[
    'full_name', 'first_name', 'second_name', 'first_surname', 'second_surname', 'relationship', 'phone'
  ];
  v_is_self boolean := coalesce(
    p_athlete_id = (select auth.uid()) and public.current_app_role() = 'athlete'::public.app_role, false
  );
  v_columns text[] := case p_section when 'contacto' then v_contact when 'emergencia' then v_emergency end;
  v_is_minor boolean;
  v_personal public.personal_data;
  v_main public.guardians;
  v_second public.guardians;
  v_given_second jsonb := nullif(p_values -> 'second', 'null'::jsonb);
  v_now jsonb;
  v_next jsonb;
begin
  if not (v_is_self or public.is_admin()) then
    raise exception 'save_athlete_contact: not allowed' using errcode = '42501';
  end if;
  if p_section is null or p_section not in ('contacto', 'emergencia', 'acudiente') then
    raise exception 'save_athlete_contact: unknown section' using errcode = '22023';
  end if;

  -- One change at a time for each athlete.
  select p.is_minor into v_is_minor
  from public.profiles p
  where p.id = p_athlete_id and p.role = 'athlete'
  for no key update;
  if not found then
    return 'not_found';
  end if;

  select d.* into v_personal from public.personal_data d where d.profile_id = p_athlete_id for update;
  if v_personal.completed_at is null
     and (v_is_self or exists (select 1 from public.consents c where c.profile_id = p_athlete_id)) then
    return 'in_progress';
  end if;

  if p_section = 'acudiente' then
    if not v_is_minor then
      raise exception 'save_athlete_contact: an adult has no guardians' using errcode = '23514';
    end if;
    select g.* into v_main from public.guardians g where g.athlete_id = p_athlete_id and g.is_primary for update;
    if not found then
      return 'changed';
    end if;
    select g.* into v_second from public.guardians g where g.athlete_id = p_athlete_id and not g.is_primary for update;
    v_now := jsonb_build_object('full_name', v_main.full_name, 'phone', v_main.phone, 'second', case
      when v_second.id is not null then (select jsonb_object_agg(c, to_jsonb(v_second) -> c) from unnest(v_guardian) c)
    end);
    v_next := jsonb_build_object('full_name', v_main.full_name, 'phone', p_values ->> 'phone', 'second', case
      when v_given_second is not null then (select jsonb_object_agg(c, v_given_second -> c) from unnest(v_guardian) c)
    end);
  else
    select jsonb_object_agg(c, to_jsonb(v_personal) -> c), jsonb_object_agg(c, p_values -> c)
    into v_now, v_next
    from unnest(v_columns) c;
  end if;

  if v_next = v_now then
    return 'saved';
  elsif p_seen is distinct from v_now then
    return 'changed';
  end if;

  if p_section = 'acudiente' then
    update public.guardians g set phone = p_values ->> 'phone'
    where g.id = v_main.id and g.phone is distinct from p_values ->> 'phone';
    if v_given_second is null then
      delete from public.guardians g where g.id = v_second.id;
    elsif v_second.id is null then
      insert into public.guardians (
        athlete_id, is_primary, full_name, first_name, second_name, first_surname, second_surname, relationship, phone
      )
      select p_athlete_id, false, r.full_name, r.first_name, r.second_name, r.first_surname, r.second_surname,
        r.relationship, r.phone
      from jsonb_populate_record(null::public.guardians, v_given_second) r;
    else
      update public.guardians g
      set full_name = r.full_name, first_name = r.first_name, second_name = r.second_name,
        first_surname = r.first_surname, second_surname = r.second_surname,
        relationship = r.relationship, phone = r.phone
      from jsonb_populate_record(null::public.guardians, v_given_second) r
      where g.id = v_second.id;
    end if;
  else
    insert into public.personal_data (profile_id) values (p_athlete_id) on conflict (profile_id) do nothing;
    if p_section = 'contacto' then
      update public.personal_data d
      set phone = r.phone, neighborhood = r.neighborhood, city = r.city, address = r.address,
        address_road_type = r.address_road_type, address_road_number = r.address_road_number,
        address_road_suffix = r.address_road_suffix, address_cross_number = r.address_cross_number,
        address_cross_suffix = r.address_cross_suffix, address_plate = r.address_plate,
        address_other = r.address_other, address_place_type = r.address_place_type,
        address_place_name = r.address_place_name, address_tower = r.address_tower,
        address_floor = r.address_floor, address_unit = r.address_unit, address_detail = r.address_detail
      from jsonb_populate_record(null::public.personal_data, p_values) r
      where d.profile_id = p_athlete_id;
    else
      update public.personal_data d
      set emergency_name = r.emergency_name, emergency_first_name = r.emergency_first_name,
        emergency_second_name = r.emergency_second_name, emergency_first_surname = r.emergency_first_surname,
        emergency_second_surname = r.emergency_second_surname, emergency_phone = r.emergency_phone
      from jsonb_populate_record(null::public.personal_data, p_values) r
      where d.profile_id = p_athlete_id;
    end if;
  end if;

  -- Before her first login it is what the academy wrote: she reviews it from the first step.
  update public.personal_data d set preloaded_at = now()
  where d.profile_id = p_athlete_id and d.completed_at is null and d.preloaded_at is null;
  return 'saved';
end;
$$;

comment on function public.save_athlete_contact(uuid, text, jsonb, jsonb) is
  'Contact, guardians or emergency contact of an athlete, saved by herself or by an active admin (ADR-0035, '
  'ADR-0036). Writes only when the section is still as the form showed it. Never the name of the main '
  'guardian, the birth date, health nor the terms.';

revoke all on function public.save_athlete_contact(uuid, text, jsonb, jsonb) from public, anon;
grant execute on function public.save_athlete_contact(uuid, text, jsonb, jsonb) to authenticated;

notify pgrst, 'reload schema';
