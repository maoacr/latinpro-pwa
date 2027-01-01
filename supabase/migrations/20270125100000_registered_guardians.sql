-- The guardians that the academy registered are the ones of the first login (owner, L101).
--
-- ADR-0021  Whoever accepts the terms is the main guardian. Now she says which of the registered
--           guardians she is, or that she is somebody else: nobody is compared by her name.
-- ADR-0022  What the academy registered is never asked again, duplicated or lost.
-- ADR-0036  While she fills in her first login an admin only reads, so what changed before the
--           acceptance is checked here.
--
-- Until now the trigger consents_settle_guardian deleted the registered main guardian, with her
-- phone, when the name written in the terms was not the same text.

drop trigger consents_settle_guardian on public.consents;
drop function public.consents_settle_guardian();

-- ---------------------------------------------------------------------------
-- Accepting
-- ---------------------------------------------------------------------------

-- The acceptance and the guardians change together or not at all, so this is the only way to accept.
drop policy consents_insert_own on public.consents;
revoke insert on table public.consents from authenticated;

-- `p_seen` is what was on the screen: {is_minor, documents: [id], guardians: [{id, updated_at}]}.
-- `p_guardian`, for a minor, is who accepts: {guardian_id, keep_id, first_name, second_name,
-- first_surname, second_surname, relationship, doc_type, doc_number, declaration_accepted}.
--   guardian_id  the registered guardian she is; null when she is somebody else
--   keep_id      with two registered guardians and somebody else accepting, which of them stays,
--                because an athlete has at most two
--
--   accepted  also when the current documents were already accepted: sending it twice adds nothing
--   changed   the academy changed something, or published a new text, since the screen opened
create function public.accept_terms(
  p_seen jsonb,
  p_guardian jsonb default null,
  p_ip inet default null,
  p_user_agent text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_is_minor boolean;
  v_documents uuid[];
  v_given public.guardians := jsonb_populate_record(null::public.guardians, p_guardian);
  v_guardian_id uuid := (p_guardian ->> 'guardian_id')::uuid;
  v_keep_id uuid := (p_guardian ->> 'keep_id')::uuid;
  v_registered uuid[];
  v_main_id uuid;
begin
  if public.current_app_role() is null then
    raise exception 'accept_terms: only an active account' using errcode = '42501';
  end if;

  -- Same lock as save_athlete_contact: one change at a time for each account.
  select p.is_minor into v_is_minor from public.profiles p where p.id = v_uid for no key update;

  if public.current_consents_ok(v_uid) then
    return 'accepted';
  end if;

  select array_agg(d.id order by d.id) into v_documents
  from (
    select distinct on (l.kind) l.id
    from public.legal_documents l
    where l.kind in ('terms', 'data_policy') and l.published_at is not null and l.published_at <= now()
    order by l.kind, l.version desc
  ) d;

  if (p_seen ->> 'is_minor')::boolean is distinct from v_is_minor
     or v_documents is distinct from (
       select array_agg(s.id::uuid order by s.id::uuid) from jsonb_array_elements_text(p_seen -> 'documents') s (id)
     )
     or (
       v_is_minor and (
         select array_agg((g.id, g.updated_at)::text order by g.id) from public.guardians g where g.athlete_id = v_uid
       ) is distinct from (
         select array_agg((s.id, s.updated_at)::text order by s.id)
         from jsonb_to_recordset(p_seen -> 'guardians') s (id uuid, updated_at timestamptz)
       )
     ) then
    return 'changed';
  end if;

  if not v_is_minor then
    insert into public.consents (profile_id, legal_document_id, ip, user_agent)
    select v_uid, d.id, p_ip, left(p_user_agent, 512) from unnest(v_documents) d (id);
    return 'accepted';
  end if;

  v_given.full_name := public.person_full_name(
    v_given.first_name, v_given.second_name, v_given.first_surname, v_given.second_surname
  );
  -- consents_before_insert refuses it without her whole data and her declaration.
  insert into public.consents (
    profile_id, legal_document_id, ip, user_agent, guardian_full_name, guardian_first_name, guardian_second_name,
    guardian_first_surname, guardian_second_surname, guardian_doc_type, guardian_doc_number, guardian_relationship,
    declaration_accepted
  )
  select
    v_uid, d.id, p_ip, left(p_user_agent, 512), v_given.full_name, v_given.first_name, v_given.second_name,
    v_given.first_surname, v_given.second_surname, v_given.doc_type, v_given.doc_number, v_given.relationship,
    coalesce((p_guardian ->> 'declaration_accepted')::boolean, false)
  from unnest(v_documents) d (id);

  select coalesce(array_agg(g.id), '{}'), min(g.id::text) filter (where g.is_primary)
  into v_registered, v_main_id
  from public.guardians g where g.athlete_id = v_uid;
  if v_guardian_id is not null and v_guardian_id <> all (v_registered) then
    raise exception 'accept_terms: not a guardian of this athlete' using errcode = '23514';
  end if;

  -- After the first login nobody takes the place of the main guardian by accepting a new version:
  -- that is an open topic (ADR-0021).
  if v_main_id is distinct from v_guardian_id and exists (
    select 1 from public.personal_data d where d.profile_id = v_uid and d.completed_at is not null
  ) then
    return 'accepted';
  end if;

  if v_guardian_id is null and cardinality(v_registered) = 2 then
    if v_keep_id is null or v_keep_id <> all (v_registered) then
      raise exception 'accept_terms: which of the two registered guardians stays' using errcode = '23514';
    end if;
    delete from public.guardians g where g.athlete_id = v_uid and g.id <> v_keep_id;
  end if;

  if v_main_id is distinct from v_guardian_id then
    update public.guardians g set is_primary = false where g.athlete_id = v_uid and g.is_primary;
    if v_main_id is not null then
      insert into public.audit_log (actor_id, action, entity, entity_id, details)
      values (v_uid, 'guardian.main_changed', 'profiles', v_uid::text, '{"primary": true}');
    end if;
  end if;

  -- Somebody who was not registered has no row yet: it needs her phone, which is the next step.
  update public.guardians g
  set is_primary = true, full_name = v_given.full_name, first_name = v_given.first_name,
    second_name = v_given.second_name, first_surname = v_given.first_surname, second_surname = v_given.second_surname,
    relationship = v_given.relationship, doc_type = v_given.doc_type, doc_number = v_given.doc_number
  where g.id = v_guardian_id;
  return 'accepted';
end;
$$;

comment on function public.accept_terms(jsonb, jsonb, inet, text) is
  'The signed-in person accepts the current terms and data policy (ADR-0021). For a minor, the guardian who '
  'accepts becomes the main one, and the registered guardians stay (ADR-0022, L101).';

revoke all on function public.accept_terms(jsonb, jsonb, inet, text) from public, anon;
grant execute on function public.accept_terms(jsonb, jsonb, inet, text) to authenticated;

-- ---------------------------------------------------------------------------
-- The contact, the guardians and the emergency contact in the first login
-- ---------------------------------------------------------------------------

-- Same function as in 20270120100000, now also for the steps of the first login, so there is one way
-- to write this data and a copy that was left open never overwrites a newer one. It changes in:
--   in_progress  for an admin, as before; for her, only while nobody has accepted the terms
--   acudiente    also saves the main guardian who accepted without being registered
create or replace function public.save_athlete_contact(p_athlete_id uuid, p_section text, p_seen jsonb, p_values jsonb)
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
     and v_is_self <> exists (select 1 from public.consents c where c.profile_id = p_athlete_id) then
    return 'in_progress';
  end if;

  if p_section = 'acudiente' then
    if not v_is_minor then
      raise exception 'save_athlete_contact: an adult has no guardians' using errcode = '23514';
    end if;
    select g.* into v_main from public.guardians g where g.athlete_id = p_athlete_id and g.is_primary for update;
    if not found and v_is_self then
      -- She accepted and was not registered: her phone is what is missing.
      select c.guardian_full_name, c.guardian_first_name, c.guardian_second_name, c.guardian_first_surname,
        c.guardian_second_surname, c.guardian_relationship, c.guardian_doc_type, c.guardian_doc_number
      into v_main.full_name, v_main.first_name, v_main.second_name, v_main.first_surname,
        v_main.second_surname, v_main.relationship, v_main.doc_type, v_main.doc_number
      from public.consents c
      where c.profile_id = p_athlete_id and c.guardian_full_name is not null
      order by c.id desc limit 1;
    end if;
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
    if v_main.id is null then
      insert into public.guardians (
        athlete_id, is_primary, full_name, first_name, second_name, first_surname, second_surname, relationship,
        doc_type, doc_number, phone
      )
      values (
        p_athlete_id, true, v_main.full_name, v_main.first_name, v_main.second_name, v_main.first_surname,
        v_main.second_surname, v_main.relationship, v_main.doc_type, v_main.doc_number, p_values ->> 'phone'
      );
    else
      update public.guardians g set phone = p_values ->> 'phone'
      where g.id = v_main.id and g.phone is distinct from p_values ->> 'phone';
    end if;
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
  where not v_is_self and d.profile_id = p_athlete_id and d.completed_at is null and d.preloaded_at is null;
  return 'saved';
end;
$$;

notify pgrst, 'reload schema';
