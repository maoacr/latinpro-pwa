-- Profile photos.
--
-- ADR-0014  Private Storage bucket; the database keeps only the path; short-lived links.
-- ADR-0022  The photo is optional and, for a minor, personal data: never public.
-- ADR-0035  Athletes change their own photo; every edit is audited.
--
-- personal_data.photo_path (20261228200000_onboarding.sql) already exists. This adds the
-- bucket, who reads its files, and set_profile_photo() as the only way to change the path:
--
-- - read: the owner (active account) and active admins. Coaches read their own only; no
--   ADR gives them the photos of their athletes.
-- - write: nobody with a client key. The server checks the real content of the file,
--   uploads it with the service role and links it here with the caller's own session, so
--   the database decides: an athlete for herself, an active admin for a coach.

insert into storage.buckets (id, name, public, allowed_mime_types, file_size_limit)
values ('profile-photos', 'profile-photos', false, array['image/webp', 'image/jpeg'], 524288)
on conflict (id) do update
  set public = false, allowed_mime_types = excluded.allowed_mime_types,
      file_size_limit = excluded.file_size_limit;

create policy profile_photos_select_own_or_admin
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'profile-photos'
    and (
      (
        (storage.foldername(name))[1] = (select auth.uid())::text
        and (select public.current_app_role()) is not null
      )
      or (select public.is_admin())
    )
  );

-- {profile_id}/{random uuid}.webp|jpg: always in the folder of its owner.
alter table public.personal_data
  add constraint personal_data_photo_path check (
    photo_path is null
    or photo_path ~ ('^' || profile_id::text || '/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(webp|jpg)$')
  );

comment on column public.personal_data.photo_path is
  'Object name in the private Storage bucket profile-photos: {profile_id}/{uuid}.webp|jpg '
  '(ADR-0014); never public. Changes only through set_profile_photo().';

-- Clients write the rest of their row directly (RLS), but not the photo.
create function public.personal_data_guard_photo()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated')
     and new.photo_path is distinct from (case when tg_op = 'UPDATE' then old.photo_path end) then
    raise exception 'personal_data: photo_path changes only through set_profile_photo' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.personal_data_guard_photo() from public, anon, authenticated;

create trigger personal_data_guard_photo
  before insert or update on public.personal_data
  for each row execute function public.personal_data_guard_photo();

create function public.set_profile_photo(p_profile_id uuid, p_path text default null)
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
    (v_role = 'athlete' and p_profile_id = v_uid)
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
  'An athlete changes her own; an active admin changes the photo of a coach. Audited without the path.';

revoke all on function public.set_profile_photo(uuid, text) from public, anon;
grant execute on function public.set_profile_photo(uuid, text) to authenticated;

notify pgrst, 'reload schema';
