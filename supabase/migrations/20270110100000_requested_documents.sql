-- Documents that the academy requests ("Documentos", owner L39, L45, L87, L88).
--
-- ADR-0033  The admin keeps two lists, what is asked of the athletes and what is asked of the
--           coaches. Each person uploads one file for each requested document, sees which ones
--           are still pending, and nobody uploads anything outside the list. Every change is
--           audited.
-- ADR-0014  Private Storage; the database keeps only the metadata; the server checks the real
--           content and makes the file lighter. The ones of an athlete are deleted at once when
--           she is "Retirada", and kept while she is "Inactiva".
-- ADR-0036  The coach of an athlete reads hers, with the same scope as her health data. The ones
--           of a coach are only for her and the admins, and stay when she is taken out.
--
-- A file goes through two private buckets. The browser leaves it in document-inbox, where
-- nobody can read it; the server checks it, makes it lighter and keeps it in documents, where
-- no client key writes. A file of documents opens only through its row in public.documents,
-- so the rule of who reads is in one place.

-- ---------------------------------------------------------------------------
-- What the academy requests
-- ---------------------------------------------------------------------------

create table public.requested_documents (
  id uuid primary key default gen_random_uuid(),
  audience public.app_role not null,
  name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),

  constraint requested_documents_audience check (audience in ('athlete', 'coach')),
  constraint requested_documents_name check (name = btrim(name) and char_length(name) between 1 and 80)
);

-- "Certificado médico" and "certificado médico" are the same document of a list.
create unique index requested_documents_name_unique on public.requested_documents (audience, lower(name));

comment on table public.requested_documents is
  'What the academy asks of each athlete, or of each coach (ADR-0033). One that is no longer asked is '
  'switched off and never deleted: the files already delivered keep their name. Changes only through '
  'save_requested_document and set_requested_document_active.';

alter table public.requested_documents enable row level security;
revoke all on public.requested_documents from anon, authenticated;
grant select on public.requested_documents to authenticated;
grant all on public.requested_documents to service_role;

-- The names are not personal data. Without an active account there is no role.
create policy requested_documents_select
  on public.requested_documents
  for select
  to authenticated
  using ((select public.current_app_role()) is not null);

-- ---------------------------------------------------------------------------
-- What each person delivered
-- ---------------------------------------------------------------------------

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  request_id uuid not null references public.requested_documents (id) on delete restrict,
  path text not null,
  mime_type text not null,
  size_bytes bigint not null,
  checksum text,
  uploaded_by uuid references public.profiles (id) on delete set null,
  uploaded_at timestamptz not null default now(),

  -- Never two files for the same document of the same person (owner, L88).
  constraint documents_one_per_request unique (owner_id, request_id),
  -- {owner_id}/{random uuid}.pdf|webp|jpg: always in the folder of its owner.
  constraint documents_path check (
    path ~ ('^' || owner_id::text || '/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(pdf|webp|jpg)$')
  ),
  constraint documents_path_unique unique (path),
  constraint documents_mime_type check (mime_type in ('application/pdf', 'image/webp', 'image/jpeg')),
  constraint documents_size check (size_bytes > 0)
);

create index documents_request on public.documents (request_id);
create index documents_uploaded_at on public.documents (uploaded_at desc);

comment on table public.documents is
  'The file that a person delivered for a requested document (ADR-0033). Only metadata: the file is in '
  'the private bucket documents. Readable by its owner, admins and, for an athlete, the coach of the '
  'group she is in today. Changes only through save_document, delete_document, delete_documents_of and '
  'delete_all_documents, or when an athlete is retired.';
comment on column public.documents.uploaded_by is
  'Who uploaded the file of today: its owner or an admin; null when that account no longer exists.';

alter table public.documents enable row level security;
revoke all on public.documents from anon, authenticated;
grant select on public.documents to authenticated;
grant all on public.documents to service_role;

create policy documents_select
  on public.documents
  for select
  to authenticated
  using (
    (owner_id = (select auth.uid()) and (select public.current_app_role()) in ('athlete', 'coach'))
    or (select public.is_admin())
    or public.coach_teaches_athlete(owner_id)
  );

-- ---------------------------------------------------------------------------
-- Buckets
-- ---------------------------------------------------------------------------

