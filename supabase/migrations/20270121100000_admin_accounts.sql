-- The accounts of the admins, and opening an account that failed attempts locked (ADR-0036, L97).
--
-- ADR-0007  An account locks with failures of its username, a network with failures of its IP.
--           An admin opens the first; the second protects everyone and only opens on its own.
-- ADR-0015  An admin changes the accounts of others, never the protected columns of her own.
-- ADR-0036  Every change of status has a reason of the same list (L56) and is audited.

-- ---------------------------------------------------------------------------
-- There is always an active admin
-- ---------------------------------------------------------------------------

-- One change of the admins at a time: two of them letting each other go at once would leave the
-- academy without anyone who can create or bring back an account.
create function public.lock_admins()
returns void
language sql
set search_path = ''
as $$
  select pg_advisory_xact_lock(hashtext('admins'));
$$;

revoke all on function public.lock_admins() from public, anon, authenticated;

-- The last word, whoever writes: also the service role and the SQL editor. Deleting a user of
-- Auth is not stopped here: the app never does it, and without any admin the first one can be
-- created again (scripts/bootstrap-admin.ts).
create function public.profiles_keep_an_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.lock_admins();
  if not exists (
    select 1 from public.profiles p where p.role = 'admin' and p.status = 'active' and p.id <> old.id
  ) then
    raise exception 'profiles: the academy needs an active admin' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function public.profiles_keep_an_admin() from public, anon, authenticated;

create trigger profiles_keep_an_admin
  before update of role, status on public.profiles
  for each row
  when (old.role = 'admin' and old.status = 'active' and (new.role <> 'admin' or new.status <> 'active'))
  execute function public.profiles_keep_an_admin();

-- Through the API an admin is only let go or brought back with the functions below, which ask for
-- a reason, end the sessions and audit it; and nobody becomes an admin by changing a role.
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

  if (old.role = 'admin' or new.role = 'admin') and (
       new.role is distinct from old.role
    or new.status is distinct from old.status
    or new.status_reason is distinct from old.status_reason
    or new.status_reason_kind is distinct from old.status_reason_kind
  ) then
    raise exception 'profiles: an admin only changes with retire_admin() and reactivate_admin()'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function public.profiles_guard_protected_columns() from public, anon, authenticated;

-- Nobody deletes an admin through the API, and an account is only created as one by the server.
drop policy profiles_delete_admin on public.profiles;
create policy profiles_delete_admin
  on public.profiles
  for delete
  to authenticated
  using ((select public.is_admin()) and role <> 'admin');

drop policy profiles_insert_admin on public.profiles;
create policy profiles_insert_admin
  on public.profiles
  for insert
  to authenticated
  with check ((select public.is_admin()) and role <> 'admin');

-- ---------------------------------------------------------------------------
-- Dar de baja and reactivar
-- ---------------------------------------------------------------------------

