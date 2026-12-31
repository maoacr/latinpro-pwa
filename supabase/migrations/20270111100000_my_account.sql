-- "Mi cuenta" of the three roles: each person keeps her own data up to date, only the data that
-- is hers to change, and every change says who made it and when (owner, L43 and L89).
--
-- ADR-0006, ADR-0007  Username and document stay managed by the academy.
-- ADR-0021  The guardian who accepted the terms is evidence: her name does not change here.
-- ADR-0022  What an athlete edits: birth date, contact, phone of the guardian, second guardian,
--           emergency contact and health.
-- ADR-0035  Each user updates only her own row, and the edits are audited.
--
-- The app writes these tables with the session of the person (RLS), so the rules are triggers:
-- they also hold for whoever calls the Data API without the app. As in the other guards, the
-- server (service role) and the functions of the database are not restricted.

-- ---------------------------------------------------------------------------
-- Names
-- ---------------------------------------------------------------------------

-- The academy registers the names (ADR-0036). A person only fills in the second name or surname
-- that is missing; an active admin corrects them, also her own.
create function public.profiles_guard_names()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('anon', 'authenticated') or public.is_admin() then
    return new;
  end if;
  if public.current_app_role() is null
     or new.first_name is distinct from old.first_name
     or new.first_surname is distinct from old.first_surname
     or (old.second_name is not null and new.second_name is distinct from old.second_name)
     or (old.second_surname is not null and new.second_surname is distinct from old.second_surname) then
    raise exception 'profiles: only an admin can change a name that is already registered'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.profiles_guard_names() from public, anon, authenticated;

create trigger profiles_guard_names
  before update on public.profiles
  for each row
  when (
    (old.first_name, old.second_name, old.first_surname, old.second_surname)
    is distinct from (new.first_name, new.second_name, new.first_surname, new.second_surname)
  )
  execute function public.profiles_guard_names();

-- ---------------------------------------------------------------------------
-- Personal data
-- ---------------------------------------------------------------------------

-- Coaches and admins only keep a phone (and their photo, through set_profile_photo): the rest is
-- the first-login form of the athletes. Once she completed it, she cannot reopen it: that would
-- also reopen the name of her guardian (below).
create function public.personal_data_guard_own()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_own_columns constant text[] := array['phone', 'photo_path', 'profile_id', 'created_at', 'updated_at'];
  v_old jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end;
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if public.current_app_role() is distinct from 'athlete'::public.app_role
     and jsonb_strip_nulls(to_jsonb(new) - v_own_columns) <> jsonb_strip_nulls(v_old - v_own_columns) then
    raise exception 'personal_data: only the phone of a coach or an admin is hers to change'
      using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and old.completed_at is not null and new.completed_at is distinct from old.completed_at then
    raise exception 'personal_data: the first-login form is already completed' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.personal_data_guard_own() from public, anon, authenticated;

create trigger personal_data_guard_own
  before insert or update on public.personal_data
  for each row execute function public.personal_data_guard_own();

-- Health data is only of the athletes (ADR-0022).
alter policy health_data_insert_own on public.health_data
  with check (profile_id = (select auth.uid()) and (select public.current_app_role()) = 'athlete');
alter policy health_data_update_own on public.health_data
  with check (profile_id = (select auth.uid()) and (select public.current_app_role()) = 'athlete');

-- ---------------------------------------------------------------------------
-- Guardians
-- ---------------------------------------------------------------------------

-- The main guardian is the person who accepted the terms for a minor (ADR-0021). After the first
-- login only her phone changes: another guardian would have to accept them first. The second
-- guardian is free to add, change and remove, but never takes the place of the main one.
create function public.guardians_guard_primary()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_row public.guardians := case when tg_op = 'DELETE' then old else new end;
begin
  if current_user in ('anon', 'authenticated')
     and exists (
       select 1 from public.personal_data d
       where d.profile_id = v_row.athlete_id and d.completed_at is not null
     )
     and (
       case tg_op
         when 'DELETE' then old.is_primary
         else (old.is_primary or new.is_primary)
           and to_jsonb(new) - array['phone', 'updated_at'] <> to_jsonb(old) - array['phone', 'updated_at']
       end
     ) then
    raise exception 'guardians: only the phone of the main guardian can change after the first login'
      using errcode = '42501';
  end if;
  return v_row;
end;
$$;

revoke all on function public.guardians_guard_primary() from public, anon, authenticated;

create trigger guardians_guard_primary
  before update or delete on public.guardians
  for each row execute function public.guardians_guard_primary();

-- ---------------------------------------------------------------------------
-- Photo
-- ---------------------------------------------------------------------------

