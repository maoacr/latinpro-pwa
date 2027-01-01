-- Another person becomes the main guardian of a minor after her first login (owner, L102).
--
-- ADR-0021  Who is the main guardian is who accepted the terms. So an admin only asks for the change,
--           and it happens when the new guardian accepts. What was accepted before never changes.
-- ADR-0022  An athlete has at most two guardians: the admin says who stays as the second one.
-- ADR-0035  Only an admin asks for it, because the athlete's account is shared with her family.
-- ADR-0039  The athlete gets a notice, without names.
-- ADR-0040  The new guardian answers again about her photos and videos.

alter type public.notice_kind add value 'main_guardian_requested';

-- ---------------------------------------------------------------------------
-- The change that was asked for
-- ---------------------------------------------------------------------------

create type public.guardian_change_status as enum ('pending', 'accepted', 'cancelled');

create table public.guardian_changes (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.profiles (id) on delete cascade,
  status public.guardian_change_status not null default 'pending',

  -- Who will be the main guardian: one that is registered, or somebody else.
  guardian_id uuid references public.guardians (id) on delete cascade,
  full_name text,
  first_name text,
  second_name text,
  first_surname text,
  second_surname text,
  relationship text,
  phone text,
  -- Who stays as the second one; null when nobody does.
  keep_id uuid references public.guardians (id) on delete cascade,

  requested_by uuid references public.profiles (id) on delete set null,
  requested_at timestamptz not null default now(),
  postponed_at timestamptz,
  closed_at timestamptz,

  constraint guardian_changes_closed check ((status = 'pending') = (closed_at is null)),
  constraint guardian_changes_person check (
    case
      when status <> 'pending' then
        num_nonnulls(guardian_id, full_name, first_name, second_name, first_surname, second_surname,
          relationship, phone, keep_id) = 0
      when guardian_id is null then
        num_nulls(nullif(btrim(full_name), ''), nullif(btrim(first_name), ''), nullif(btrim(first_surname), ''),
          nullif(btrim(relationship), ''), nullif(btrim(phone), '')) = 0
      else
        num_nonnulls(full_name, first_name, second_name, first_surname, second_surname, relationship, phone) = 0
        and keep_id is distinct from guardian_id
    end
  )
);

comment on table public.guardian_changes is
  'Changes of the main guardian that an admin asked for (ADR-0021). Nothing changes until the new guardian '
  'accepts the terms. A closed one keeps when and how it ended, and none of the data of that person.';
comment on column public.guardian_changes.postponed_at is
  'She left it for later: the app does not open on it again, and it waits in "Inicio" and "Mi cuenta".';

create unique index guardian_changes_one_pending_idx on public.guardian_changes (athlete_id) where status = 'pending';
create index guardian_changes_athlete_idx on public.guardian_changes (athlete_id, closed_at desc);
create index guardian_changes_guardian_idx on public.guardian_changes (guardian_id);
create index guardian_changes_keep_idx on public.guardian_changes (keep_id);
create index guardian_changes_requested_by_idx on public.guardian_changes (requested_by);

-- Only the functions below write it.
revoke all on table public.guardian_changes from public, anon, authenticated;
grant select on table public.guardian_changes to authenticated;
grant all on table public.guardian_changes to service_role;
alter table public.guardian_changes enable row level security;

create policy guardian_changes_select_own_or_admin
  on public.guardian_changes
  for select
  to authenticated
  using (
    (athlete_id = (select auth.uid()) and (select public.current_app_role()) is not null)
    or (select public.is_admin())
  );

