-- "Prenivel" and Porras (owner, L65): gymnastics has a level below level 1, stored as
-- level 0, and Porras becomes an active discipline that trains as a single group.
--
-- ADR-0008  Porras is a discipline since day one; it becomes active with L65.
-- ADR-0009  Competitive has a level (Prenivel, 1 to 5) and recreational has none.
-- ADR-0010  Several groups may share a level: "Nivel 1" has Novato and Avanzado.
-- ADR-0016  RLS on every client-exposed table; schema only via migrations.

-- ---------------------------------------------------------------------------
-- Prenivel = level 0
-- ---------------------------------------------------------------------------

alter table public.enrollments
  drop constraint enrollments_level_rule,
  add constraint enrollments_level_rule check (
    (modality = 'competitive' and level is not null and level between 0 and 5)
    or (modality = 'recreational' and level is null)
  );
alter table public.packages
  drop constraint packages_level_rule,
  add constraint packages_level_rule check (
    (modality = 'competitive' and level is not null and level between 0 and 5)
    or (modality = 'recreational' and level is null)
  );
alter table public.groups
  drop constraint groups_level_rule,
  add constraint groups_level_rule check (
    (modality = 'competitive' and level is not null and level between 0 and 5)
    or (modality = 'recreational' and level is null)
  );
alter table public.enrollment_level_history
  drop constraint enrollment_level_history_level_rule,
  add constraint enrollment_level_history_level_rule check (
    (modality = 'competitive' and level is not null and level between 0 and 5)
    or (modality = 'recreational' and level is null)
  );

comment on type public.modality is
  'Training modality (ADR-0009): competitive (level 0 = Prenivel, 1-5) or recreational (no level).';
comment on column public.enrollments.level is
  'Competitive: 0 = Prenivel, 1-5. Recreational: null (ADR-0009).';

-- ---------------------------------------------------------------------------
-- Disciplines without levels: they are stored as recreational, and the app shows only
-- the name of the discipline.
-- ---------------------------------------------------------------------------

alter table public.disciplines add column has_levels boolean not null default true;
comment on column public.disciplines.has_levels is
  'False: the discipline has neither modality nor levels (Porras, L65); its rows are stored as recreational.';

update public.disciplines set active = true, has_levels = false where name = 'Porras';

comment on table public.disciplines is
  'Disciplines (ADR-0008): Gimnasia artística, with levels, and Porras, without them.';
comment on column public.disciplines.active is
  'Inactive disciplines stay in the catalog but are not offered.';

create function public.assert_discipline_modality(p_discipline_id uuid, p_modality public.modality)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_modality <> 'recreational'
     and exists (select 1 from public.disciplines d where d.id = p_discipline_id and not d.has_levels)
  then
    raise exception 'discipline % has no levels', p_discipline_id using errcode = '23514';
  end if;
end;
$$;

revoke all on function public.assert_discipline_modality(uuid, public.modality) from public, anon;
grant execute on function public.assert_discipline_modality(uuid, public.modality) to authenticated, service_role;

create function public.check_discipline_modality()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform public.assert_discipline_modality(new.discipline_id, new.modality);
  return new;
end;
$$;

revoke all on function public.check_discipline_modality() from public, anon, authenticated;

create trigger enrollments_check_discipline_modality
  before insert or update of discipline_id, modality on public.enrollments
  for each row execute function public.check_discipline_modality();
create trigger packages_check_discipline_modality
  before insert or update of discipline_id, modality on public.packages
  for each row execute function public.check_discipline_modality();
create trigger groups_check_discipline_modality
  before insert or update of discipline_id, modality on public.groups
  for each row execute function public.check_discipline_modality();

-- A scheduled change is checked when it is recorded: the daily job that applies it must
-- not fail later.
create function public.check_level_history_modality()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform public.assert_discipline_modality(
    (select e.discipline_id from public.enrollments e where e.id = new.enrollment_id),
    new.modality
  );
  return new;
end;
$$;

revoke all on function public.check_level_history_modality() from public, anon, authenticated;

create trigger enrollment_level_history_check_modality
  before insert or update of enrollment_id, modality on public.enrollment_level_history
  for each row execute function public.check_level_history_modality();

notify pgrst, 'reload schema';