-- file_size_limit = 10 MB is a hard ceiling (ADR-0037 L57), as in receipts: raising the
-- setting document_max_bytes above it requires raising both buckets too.
insert into storage.buckets (id, name, public, allowed_mime_types, file_size_limit)
values
  ('document-inbox', 'document-inbox', false, array['application/pdf', 'image/webp', 'image/jpeg'], 10485760),
  ('documents', 'documents', false, array['application/pdf', 'image/webp', 'image/jpeg'], 10485760)
on conflict (id) do update
  set public = false, allowed_mime_types = excluded.allowed_mime_types,
      file_size_limit = excluded.file_size_limit;

-- An athlete or a coach leaves files for herself and an admin for anybody. Nobody reads, changes or
-- deletes there with a client key.
create policy document_inbox_insert
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'document-inbox'
    and (
      (
        (storage.foldername(name))[1] = (select auth.uid())::text
        and (select public.current_app_role()) in ('athlete', 'coach')
      )
      or (select public.is_admin())
    )
  );

-- The subquery runs with the rights of who asks: only the rows she may read.
create policy documents_select_with_their_row
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'documents'
    and exists (select 1 from public.documents d where d.path = objects.name)
  );

-- ---------------------------------------------------------------------------
-- Changes of the lists
-- ---------------------------------------------------------------------------