-- Closes the pending change of an athlete. The person of a change that did not happen gave no
-- permission to keep her data, and the one of a change that did is in `guardians`.
create function public.close_guardian_change(p_athlete_id uuid, p_status public.guardian_change_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  update public.guardian_changes c
  set status = p_status, closed_at = now(), guardian_id = null, full_name = null, first_name = null,
    second_name = null, first_surname = null, second_surname = null, relationship = null, phone = null, keep_id = null
  where c.athlete_id = p_athlete_id and c.status = 'pending'
  returning c.id into v_id;
  -- There is nothing left to accept.
  delete from public.notices n
  where n.profile_id = p_athlete_id and n.kind = 'main_guardian_requested' and n.data ->> 'changeId' = v_id::text;
  if v_id is not null and p_status = 'cancelled' then
    insert into public.audit_log (actor_id, action, entity, entity_id, details)
    values ((select auth.uid()), 'guardian.change_cancelled', 'profiles', p_athlete_id::text, '{"primary": true}');
  end if;
end;
$$;

revoke all on function public.close_guardian_change(uuid, public.guardian_change_status) from public, anon, authenticated;

-- While a change waits, what it says about each guardian has to stay true: nobody is added, removed
-- or turned into another person, by any way. Their phones can change.
create function public.guardians_wait_for_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.guardians := case when tg_op = 'DELETE' then old else new end;
begin
  if tg_op = 'UPDATE' and (
    -- The main one can correct how her name is written when she accepts a new version of the terms.
    (old.is_primary and new.is_primary)
    or (old.full_name, old.relationship, old.is_primary) is not distinct from (new.full_name, new.relationship, new.is_primary)
  ) then
    return new;
  end if;
  if exists (
    select 1 from public.guardian_changes c
    -- Not when the whole account is being deleted.
    join public.profiles p on p.id = c.athlete_id
    where c.athlete_id = v_row.athlete_id and c.status = 'pending'
  ) then
    raise exception 'guardians: a change of the main guardian is waiting' using errcode = '55006';
  end if;
  return v_row;
end;
$$;

revoke all on function public.guardians_wait_for_change() from public, anon, authenticated;

create trigger guardians_wait_for_change
  before insert or update or delete on public.guardians
  for each row execute function public.guardians_wait_for_change();

-- An adult has no guardian, so there is nothing to change any more.
create function public.profiles_close_guardian_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.close_guardian_change(new.id, 'cancelled');
  return null;
end;
$$;

revoke all on function public.profiles_close_guardian_change() from public, anon, authenticated;

create trigger profiles_close_guardian_change
  after update of is_minor on public.profiles
  for each row when (old.is_minor and not new.is_minor)
  execute function public.profiles_close_guardian_change();

-- The guardians of an athlete are still the ones of the screen: [{id, updated_at}].
create function public.guardians_are(p_athlete_id uuid, p_seen jsonb)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (
    select array_agg((g.id, g.updated_at)::text order by g.id) from public.guardians g where g.athlete_id = p_athlete_id
  ) is not distinct from (
    select array_agg((s.id, s.updated_at)::text order by s.id)
    from jsonb_to_recordset(p_seen) s (id uuid, updated_at timestamptz)
  );
$$;

revoke all on function public.guardians_are(uuid, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- An admin asks for it, or takes it back
-- ---------------------------------------------------------------------------

-- `p_seen`: the guardians of the form. `p_values`: {guardian_id} or the names, relationship and phone of
-- somebody else, and keep_id.
--
--   saved      also when the same change is already waiting: sending it twice asks once
--   changed    the guardians are others, another change is waiting, or she cannot have one: she is an
--              adult, her account is not active, or she has not finished her first login, where whoever
--              accepts is already the main one
--   not_found  no athlete with this id
create function public.request_guardian_change(p_athlete_id uuid, p_seen jsonb, p_values jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_athlete public.profiles;
  v_given public.guardian_changes := jsonb_populate_record(null::public.guardian_changes, p_values);
  v_pending public.guardian_changes;
  v_id uuid;
begin
  if not public.is_admin() then
    raise exception 'request_guardian_change: only an admin' using errcode = '42501';
  end if;

  -- Same lock as save_athlete_contact: one change at a time for each athlete.
  select p.* into v_athlete from public.profiles p where p.id = p_athlete_id and p.role = 'athlete' for no key update;
  if not found then
    return 'not_found';
  end if;

  if v_given.guardian_id is null then
    v_given.full_name := public.person_full_name(
      v_given.first_name, v_given.second_name, v_given.first_surname, v_given.second_surname
    );
  end if;
  select c.* into v_pending from public.guardian_changes c where c.athlete_id = p_athlete_id and c.status = 'pending';
  if found then
    return case
      when (v_pending.guardian_id, v_pending.full_name, v_pending.relationship, v_pending.phone, v_pending.keep_id)
        is not distinct from (v_given.guardian_id, v_given.full_name, v_given.relationship, v_given.phone, v_given.keep_id)
      then 'saved' else 'changed'
    end;
  end if;

  if not v_athlete.is_minor or v_athlete.status <> 'active'
     or not public.guardians_are(p_athlete_id, p_seen)
     or not exists (select 1 from public.guardians g where g.athlete_id = p_athlete_id and g.is_primary)
     or not exists (
       select 1 from public.personal_data d
       where d.profile_id = p_athlete_id and d.completed_at is not null
         and d.birth_date > (public.bogota_date(now()) - interval '18 years')::date
     ) then
    return 'changed';
  end if;
  if exists (
    select 1 from unnest(array[v_given.guardian_id, v_given.keep_id]) x (id)
    where x.id is not null and not exists (
      select 1 from public.guardians g where g.id = x.id and g.athlete_id = p_athlete_id
    )
  ) or exists (
    select 1 from public.guardians g where g.id = v_given.guardian_id and g.is_primary
  ) then
    raise exception 'request_guardian_change: not one of the other guardians of this athlete' using errcode = '23514';
  end if;

  insert into public.guardian_changes (
    athlete_id, guardian_id, full_name, first_name, second_name, first_surname, second_surname, relationship, phone,
    keep_id, requested_by
  )
  values (
    p_athlete_id, v_given.guardian_id, v_given.full_name, v_given.first_name, v_given.second_name,
    v_given.first_surname, v_given.second_surname, v_given.relationship, v_given.phone, v_given.keep_id,
    (select auth.uid())
  )
  returning id into v_id;

  insert into public.audit_log (actor_id, action, entity, entity_id, details)
  values ((select auth.uid()), 'guardian.change_requested', 'profiles', p_athlete_id::text, '{"primary": true}');
  -- It waits as the others that may still be taken back (20270112100000).
  insert into public.notices (profile_id, kind, data, event_key, push_after)
  values (
    p_athlete_id, 'main_guardian_requested', jsonb_build_object('changeId', v_id),
    'main_guardian_requested:' || v_id, now() + public.notice_settle_time()
  );
  return 'saved';
end;
$$;

comment on function public.request_guardian_change(uuid, jsonb, jsonb) is
  'Admin: asks for another main guardian (ADR-0021, L102). The guardians change when that person accepts.';
revoke all on function public.request_guardian_change(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.request_guardian_change(uuid, jsonb, jsonb) to authenticated;

-- The status it has afterwards, which is `accepted` when the new guardian was faster; null when there is
-- no such change.
create function public.cancel_guardian_change(p_change_id uuid)
returns public.guardian_change_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_athlete_id uuid;
begin
  if not public.is_admin() then
    raise exception 'cancel_guardian_change: only an admin' using errcode = '42501';
  end if;
  select c.athlete_id into v_athlete_id from public.guardian_changes c where c.id = p_change_id;
  perform 1 from public.profiles p where p.id = v_athlete_id for no key update;
  if exists (select 1 from public.guardian_changes c where c.id = p_change_id and c.status = 'pending') then
    perform public.close_guardian_change(v_athlete_id, 'cancelled');
  end if;
  return (select c.status from public.guardian_changes c where c.id = p_change_id);
end;
$$;

comment on function public.cancel_guardian_change(uuid) is
  'Admin: takes back a change of the main guardian that nobody has accepted (ADR-0021, L102).';
revoke all on function public.cancel_guardian_change(uuid) from public, anon;
grant execute on function public.cancel_guardian_change(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Accepting: the parts that the terms and this change share
-- ---------------------------------------------------------------------------

-- The documents that are accepted now, or null when the screen `p_seen` showed something else.
create function public.documents_to_accept(p_profile_id uuid, p_is_minor boolean, p_seen jsonb)
returns uuid[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_documents uuid[];
begin
  select array_agg(d.id order by d.id) into v_documents
  from (
    select distinct on (l.kind) l.id
    from public.legal_documents l
    where l.kind in ('terms', 'data_policy') and l.published_at is not null and l.published_at <= now()
    order by l.kind, l.version desc
  ) d;
  if (p_seen ->> 'is_minor')::boolean is distinct from p_is_minor
     or v_documents is distinct from (
       select array_agg(s.id::uuid order by s.id::uuid) from jsonb_array_elements_text(p_seen -> 'documents') s (id)
     )
     or (p_is_minor and not public.guardians_are(p_profile_id, p_seen -> 'guardians')) then
    return null;
  end if;
  return v_documents;
end;
$$;

revoke all on function public.documents_to_accept(uuid, boolean, jsonb) from public, anon, authenticated;

-- The evidence of a guardian who accepts, and who she is. consents_before_insert refuses it without
-- her whole data and her declaration.
create function public.record_guardian_consent(
  p_profile_id uuid, p_documents uuid[], p_guardian jsonb, p_ip inet, p_user_agent text
)
returns public.guardians
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_given public.guardians := jsonb_populate_record(null::public.guardians, p_guardian);
begin
  v_given.full_name := public.person_full_name(
    v_given.first_name, v_given.second_name, v_given.first_surname, v_given.second_surname
  );
  insert into public.consents (
    profile_id, legal_document_id, ip, user_agent, guardian_full_name, guardian_first_name, guardian_second_name,
    guardian_first_surname, guardian_second_surname, guardian_doc_type, guardian_doc_number, guardian_relationship,
    declaration_accepted
  )
  select
    p_profile_id, d.id, p_ip, left(p_user_agent, 512), v_given.full_name, v_given.first_name, v_given.second_name,
    v_given.first_surname, v_given.second_surname, v_given.doc_type, v_given.doc_number, v_given.relationship,
    coalesce((p_guardian ->> 'declaration_accepted')::boolean, false)
  from unnest(p_documents) d (id);
  return v_given;
end;
$$;

revoke all on function public.record_guardian_consent(uuid, uuid[], jsonb, inet, text) from public, anon, authenticated;

-- Puts who accepted first, with what she wrote, and takes out the ones who leave. With a null id the
-- place is only left free, for somebody who is not registered yet.
create function public.settle_guardians(
  p_athlete_id uuid, p_main_id uuid, p_leaving uuid[], p_given public.guardians
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_another boolean := exists (
    select 1 from public.guardians g
    where g.athlete_id = p_athlete_id and g.is_primary and g.id is distinct from p_main_id
  );
begin
  delete from public.guardians g where g.athlete_id = p_athlete_id and g.id = any (p_leaving);
  if v_is_another then
    insert into public.audit_log (actor_id, action, entity, entity_id, details)
    values ((select auth.uid()), 'guardian.main_changed', 'profiles', p_athlete_id::text, '{"primary": true}');
  end if;
  update public.guardians g set is_primary = false
  where g.athlete_id = p_athlete_id and g.is_primary and g.id is distinct from p_main_id;
  update public.guardians g
  set is_primary = true, full_name = p_given.full_name, first_name = p_given.first_name,
    second_name = p_given.second_name, first_surname = p_given.first_surname, second_surname = p_given.second_surname,
    relationship = p_given.relationship, doc_type = p_given.doc_type, doc_number = p_given.doc_number
  where g.id = p_main_id and g.athlete_id = p_athlete_id;
end;
$$;

revoke all on function public.settle_guardians(uuid, uuid, uuid[], public.guardians) from public, anon, authenticated;

-- Same rules as in 20270125100000, now over the parts above.
create or replace function public.accept_terms(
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
  v_given public.guardians;
  v_guardian_id uuid := (p_guardian ->> 'guardian_id')::uuid;
  v_keep_id uuid := (p_guardian ->> 'keep_id')::uuid;
  v_registered uuid[];
  v_leaving uuid[] := '{}';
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
  v_documents := public.documents_to_accept(v_uid, v_is_minor, p_seen);
  if v_documents is null then
    return 'changed';
  end if;

  if not v_is_minor then
    insert into public.consents (profile_id, legal_document_id, ip, user_agent)
    select v_uid, d.id, p_ip, left(p_user_agent, 512) from unnest(v_documents) d (id);
    return 'accepted';
  end if;
  v_given := public.record_guardian_consent(v_uid, v_documents, p_guardian, p_ip, p_user_agent);

  select coalesce(array_agg(g.id), '{}'), min(g.id::text) filter (where g.is_primary)
  into v_registered, v_main_id
  from public.guardians g where g.athlete_id = v_uid;
  if v_guardian_id is not null and v_guardian_id <> all (v_registered) then
    raise exception 'accept_terms: not a guardian of this athlete' using errcode = '23514';
  end if;

  -- After the first login nobody takes the place of the main guardian by accepting a new version: an
  -- admin asks for that change, and accept_guardian_change() makes it.
  if v_main_id is distinct from v_guardian_id and exists (
    select 1 from public.personal_data d where d.profile_id = v_uid and d.completed_at is not null
  ) then
    return 'accepted';
  end if;

  if v_guardian_id is null and cardinality(v_registered) = 2 then
    if v_keep_id is null or v_keep_id <> all (v_registered) then
      raise exception 'accept_terms: which of the two registered guardians stays' using errcode = '23514';
    end if;
    v_leaving := array_remove(v_registered, v_keep_id);
  end if;

  -- Somebody who was not registered has no row yet: it needs her phone, which is the next step.
  perform public.settle_guardians(v_uid, v_guardian_id, v_leaving, v_given);
  return 'accepted';
end;
$$;

-- ---------------------------------------------------------------------------
-- The new guardian accepts, or leaves it for later
-- ---------------------------------------------------------------------------

-- `p_seen` and `p_guardian` are the ones of accept_terms(). Who she is and who stays come from the
-- change, and not from the call.
--
--   accepted   the guardians changed, now or the first time it was sent
--   changed    something on the screen is not so any more; nothing was recorded
--   cancelled  an admin took the change back; nothing was recorded
create function public.accept_guardian_change(
  p_change_id uuid,
  p_seen jsonb,
  p_guardian jsonb,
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
  v_change public.guardian_changes;
  v_is_minor boolean;
  v_documents uuid[];
  v_given public.guardians;
begin
  if public.current_app_role() is distinct from 'athlete'::public.app_role then
    raise exception 'accept_guardian_change: only an active athlete' using errcode = '42501';
  end if;

  select p.is_minor into v_is_minor from public.profiles p where p.id = v_uid for no key update;
  select c.* into v_change from public.guardian_changes c where c.id = p_change_id and c.athlete_id = v_uid;
  if v_change.status = 'accepted' then
    return 'accepted';
  elsif v_change.status is distinct from 'pending' then
    return 'cancelled';
  end if;
  v_documents := public.documents_to_accept(v_uid, v_is_minor, p_seen);
  if v_documents is null then
    return 'changed';
  end if;

  v_given := public.record_guardian_consent(v_uid, v_documents, p_guardian, p_ip, p_user_agent);
  -- From here on the guardians can change again.
  perform public.close_guardian_change(v_uid, 'accepted');

  perform public.settle_guardians(v_uid, v_change.guardian_id, (
    select array_agg(g.id) from public.guardians g
    where g.athlete_id = v_uid and g.id is distinct from v_change.guardian_id and g.id is distinct from v_change.keep_id
  ), v_given);
  if v_change.guardian_id is null then
    insert into public.guardians (
      athlete_id, is_primary, full_name, first_name, second_name, first_surname, second_surname, relationship,
      doc_type, doc_number, phone
    )
    values (
      v_uid, true, v_given.full_name, v_given.first_name, v_given.second_name, v_given.first_surname,
      v_given.second_surname, v_given.relationship, v_given.doc_type, v_given.doc_number, v_change.phone
    );
  end if;
  return 'accepted';
end;
$$;

comment on function public.accept_guardian_change(uuid, jsonb, jsonb, inet, text) is
  'The new main guardian accepts the current terms and data policy, and only then takes the place '
  '(ADR-0021, L102). The one before stays or leaves as the admin said.';
revoke all on function public.accept_guardian_change(uuid, jsonb, jsonb, inet, text) from public, anon;
grant execute on function public.accept_guardian_change(uuid, jsonb, jsonb, inet, text) to authenticated;

create function public.postpone_guardian_change(p_change_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.current_app_role() is distinct from 'athlete'::public.app_role then
    raise exception 'postpone_guardian_change: only an active athlete' using errcode = '42501';
  end if;
  update public.guardian_changes c set postponed_at = now()
  where c.id = p_change_id and c.athlete_id = (select auth.uid()) and c.status = 'pending';
end;
$$;

comment on function public.postpone_guardian_change(uuid) is
  '"Hacerlo después": the athlete goes on, and the change waits in "Inicio" and "Mi cuenta" (L102).';
revoke all on function public.postpone_guardian_change(uuid) from public, anon;
grant execute on function public.postpone_guardian_change(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Photos and videos
-- ---------------------------------------------------------------------------

-- Same as in 20270119110000, but for a minor only what was answered since her main guardian changed
-- counts. The answers of before stay, with their signatures.
create or replace function public.image_use_state(p_athlete_id uuid default null)
returns table (athlete_id uuid, authorized boolean, withdrawn boolean, answered_by text, postponed boolean, document_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select
    s.id,
    case
      when s.answer and s.who = 'academy' then null
      else s.answer
    end,
    s.answer is false and exists (
      select 1 from public.image_authorizations y where y.profile_id = s.id and y.authorized
    ),
    s.who,
    exists (
      select 1 from public.image_question_postponed l
      where l.profile_id = s.id and l.legal_document_id = s.document_id and l.postponed_at > s.since
    ),
    s.document_id
  from (
    select
      p.id,
      d.id as document_id,
      public.image_answered_by(p.is_minor, b.birth_date) as who,
      a.authorized as answer,
      g.since
    from public.profiles p
    cross join lateral (select public.current_image_document(p.is_minor) as id) d
    cross join lateral (
      select coalesce(max(c.closed_at), '-infinity') as since
      from public.guardian_changes c
      where c.athlete_id = p.id and c.status = 'accepted' and p.is_minor
    ) g
    left join public.personal_data b on b.profile_id = p.id
    left join lateral (
      select i.authorized
      from public.image_authorizations i
      where i.profile_id = p.id and i.legal_document_id = d.id and i.answered_at > g.since
      order by i.id desc
      limit 1
    ) a on true
    where d.id is not null
      and p.role = 'athlete'
      and (p_athlete_id is null or p.id = p_athlete_id)
      and (p.id = (select auth.uid()) or (select auth.uid()) is null or (select public.is_admin()))
  ) s;
$$;

notify pgrst, 'reload schema';
