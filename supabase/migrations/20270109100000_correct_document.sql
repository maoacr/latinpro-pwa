-- The admin corrects the document of an athlete or a coach: its type, its number or both
-- (owner, L86).
--
-- ADR-0007  The number is also the password, and it lives in two places: public.profiles and
--           its hash in auth.users. Both are in this database, so one function writes them in
--           one transaction: a failure leaves the old number and the old password, never one
--           of each. Going through the Auth API would be two writes that can fail apart.
-- ADR-0036  Unique per type + number; only an athlete can have an RC (L83).

create extension if not exists pgcrypto with schema extensions;

-- delete_coach() already writes in auth. Checked here because a remote project could grant
-- less than the local one: better a migration that stops than a screen that fails.
do $$
begin
  if not (
    has_table_privilege('auth.users', 'select, update')
    and has_table_privilege('auth.sessions', 'select, delete')
  ) then
    raise exception 'correct_document needs to update auth.users and delete auth.sessions';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Lock of the login
-- ---------------------------------------------------------------------------

-- Attempts are never deleted (ADR-0007), but the ones made against a wrong number say nothing
-- about the person who now has the right one.
alter table public.login_attempts add column cleared_at timestamptz;
comment on column public.login_attempts.cleared_at is
  'When a failure stopped counting for the lockout because the document was corrected (L86). The attempt stays.';

-- ---------------------------------------------------------------------------
-- Guard
-- ---------------------------------------------------------------------------

-- The document leaves the columns an admin can change on her own through the API: changing the
-- number there would leave the old password. Only correct_document() does it.
create or replace function public.profiles_guard_protected_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;

  if new.id is distinct from old.id
     or new.created_at is distinct from old.created_at then
    raise exception 'profiles: id and created_at cannot be changed'
      using errcode = '42501';
  end if;

  if new.doc_type is distinct from old.doc_type
     or new.doc_number is distinct from old.doc_number then
    raise exception 'profiles: the document only changes with correct_document()'
      using errcode = '42501';
  end if;

  if (
       new.role is distinct from old.role
    or new.username is distinct from old.username
    or new.is_minor is distinct from old.is_minor
    or new.status is distinct from old.status
    or new.status_reason is distinct from old.status_reason
    or new.status_reason_kind is distinct from old.status_reason_kind
  ) and (
       not public.is_admin()
    or old.id = (select auth.uid())
  ) then
    raise exception 'profiles: only an admin can change role, username, minor flag or status of another account'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function public.profiles_guard_protected_columns() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Correct
-- ---------------------------------------------------------------------------

--   saved      also when the document already was this one: sending it twice changes nothing
--   not_found  no athlete or coach with this id
--   duplicate  another account has this type and number
--
-- With a new number the password follows it, her open sessions end and the failed attempts stop
-- counting. With only a new type, she keeps signing in as before.
--
-- No message or audit row has a number: it is the password.
create function public.correct_document(p_profile_id uuid, p_doc_type public.doc_type, p_doc_number text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.profiles;
  v_new_number boolean;
begin
  perform public.assert_admin('correct_document');
  -- The rule of the forms (identity-schema.ts).
  if p_doc_type is null or p_doc_number is null or p_doc_number !~ '^[0-9]{6,15}$' then
    raise exception 'correct_document: a type and a number of 6 to 15 digits are required' using errcode = '23514';
  end if;

  select p.* into v_old
  from public.profiles p
  where p.id = p_profile_id and p.role in ('athlete', 'coach')
  for update;
  if v_old.id is null then
    return jsonb_build_object('status', 'not_found');
  elsif p_doc_type = 'RC' and v_old.role <> 'athlete' then
    raise exception 'correct_document: only an athlete can have an RC' using errcode = '23514';
  elsif v_old.doc_type = p_doc_type and v_old.doc_number = p_doc_number then
    return jsonb_build_object('status', 'saved');
  end if;
  v_new_number := v_old.doc_number <> p_doc_number;

  begin
    update public.profiles p set doc_type = p_doc_type, doc_number = p_doc_number where p.id = p_profile_id;
  exception
    when unique_violation then
      return jsonb_build_object('status', 'duplicate');
  end;

  if v_new_number then
    -- The same hash Supabase Auth writes: bcrypt, cost 10.
    update auth.users u
    set encrypted_password = extensions.crypt(p_doc_number, extensions.gen_salt('bf', 10)), updated_at = now()
    where u.id = p_profile_id;
    if not found then
      raise exception 'correct_document: the account has no user' using errcode = 'P0002';
    end if;
    delete from auth.sessions s where s.user_id = p_profile_id;
    update public.login_attempts l
    set cleared_at = now()
    where l.username = v_old.username and not l.success and l.cleared_at is null;
  end if;

  insert into public.audit_log (actor_id, action, entity, entity_id, details)
  values ((select auth.uid()), v_old.role || '.document_corrected', 'profiles', p_profile_id::text, jsonb_build_object(
    'previous_type', v_old.doc_type, 'type', p_doc_type, 'number_changed', v_new_number
  ));
  return jsonb_build_object('status', 'saved');
end;
$$;

comment on function public.correct_document(uuid, public.doc_type, text) is
  'Admin: corrects the document of an athlete or a coach and, with it, her password (ADR-0007, L86).';
revoke all on function public.correct_document(uuid, public.doc_type, text) from public, anon;
grant execute on function public.correct_document(uuid, public.doc_type, text) to authenticated, service_role;

notify pgrst, 'reload schema';