-- Everybody changes her own photo now. An admin still sets the one of a coach (L66), and nobody
-- the one of an athlete but herself.
create or replace function public.set_profile_photo(p_profile_id uuid, p_path text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_role public.app_role := (select public.current_app_role());
  v_previous text;
begin
  if not coalesce(
    (v_role is not null and p_profile_id = v_uid)
    or (
      v_role = 'admin'
      and exists (select 1 from public.profiles p where p.id = p_profile_id and p.role = 'coach')
    ),
    false
  ) then
    raise exception 'set_profile_photo: not allowed' using errcode = '42501';
  end if;

  if p_path is not null and not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'profile-photos'
      and o.name = p_path
      and (storage.foldername(o.name))[1] = p_profile_id::text
  ) then
    raise exception 'set_profile_photo: photo file not found' using errcode = '23514';
  end if;

  insert into public.personal_data (profile_id) values (p_profile_id) on conflict (profile_id) do nothing;
  select d.photo_path into v_previous
  from public.personal_data d where d.profile_id = p_profile_id for update;
  if v_previous is not distinct from p_path then
    return;
  end if;

  update public.personal_data set photo_path = p_path where profile_id = p_profile_id;

  insert into public.audit_log (actor_id, action, entity, entity_id)
  values (
    v_uid,
    case when p_path is null then 'profile.photo_removed' else 'profile.photo_set' end,
    'profiles',
    p_profile_id::text
  );
end;
$$;

comment on function public.set_profile_photo(uuid, text) is
  'Links an uploaded photo to a profile, or removes it when the path is null (ADR-0014, ADR-0035). '
  'Everybody changes her own; an active admin also the one of a coach. Audited without the path.';

-- ---------------------------------------------------------------------------
-- Audit
-- ---------------------------------------------------------------------------

-- Fields that two versions of a row do not share. The parts of a name or an address count as one
-- field, and the columns that nobody edits do not count.
create function public.changed_fields(p_old jsonb, p_new jsonb)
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
        'id', 'profile_id', 'athlete_id', 'is_primary', 'photo_path', 'completed_at', 'created_at', 'updated_at'
      )
      and coalesce(p_old -> k.key, 'null') <> coalesce(p_new -> k.key, 'null')
  ) f;
$$;

revoke all on function public.changed_fields(jsonb, jsonb) from public, anon, authenticated;

-- One row per change, on the account it belongs to: who, when and which fields. Never the values:
-- the audit log is kept forever, and this is the health, the address and the family of a minor.
create function public.audit_personal_data()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end;
  v_new jsonb := case when tg_op = 'DELETE' then '{}'::jsonb else to_jsonb(new) end;
  v_row jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_owner uuid := coalesce(v_row ->> 'profile_id', v_row ->> 'athlete_id')::uuid;
  v_fields text[] := public.changed_fields(v_old, v_new);
begin
  -- Nothing to say when nothing changed, nor when the whole account is being deleted.
  if v_fields = '{}' or not exists (select 1 from public.profiles p where p.id = v_owner) then
    return null;
  end if;
  insert into public.audit_log (actor_id, action, entity, entity_id, details)
  values (
    (select auth.uid()),
    case
      when tg_table_name <> 'guardians' then tg_table_name || '.updated'
      when tg_op = 'INSERT' then 'guardian.added'
      when tg_op = 'DELETE' then 'guardian.removed'
      else 'guardian.updated'
    end,
    'profiles',
    v_owner::text,
    jsonb_build_object('fields', v_fields)
      || case when tg_table_name = 'guardians' then jsonb_build_object('primary', v_row -> 'is_primary') else '{}' end
  );
  return null;
end;
$$;

revoke all on function public.audit_personal_data() from public, anon, authenticated;

create trigger personal_data_audit after insert or update on public.personal_data
  for each row execute function public.audit_personal_data();
create trigger health_data_audit after insert or update on public.health_data
  for each row execute function public.audit_personal_data();
create trigger guardians_audit after insert or update or delete on public.guardians
  for each row execute function public.audit_personal_data();

-- Her own names. The changes an admin makes to somebody else are audited by the server, with the
-- old and the new names too (athlete.updated, coach.updated).
create function public.audit_own_names()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.audit_log (actor_id, action, entity, entity_id, details)
  select new.id, 'profile.names_updated', 'profiles', new.id::text, jsonb_build_object('old', n.old, 'new', n.new)
  from (
    select
      jsonb_build_object('first_name', old.first_name, 'second_name', old.second_name,
        'first_surname', old.first_surname, 'second_surname', old.second_surname) as old,
      jsonb_build_object('first_name', new.first_name, 'second_name', new.second_name,
        'first_surname', new.first_surname, 'second_surname', new.second_surname) as new
  ) n
  where new.id = (select auth.uid()) and n.old <> n.new;
  return null;
end;
$$;

revoke all on function public.audit_own_names() from public, anon, authenticated;

create trigger profiles_audit_own_names after update on public.profiles
  for each row execute function public.audit_own_names();

notify pgrst, 'reload schema';
