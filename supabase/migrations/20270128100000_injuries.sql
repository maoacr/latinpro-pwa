-- Injuries with a name and a date, apart from the medical conditions (owner, L104).
--
-- ADR-0022  Health is sensitive and optional: null is "not reported", never "she has none".
-- ADR-0036  The coach of an athlete and the admin read it; only she writes it.
--
-- The answers are columns of health_data, so its policies, its audit trigger and the deletion of
-- an account cover them as they are. The injuries are always read and saved whole, with the row.

alter table public.health_data
  add column injuries jsonb,
  add column medical_conditions text,
  add constraint health_data_medical_conditions check (btrim(medical_conditions) <> '');

comment on column public.health_data.injuries is
  'Injuries she has or had (L104), each one {"name", "date"}. Null is none reported. '
  'The date has what she remembers: "2024", "2024-03" or "2024-03-12".';
comment on column public.health_data.medical_conditions is
  'Medical conditions that are not an injury (L104). Null is none reported.';
comment on column public.health_data.conditions is
  'What she wrote before L104, when conditions and injuries were one open text. It is never asked '
  'again nor sorted for her: it stays until she moves it to its question or removes it.';

-- A trigger and not a constraint: the limits are today and her birth date. The message never has
-- what she wrote.
create function public.health_data_check_injuries()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_today constant text := (now() at time zone 'America/Bogota')::date::text;
  v_born text;
  v_injury jsonb;
  v_name text;
  v_date text;
  v_valid boolean := jsonb_typeof(new.injuries) = 'array';
begin
  if v_valid then
    v_valid := jsonb_array_length(new.injuries) between 1 and 20;
    select d.birth_date::text into v_born from public.personal_data d where d.profile_id = new.profile_id;
    for v_injury in select i.value from jsonb_array_elements(new.injuries) i loop
      v_name := btrim(v_injury ->> 'name');
      v_date := v_injury ->> 'date';
      v_valid := v_valid and coalesce(
        v_injury = jsonb_build_object('name', v_injury ->> 'name', 'date', v_date)
          and v_name <> ''
          and length(v_name) <= 120
          and v_date ~ '^(19|20)\d\d(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$'
          -- As far as she remembers: a year is compared with a year.
          and v_date <= left(v_today, length(v_date))
          and (v_born is null or v_date >= left(v_born, length(v_date))),
        false
      );
      if v_valid and length(v_date) = 10 then
        v_valid := right(v_date, 2)::integer
          <= extract(day from (left(v_date, 7) || '-01')::date + interval '1 month - 1 day');
      end if;
    end loop;
  end if;
  if not v_valid then
    raise exception 'health_data: an injury is not valid' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function public.health_data_check_injuries() from public, anon, authenticated;

-- Two triggers: "when" cannot name the old row on an insert. What does not change is not checked
-- again, because her birth date can be corrected later.
create trigger health_data_check_injuries_insert
  before insert on public.health_data
  for each row when (new.injuries is not null)
  execute function public.health_data_check_injuries();
create trigger health_data_check_injuries_update
  before update on public.health_data
  for each row when (new.injuries is not null and new.injuries is distinct from old.injuries)
  execute function public.health_data_check_injuries();

notify pgrst, 'reload schema';