--   saved | not_found | conflict (already out) | self
-- She loses the access at once: is_admin() asks for an active account in every query, and her
-- sessions and devices go here (the devices with profiles_drop_devices).
create function public.retire_admin(
  p_admin_id uuid, p_reason_kind public.status_reason_kind, p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := case when p_reason_kind = 'other' then nullif(btrim(p_reason), '') end;
  v_status public.account_status;
begin
  -- First the lock: whoever waited for another change is checked after it.
  perform public.lock_admins();
  perform public.assert_admin('retire_admin');
  if p_reason_kind is null or (p_reason_kind = 'other' and v_reason is null) or char_length(v_reason) > 300 then
    raise exception 'retire_admin: a reason of up to 300 characters is required' using errcode = '23514';
  elsif p_admin_id = (select auth.uid()) then
    return jsonb_build_object('status', 'self');
  end if;

  select p.status into v_status
  from public.profiles p
  where p.id = p_admin_id and p.role = 'admin'
  for update;
  if v_status is null then
    return jsonb_build_object('status', 'not_found');
  elsif v_status = 'retired' then
    return jsonb_build_object('status', 'conflict');
  end if;

  update public.profiles p
  set status = 'retired', status_reason_kind = p_reason_kind, status_reason = v_reason
  where p.id = p_admin_id;
  delete from auth.sessions s where s.user_id = p_admin_id;

  insert into public.audit_log (actor_id, action, entity, entity_id, details)
  values ((select auth.uid()), 'admin.retired', 'profiles', p_admin_id::text, jsonb_build_object(
    'previous_status', v_status, 'reason_kind', p_reason_kind, 'reason', v_reason
  ));
  return jsonb_build_object('status', 'saved');
end;
$$;

comment on function public.retire_admin(uuid, public.status_reason_kind, text) is
  'Admin: "Dar de baja" another admin, with a reason (ADR-0036, L97). Nobody lets herself go, so an active '
  'admin always stays. What she did stays, and reactivate_admin() brings her back.';
revoke all on function public.retire_admin(uuid, public.status_reason_kind, text) from public, anon;
grant execute on function public.retire_admin(uuid, public.status_reason_kind, text) to authenticated, service_role;

-- She signs in again with the same username and password.
--   saved | not_found | conflict (already active)
create function public.reactivate_admin(p_admin_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.profiles;
begin
  perform public.lock_admins();
  perform public.assert_admin('reactivate_admin');
  select p.* into v_old from public.profiles p where p.id = p_admin_id and p.role = 'admin' for update;
  if v_old.id is null then
    return jsonb_build_object('status', 'not_found');
  elsif v_old.status = 'active' then
    return jsonb_build_object('status', 'conflict');
  end if;

  update public.profiles p
  set status = 'active', status_reason_kind = null, status_reason = null
  where p.id = p_admin_id;
  insert into public.audit_log (actor_id, action, entity, entity_id, details)
  values ((select auth.uid()), 'admin.reactivated', 'profiles', p_admin_id::text, jsonb_build_object(
    'previous_status', v_old.status, 'previous_reason_kind', v_old.status_reason_kind,
    'previous_reason', v_old.status_reason
  ));
  return jsonb_build_object('status', 'saved');
end;
$$;

comment on function public.reactivate_admin(uuid) is 'Admin: gives an admin her access back (ADR-0036, L97).';
revoke all on function public.reactivate_admin(uuid) from public, anon;
grant execute on function public.reactivate_admin(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Correct the document of another admin
-- ---------------------------------------------------------------------------

-- The function of L86, now also for an admin; her own is still corrected by another one
-- (ADR-0015), because it is the password she is signed in with.
create or replace function public.correct_document(p_profile_id uuid, p_doc_type public.doc_type, p_doc_number text)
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
  where p.id = p_profile_id and p.id <> (select auth.uid())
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
  'Admin: corrects the document of an athlete, a coach or another admin and, with it, the password (ADR-0007, L86, L97).';
revoke all on function public.correct_document(uuid, public.doc_type, text) from public, anon;
grant execute on function public.correct_document(uuid, public.doc_type, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Locks of the login
-- ---------------------------------------------------------------------------

comment on column public.login_attempts.cleared_at is
  'When a failure stopped counting for the lock of the account: its document was corrected (L86) or an admin '
  'unlocked it (L97). The attempt stays, and still counts for the lock of its network.';

-- The rule the login applies (evaluateLockout in lib/auth/lockout.ts), to show it to the admin:
-- as many failures inside the window as the limit, and until the limit-th most recent leaves it.
-- Trying while it is locked counts as a failure too, so it can last longer. The defaults are the
-- ones of lockout-config.ts.
create function public.locked_usernames()
returns table (username text, failures integer, locked_until timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  with config as (
    select public.reminder_setting('lockout_user_max', 5) as max_failures,
           make_interval(mins => public.reminder_setting('lockout_window_minutes', 15)) as span
  ),
  recent as (
    select l.username, l.at, l.success,
           max(l.at) filter (where l.success) over (partition by l.username) as entered_at
    from public.login_attempts l, config c
    where l.at > now() - c.span and l.cleared_at is null
  ),
  failed as (
    select r.username, r.at,
           row_number() over (partition by r.username order by r.at desc) as position,
           count(*) over (partition by r.username) as total
    from recent r
    where not r.success and (r.entered_at is null or r.at > r.entered_at)
  )
  select f.username, f.total::integer, f.at + c.span
  from failed f, config c
  where f.position = c.max_failures;
$$;

revoke all on function public.locked_usernames() from public, anon, authenticated;

create function public.locked_networks()
returns table (ip inet, locked_until timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  with config as (
    select public.reminder_setting('lockout_ip_max', 30) as max_failures,
           make_interval(mins => public.reminder_setting('lockout_window_minutes', 15)) as span
  ),
  failed as (
    select l.ip, l.at, row_number() over (partition by l.ip order by l.at desc) as position
    from public.login_attempts l, config c
    where l.at > now() - c.span and not l.success and l.ip is not null
  )
  select f.ip, f.at + c.span
  from failed f, config c
  where f.position = c.max_failures;
$$;

revoke all on function public.locked_networks() from public, anon, authenticated;

-- What keeps one person from signing in: {"account": {failures, until}, "network": {until}}, each
-- null when it does not. The network is one she tried from; its address is not told.
create function public.account_lock(p_profile_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_username text;
begin
  perform public.assert_admin('account_lock');
  select p.username into v_username from public.profiles p where p.id = p_profile_id;
  return jsonb_build_object(
    'account', (
      select jsonb_build_object('failures', u.failures, 'until', u.locked_until)
      from public.locked_usernames() u
      where u.username = v_username
    ),
    'network', (
      select jsonb_build_object('until', max(n.locked_until))
      from public.locked_networks() n
      where exists (
        select 1
        from public.login_attempts l
        where l.username = v_username and l.ip = n.ip and not l.success
          and l.at > now() - make_interval(mins => public.reminder_setting('lockout_window_minutes', 15))
      )
      having count(*) > 0
    )
  );
end;
$$;

comment on function public.account_lock(uuid) is
  'Admin: whether failed attempts lock this account, or the network it was tried from, and until when (ADR-0007, L97).';
revoke all on function public.account_lock(uuid) from public, anon;
grant execute on function public.account_lock(uuid) to authenticated, service_role;

-- Every active account that is locked now, and how many networks are. Names that nobody has are
-- left out: there is no account to open.
create function public.locked_accounts()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin('locked_accounts');
  return jsonb_build_object(
    'accounts', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'role', p.role, 'name', public.profile_short_name(p.id),
        'failures', u.failures, 'until', u.locked_until
      ) order by u.locked_until desc, p.id), '[]')
      from public.locked_usernames() u
      join public.profiles p on p.username = u.username and p.status = 'active'
    ),
    'networks', (
      select jsonb_build_object('count', count(*), 'until', max(n.locked_until)) from public.locked_networks() n
    )
  );
end;
$$;

comment on function public.locked_accounts() is
  'Admin: the accounts that failed attempts lock now, and how many networks (ADR-0007, ADR-0036, L97).';
revoke all on function public.locked_accounts() from public, anon;
grant execute on function public.locked_accounts() to authenticated, service_role;

-- The failures stop counting for the account, marked and not deleted. The network keeps them.
--   saved | not_found | open (it was not locked: nothing changes)
create function public.unlock_account(p_profile_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles;
  v_failures integer;
begin
  perform public.assert_admin('unlock_account');
  select p.* into v_profile from public.profiles p where p.id = p_profile_id for update;
  if v_profile.id is null then
    return jsonb_build_object('status', 'not_found');
  end if;
  select u.failures into v_failures from public.locked_usernames() u where u.username = v_profile.username;
  if v_failures is null then
    return jsonb_build_object('status', 'open');
  end if;

  update public.login_attempts l
  set cleared_at = now()
  where l.username = v_profile.username and not l.success and l.cleared_at is null;
  insert into public.audit_log (actor_id, action, entity, entity_id, details)
  values ((select auth.uid()), v_profile.role || '.unlocked', 'profiles', p_profile_id::text,
    jsonb_build_object('failed_attempts', v_failures));
  return jsonb_build_object('status', 'saved');
end;
$$;

comment on function public.unlock_account(uuid) is
  'Admin: opens an account that failed attempts locked, without touching the lock of a network (ADR-0007, ADR-0036, L97).';
revoke all on function public.unlock_account(uuid) from public, anon;
grant execute on function public.unlock_account(uuid) to authenticated, service_role;

notify pgrst, 'reload schema';