create function public.audit_documents(p_action text, p_entity text, p_entity_id uuid, p_details jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_log (actor_id, action, entity, entity_id, details)
  values ((select auth.uid()), p_action, p_entity, p_entity_id::text, p_details);
$$;
revoke all on function public.audit_documents(text, text, uuid, jsonb) from public, anon, authenticated;

-- Adds a document to a list (p_id null) or corrects its name.
--   saved | not_found
--   exists  that list already has one with that name, with whether it is asked today
create function public.save_requested_document(p_id uuid, p_audience public.app_role, p_name text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(regexp_replace(p_name, '\s+', ' ', 'g'));
  v_old public.requested_documents;
  v_same public.requested_documents;
  v_id uuid;
begin
  perform public.assert_admin('save_requested_document');
  -- One change of the lists at a time, so two equal names cannot both be the first.
  perform pg_advisory_xact_lock(hashtext('requested_documents'));
  if p_id is not null then
    select r.* into v_old from public.requested_documents r where r.id = p_id;
    if v_old.id is null then
      return jsonb_build_object('status', 'not_found');
    end if;
  end if;

  select r.* into v_same from public.requested_documents r
  where r.audience = coalesce(v_old.audience, p_audience) and lower(r.name) = lower(v_name)
    and r.id is distinct from p_id;
  if v_same.id is not null then
    return jsonb_build_object('status', 'exists', 'active', v_same.active);
  end if;

  if p_id is null then
    insert into public.requested_documents (audience, name) values (p_audience, v_name) returning id into v_id;
    perform public.audit_documents(
      'requested_document.created', 'requested_documents', v_id,
      jsonb_build_object('name', v_name, 'audience', p_audience)
    );
  elsif v_old.name <> v_name then
    update public.requested_documents r set name = v_name where r.id = p_id;
    perform public.audit_documents(
      'requested_document.renamed', 'requested_documents', p_id,
      jsonb_build_object('name', v_name, 'previous', v_old.name)
    );
  end if;
  return jsonb_build_object('status', 'saved');
end;
$$;

comment on function public.save_requested_document(uuid, public.app_role, text) is
  'Admin: adds a document to what is asked of the athletes or of the coaches, or corrects its name '
  '(ADR-0033). Audited.';

-- Stops asking for a document, or asks for it again. What was delivered stays. False when it
-- does not exist.
create function public.set_requested_document_active(p_id uuid, p_active boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.requested_documents;
begin
  perform public.assert_admin('set_requested_document_active');
  select r.* into v_old from public.requested_documents r where r.id = p_id for update;
  if v_old.id is null then
    return false;
  end if;
  if v_old.active is distinct from p_active then
    update public.requested_documents r set active = p_active where r.id = p_id;
    perform public.audit_documents(
      case when p_active then 'requested_document.activated' else 'requested_document.deactivated' end,
      'requested_documents', p_id, jsonb_build_object('name', v_old.name, 'audience', v_old.audience)
    );
  end if;
  return true;
end;
$$;

comment on function public.set_requested_document_active(uuid, boolean) is
  'Admin: stops asking for a document or asks for it again; the delivered files stay (ADR-0033). Audited.';

-- A list with its progress: how many of the active people delivered each one, and how many files
-- there are in all. With the rights of who asks, so only an admin counts everybody.
create function public.list_requested_documents(p_audience public.app_role)
returns table (id uuid, name text, active boolean, delivered integer, people integer, files integer)
language sql
stable
set search_path = ''
as $$
  select r.id, r.name, r.active,
         (count(d.id) filter (where p.status = 'active'))::integer,
         (select count(*) from public.profiles a where a.role = p_audience and a.status = 'active')::integer,
         count(d.id)::integer
  from public.requested_documents r
  left join public.documents d on d.request_id = r.id
  left join public.profiles p on p.id = d.owner_id
  where r.audience = p_audience
  group by r.id
  order by r.active desc, lower(r.name);
$$;

-- ---------------------------------------------------------------------------
-- Changes of the files
-- ---------------------------------------------------------------------------

-- An athlete or a coach changes her own documents, and an active admin those of anybody.
create function public.manages_documents_of(p_owner_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    public.is_admin()
    or (public.current_app_role() in ('athlete', 'coach') and p_owner_id = (select auth.uid())),
    false
  );
$$;
revoke all on function public.manages_documents_of(uuid) from public, anon, authenticated;

-- Keeps a file that the server already checked and left in documents/{owner_id}/.
--   saved          with "replaced", the path of the file that is no longer used, if any
--   exists         that document already has a file and p_replace is false: nothing changes
--   not_requested  the academy does not ask it of her, or no longer
--   not_found      there is no such athlete or coach, or she is out and delivers nothing
create function public.save_document(
  p_owner_id uuid,
  p_request_id uuid,
  p_path text,
  p_replace boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_role public.app_role;
  v_request public.requested_documents;
  v_file jsonb;
  v_size bigint;
  v_max bigint;
  v_previous public.documents;
begin
  if not public.manages_documents_of(p_owner_id) then
    raise exception 'save_document: not allowed' using errcode = '42501';
  end if;

  -- The lock makes a retirement at the same moment wait, and then delete this one too.
  select p.role into v_role from public.profiles p
  where p.id = p_owner_id and p.role in ('athlete', 'coach') and p.status <> 'retired'
  for share;
  if v_role is null then
    return jsonb_build_object('status', 'not_found');
  end if;
  select r.* into v_request from public.requested_documents r
  where r.id = p_request_id and r.audience = v_role and r.active
  for share;
  if v_request.id is null then
    return jsonb_build_object('status', 'not_requested');
  end if;

  select o.metadata into v_file
  from storage.objects o where o.bucket_id = 'documents' and o.name = p_path;
  v_size := (v_file ->> 'size')::bigint;
  if v_size is null or split_part(p_path, '/', 1) <> p_owner_id::text then
    raise exception 'save_document: document file not found' using errcode = '23514';
  end if;
  select (s.value)::bigint into v_max from public.settings s where s.key = 'document_max_bytes';
  if v_size > coalesce(v_max, 10485760) then
    raise exception 'save_document: the document is larger than the maximum' using errcode = '23514';
  end if;

  -- One upload of a person at a time, so two of the same document cannot both be the first.
  perform pg_advisory_xact_lock(hashtext('documents'), hashtext(p_owner_id::text));
  select d.* into v_previous
  from public.documents d where d.owner_id = p_owner_id and d.request_id = p_request_id;

  if v_previous.id is null then
    insert into public.documents (owner_id, request_id, path, mime_type, size_bytes, checksum, uploaded_by)
    values (p_owner_id, p_request_id, p_path, v_file ->> 'mimetype', v_size, v_file ->> 'eTag', v_uid);
  elsif not coalesce(p_replace, false) then
    return jsonb_build_object('status', 'exists');
  else
    update public.documents d
    set path = p_path, mime_type = v_file ->> 'mimetype', size_bytes = v_size,
        checksum = v_file ->> 'eTag', uploaded_by = v_uid, uploaded_at = now()
    where d.id = v_previous.id;
  end if;

  perform public.audit_documents(
    case when v_previous.id is null then 'document.uploaded' else 'document.replaced' end,
    'documents', p_owner_id,
    jsonb_build_object('name', v_request.name, 'size_bytes', v_size)
  );
  return jsonb_build_object('status', 'saved', 'replaced', v_previous.path);
end;
$$;

comment on function public.save_document(uuid, uuid, text, boolean) is
  'Links a checked file to a requested document of an athlete or a coach, or replaces the one it has when '
  'p_replace is true (ADR-0033). Herself or an active admin. Audited.';

-- Deletes one. Answers the path of its file, or null when it is not there any more.
create function public.delete_document(p_document_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_document public.documents;
begin
  select d.* into v_document from public.documents d where d.id = p_document_id for update;
  -- The same answer for one that does not exist and for one of somebody else.
  if v_document.id is null or not public.manages_documents_of(v_document.owner_id) then
    return null;
  end if;
  delete from public.documents d where d.id = v_document.id;
  perform public.audit_documents(
    'document.deleted', 'documents', v_document.owner_id,
    (select jsonb_build_object('name', r.name) from public.requested_documents r where r.id = v_document.request_id)
  );
  return v_document.path;
end;
$$;

comment on function public.delete_document(uuid) is
  'Deletes one document: its owner her own, an active admin any (ADR-0033). Audited.';

-- Deletes all of one person. Answers the paths of the files.
create function public.delete_documents_of(p_owner_id uuid)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_paths text[];
begin
  perform public.assert_admin('delete_documents_of');
  with deleted as (
    delete from public.documents d where d.owner_id = p_owner_id returning d.path
  )
  select coalesce(array_agg(path), '{}') into v_paths from deleted;
  if cardinality(v_paths) > 0 then
    perform public.audit_documents(
      'person.documents_deleted', 'documents', p_owner_id, jsonb_build_object('count', cardinality(v_paths))
    );
  end if;
  return v_paths;
end;
$$;

comment on function public.delete_documents_of(uuid) is
  'Admin: deletes every document of an athlete or a coach (ADR-0033). Audited with the count.';

-- Deletes the ones of every athlete, or of every coach. p_expected is the count the admin
-- confirmed: when it is no longer that one, nothing is deleted and the answer is null.
create function public.delete_all_documents(p_audience public.app_role, p_expected integer)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_paths text[];
  v_people integer;
begin
  perform public.assert_admin('delete_all_documents');
  lock table public.documents in share row exclusive mode;
  select coalesce(array_agg(d.path), '{}'), count(distinct d.owner_id)
  into v_paths, v_people
  from public.documents d join public.profiles p on p.id = d.owner_id
  where p.role = p_audience;
  if cardinality(v_paths) is distinct from p_expected then
    return null;
  end if;
  if cardinality(v_paths) > 0 then
    delete from public.documents d where d.path = any (v_paths);
    perform public.audit_documents(
      'documents.all_deleted', 'documents', null,
      jsonb_build_object('audience', p_audience, 'count', cardinality(v_paths), 'people', v_people)
    );
  end if;
  return v_paths;
end;
$$;

comment on function public.delete_all_documents(public.app_role, integer) is
  'Admin: deletes every document of every athlete, or of every coach, only if there are as many as the '
  'admin confirmed (ADR-0033). Audited with the count.';

-- How many there are, for the confirmation. With the rights of who asks.
create function public.document_totals(p_audience public.app_role)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object('documents', count(*), 'people', count(distinct d.owner_id))
  from public.documents d join public.profiles p on p.id = d.owner_id
  where p.role = p_audience;
$$;

-- The delivered files of the admin, newest first. Every word is looked for in the name of the
-- document and in the name and the username of the person, without accents or capitals. With the
-- rights of who asks.
create function public.list_documents(
  p_audience public.app_role,
  p_words text[] default '{}',
  p_since timestamptz default null,
  p_limit integer default 50
)
returns table (
  id uuid,
  name text,
  mime_type text,
  size_bytes bigint,
  uploaded_at timestamptz,
  by_academy boolean,
  owner_id uuid,
  owner_name text
)
language sql
stable
set search_path = ''
as $$
  select d.id, r.name, d.mime_type, d.size_bytes, d.uploaded_at,
         d.uploaded_by is distinct from d.owner_id, d.owner_id, p.first_name || ' ' || p.first_surname
  from public.documents d
  join public.requested_documents r on r.id = d.request_id
  join public.profiles p on p.id = d.owner_id
  where p.role = p_audience
    and (p_since is null or d.uploaded_at >= p_since)
    and not exists (
      select 1 from unnest(p_words) w
      where strpos(
        translate(
          lower(concat_ws(' ', r.name, p.first_name, p.second_name, p.first_surname, p.second_surname, p.username)),
          'áéíóúüñ', 'aeiouun'
        ),
        translate(lower(w), 'áéíóúüñ', 'aeiouun')
      ) = 0
    )
  order by d.uploaded_at desc, d.id
  limit least(greatest(p_limit, 1), 1000);
$$;

revoke all on function public.save_requested_document(uuid, public.app_role, text) from public, anon;
revoke all on function public.set_requested_document_active(uuid, boolean) from public, anon;
revoke all on function public.list_requested_documents(public.app_role) from public, anon;
revoke all on function public.save_document(uuid, uuid, text, boolean) from public, anon;
revoke all on function public.delete_document(uuid) from public, anon;
revoke all on function public.delete_documents_of(uuid) from public, anon;
revoke all on function public.delete_all_documents(public.app_role, integer) from public, anon;
revoke all on function public.document_totals(public.app_role) from public, anon;
revoke all on function public.list_documents(public.app_role, text[], timestamptz, integer) from public, anon;
grant execute on function public.save_requested_document(uuid, public.app_role, text) to authenticated;
grant execute on function public.set_requested_document_active(uuid, boolean) to authenticated;
grant execute on function public.list_requested_documents(public.app_role) to authenticated;
grant execute on function public.save_document(uuid, uuid, text, boolean) to authenticated;
grant execute on function public.delete_document(uuid) to authenticated;
grant execute on function public.delete_documents_of(uuid) to authenticated;
grant execute on function public.delete_all_documents(public.app_role, integer) to authenticated;
grant execute on function public.document_totals(public.app_role) to authenticated;
grant execute on function public.list_documents(public.app_role, text[], timestamptz, integer) to authenticated;

-- "Retirada" deletes the ones of an athlete in the same step, whoever changes the status
-- (ADR-0014). Without the row nobody opens the file, and the app deletes it right after. A coach
-- who is taken out keeps hers, as the rest of her history (ADR-0036).
create function public.profiles_delete_documents()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from public.documents d where d.owner_id = new.id;
  get diagnostics v_count = row_count;
  if v_count > 0 then
    perform public.audit_documents(
      'person.documents_deleted', 'documents', new.id, jsonb_build_object('count', v_count, 'reason', 'retired')
    );
  end if;
  return null;
end;
$$;
revoke all on function public.profiles_delete_documents() from public, anon, authenticated;

create trigger profiles_delete_documents
  after update of status on public.profiles
  for each row
  when (new.role = 'athlete' and new.status = 'retired' and old.status is distinct from new.status)
  execute function public.profiles_delete_documents();

-- ---------------------------------------------------------------------------
-- Files without an owner
-- ---------------------------------------------------------------------------

-- The app deletes a file right after its row. When that call fails, or a browser closes halfway,
-- a file is left that nobody can open. This job finds them and asks the app to delete them:
-- Storage only deletes files through its API.
create function public.leftover_document_files(p_limit integer default 500)
returns table (bucket text, path text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.bucket_id, o.name
  from storage.objects o
  where (o.bucket_id = 'document-inbox' and o.created_at < now() - interval '1 hour')
     or (
       o.bucket_id = 'documents'
       and o.created_at < now() - interval '1 hour'
       and not exists (select 1 from public.documents d where d.path = o.name)
     )
  order by o.created_at
  limit p_limit;
$$;

comment on function public.leftover_document_files(integer) is
  'Files of an upload that did not finish, or whose document was deleted, after an hour (ADR-0014).';
revoke all on function public.leftover_document_files(integer) from public, anon, authenticated;
grant execute on function public.leftover_document_files(integer) to service_role;

create function public.run_document_cleanup()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sender jsonb;
begin
  if not exists (select 1 from public.leftover_document_files(1)) then
    return;
  end if;
  -- The address and the secret of the app that the notices already use (ADR-0039).
  select s.decrypted_secret::jsonb into v_sender from vault.decrypted_secrets s where s.name = 'notice_sender';
  if v_sender is not null then
    perform net.http_post(
      url := regexp_replace(v_sender ->> 'url', '^(https?://[^/]+)/.*$', '\1/api/documentos/limpieza'),
      headers := jsonb_build_object(
        'Content-Type', 'application/json', 'Authorization', 'Bearer ' || (v_sender ->> 'secret')
      ),
      timeout_milliseconds := 55000
    );
  end if;
end;
$$;

comment on function public.run_document_cleanup() is
  'Job of every hour (pg_cron): asks the app to delete the document files that nobody owns (ADR-0028).';
revoke all on function public.run_document_cleanup() from public, anon, authenticated;

do $$
begin
  perform cron.unschedule(j.jobname) from cron.job j where j.jobname = 'document-cleanup';
end;
$$;
select cron.schedule('document-cleanup', '23 * * * *', 'select public.run_document_cleanup()');

notify pgrst, 'reload schema';
