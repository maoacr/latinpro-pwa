-- Names and addresses in parts, as the owner asked (log L71).
--
-- ADR-0021  The consents are append-only evidence: their rows are not touched. The new
--           columns are null on them, and guardian_full_name keeps what the guardian wrote.
-- ADR-0022  Guardians, emergency contact and address of the first login.
--
-- The single columns stay (guardian_full_name, full_name, emergency_name, address): every
-- row has them, old or new, and the required fields of personal_data_complete still use
-- them. New rows also bring the parts. Rows saved before keep null parts, because nobody
-- can tell from "Ana Ruiz Gómez" which word is a second name.

-- ---------------------------------------------------------------------------
-- Names
-- ---------------------------------------------------------------------------

create function public.person_full_name(
  p_first_name text,
  p_second_name text,
  p_first_surname text,
  p_second_surname text
)
returns text
language sql
immutable
set search_path = ''
as $$
  select concat_ws(' ', p_first_name, p_second_name, p_first_surname, p_second_surname);
$$;

comment on function public.person_full_name(text, text, text, text) is
  'Whole name built from its four parts; the constraints *_name_parts use it, so the whole name '
  'and its parts can never disagree.';

revoke all on function public.person_full_name(text, text, text, text) from public, anon;
grant execute on function public.person_full_name(text, text, text, text) to authenticated, service_role;

alter table public.consents
  add column guardian_first_name text,
  add column guardian_second_name text,
  add column guardian_first_surname text,
  add column guardian_second_surname text,
  add constraint consents_guardian_name_parts check (
    num_nonnulls(guardian_first_name, guardian_second_name, guardian_first_surname, guardian_second_surname) = 0
    or (
      coalesce(btrim(guardian_first_name), '') <> ''
      and coalesce(btrim(guardian_first_surname), '') <> ''
      and guardian_full_name is not distinct from public.person_full_name(
        guardian_first_name, guardian_second_name, guardian_first_surname, guardian_second_surname
      )
    )
  );

comment on column public.consents.guardian_first_name is
  'The name of the guardian by parts since L71; null on the acceptances made before.';

alter table public.guardians
  add column first_name text,
  add column second_name text,
  add column first_surname text,
  add column second_surname text,
  add constraint guardians_name_parts check (
    num_nonnulls(first_name, second_name, first_surname, second_surname) = 0
    or (
      coalesce(btrim(first_name), '') <> ''
      and coalesce(btrim(first_surname), '') <> ''
      and full_name = public.person_full_name(first_name, second_name, first_surname, second_surname)
    )
  );

comment on column public.guardians.first_name is
  'The name by parts since L71; null on the rows saved before, which only have full_name.';

alter table public.personal_data
  add column emergency_first_name text,
  add column emergency_second_name text,
  add column emergency_first_surname text,
  add column emergency_second_surname text,
  add constraint personal_data_emergency_name_parts check (
    num_nonnulls(
      emergency_first_name, emergency_second_name, emergency_first_surname, emergency_second_surname
    ) = 0
    or (
      coalesce(btrim(emergency_first_name), '') <> ''
      and coalesce(btrim(emergency_first_surname), '') <> ''
      and emergency_name is not distinct from public.person_full_name(
        emergency_first_name, emergency_second_name, emergency_first_surname, emergency_second_surname
      )
    )
  );

-- ---------------------------------------------------------------------------
-- Address
-- ---------------------------------------------------------------------------

alter table public.personal_data
  add column address_road_type text,
  add column address_road_number text,
  add column address_road_suffix text,
  add column address_cross_number text,
  add column address_cross_suffix text,
  add column address_plate text,
  add column address_other text,
  add column address_place_type text,
  add column address_place_name text,
  add column address_tower text,
  add column address_floor text,
  add column address_unit text,
  add column address_detail text,
  add constraint personal_data_address_road_type check (
    address_road_type in (
      'calle', 'carrera', 'avenida', 'diagonal', 'transversal', 'avenida_calle', 'avenida_carrera',
      'circular', 'autopista', 'other'
    )
  ),
  add constraint personal_data_address_place_type check (
    address_place_type in ('house', 'complex', 'building')
  ),
  -- With nomenclature: road, crossing and plate. Without it ("other"): the address as written.
  add constraint personal_data_address_parts check (
    case
      when address_road_type is null then num_nonnulls(
        address_road_number, address_road_suffix, address_cross_number, address_cross_suffix, address_plate,
        address_other, address_place_type, address_place_name, address_tower, address_floor, address_unit,
        address_detail
      ) = 0
      when address_road_type = 'other' then
        coalesce(btrim(address_other), '') <> ''
        and num_nonnulls(address_road_number, address_cross_number, address_plate) = 0
      else
        address_other is null
        and num_nonnulls(address_road_number, address_cross_number, address_plate, address_place_type) = 4
    end
  );

comment on column public.personal_data.address is
  'The whole address on one line, built by the app from the address_* parts (L71). Rows saved '
  'before have only this column.';
comment on column public.personal_data.address_road_suffix is
  'Letter of the road with "Bis" and the quadrant when it has them: "A", "A Bis", "Sur".';
comment on column public.personal_data.address_plate is
  'Number after the hyphen: 30 in "Carrera 7A # 12B - 30".';
comment on column public.personal_data.address_other is
  'Address without nomenclature (vereda, manzana and casa, kilometer), as the person wrote it.';

notify pgrst, 'reload schema';
