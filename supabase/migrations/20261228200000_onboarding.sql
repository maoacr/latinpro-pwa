-- Onboarding (S9): versioned legal documents, append-only consents with the guardian's
-- data for minors, guardians, personal data and (sensitive) health data, with their RLS.
--
-- ADR-0011  Law 1581 of 2012: minors' data needs the legal representative's authorization.
-- ADR-0014  the profile photo lives in a private Storage bucket; only its path is stored.
-- ADR-0016  RLS on every client-exposed table; schema only via migrations.
-- ADR-0021  blocking consent on first login: two separate acceptances (terms, data policy);
--           minors: guardian full name, ID document, relationship and the explicit
--           legal-representative declaration; evidence = user, document versions,
--           timestamp, IP, user agent; versioned documents (a new version must be
--           accepted again); acceptance records are append-only.
-- ADR-0022  personal data form after the consent: date of birth, contact (address,
--           neighborhood, city required; phone optional), guardian phone (minors),
--           optional second guardian, emergency contact; health is optional and sensitive
--           (owner, admins and the athlete's coaches only).
-- ADR-0035  each user writes her own data ("Mi cuenta"); admin edits come later.
-- ADR-0036  coaches see contact, emergency and health data of their athletes.

-- ---------------------------------------------------------------------------
-- legal_documents
-- ---------------------------------------------------------------------------

create type public.legal_document_kind as enum ('terms', 'data_policy');

comment on type public.legal_document_kind is
  'Legal documents accepted separately on first login (ADR-0021): terms and conditions, personal data processing policy.';

create table public.legal_documents (
  id uuid primary key default gen_random_uuid(),
  kind public.legal_document_kind not null,
  version integer not null,
  title text not null,
  body text not null,
  published_at timestamptz,
  created_at timestamptz not null default now(),

  constraint legal_documents_kind_version_unique unique (kind, version),
  constraint legal_documents_version_positive check (version > 0),
  constraint legal_documents_title_not_blank check (btrim(title) <> ''),
  constraint legal_documents_body_not_blank check (btrim(body) <> '')
);

comment on table public.legal_documents is
  'Versioned terms and data policy (ADR-0021). The current version of a kind is the highest '
  'version with published_at <= now(). Published documents are immutable; publish through the service role.';
comment on column public.legal_documents.published_at is
  'Null = draft. Once set and reached, users must accept this version on their next login.';

-- A published document is evidence of what users accepted: it cannot change or disappear.
create function public.legal_documents_guard_published()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.published_at is not null then
    raise exception 'legal_documents: a published document cannot be changed or deleted'
      using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

revoke all on function public.legal_documents_guard_published() from public, anon, authenticated;

create trigger legal_documents_guard_published
  before update or delete on public.legal_documents
  for each row execute function public.legal_documents_guard_published();

insert into public.legal_documents (kind, version, title, body, published_at) values
  ('terms', 1, 'Términos y condiciones', 'Texto pendiente de revisión legal.', now()),
  ('data_policy', 1, 'Política de tratamiento de datos personales', 'Texto pendiente de revisión legal.', now());

-- ---------------------------------------------------------------------------
-- consents (append-only)
-- ---------------------------------------------------------------------------

create table public.consents (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  legal_document_id uuid not null references public.legal_documents (id) on delete restrict,
  accepted_at timestamptz not null default now(),
  ip inet,
  user_agent text,
  guardian_full_name text,
  guardian_doc_type public.doc_type,
  guardian_doc_number text,
  guardian_relationship text,
  declaration_accepted boolean not null default false,

  constraint consents_user_agent_length check (user_agent is null or char_length(user_agent) <= 512)
);

comment on table public.consents is
  'One row per accepted legal document version (ADR-0021). Append-only while the account exists; '
  'removed only with the account (cascade).';
comment on column public.consents.accepted_at is
  'Server time of the acceptance (set by the trigger; America/Bogota when displayed).';
comment on column public.consents.guardian_full_name is
  'Minors only (profiles.is_minor): the guardian who accepts as legal representative.';
comment on column public.consents.declaration_accepted is
  'Minors: the guardian declared acting as the athlete''s legal representative (required).';

create index consents_profile_idx on public.consents (profile_id, legal_document_id);

-- Stamps the server time and, for minors, requires the guardian data and the declaration.
-- SECURITY DEFINER so it reads the profile regardless of the writer's RLS.
create function public.consents_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_minor boolean;
begin
  new.accepted_at := now();

  select p.is_minor into v_is_minor from public.profiles p where p.id = new.profile_id;

  if coalesce(v_is_minor, false) and (
       nullif(btrim(coalesce(new.guardian_full_name, '')), '') is null
    or new.guardian_doc_type is null
    or nullif(btrim(coalesce(new.guardian_doc_number, '')), '') is null
    or nullif(btrim(coalesce(new.guardian_relationship, '')), '') is null
    or not new.declaration_accepted
  ) then
    raise exception 'consents: a minor''s consent needs the guardian''s full name, document, relationship and declaration'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function public.consents_before_insert() from public, anon, authenticated;

create trigger consents_before_insert
  before insert on public.consents
  for each row execute function public.consents_before_insert();

-- Rejects updates and truncates always, and deletes while the account exists (the
-- account deletion cascade removes the profile first, so its consents can go).
create function public.consents_append_only()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and not exists (
    select 1 from public.profiles p where p.id = old.profile_id
  ) then
    return old;
  end if;
  raise exception 'consents are append-only' using errcode = '42501';
end;
$$;

revoke all on function public.consents_append_only() from public, anon, authenticated;

create trigger consents_no_update_delete
  before update or delete on public.consents
  for each row execute function public.consents_append_only();

create trigger consents_no_truncate
  before truncate on public.consents
  for each statement execute function public.consents_append_only();

-- ---------------------------------------------------------------------------
-- guardians
-- ---------------------------------------------------------------------------

create table public.guardians (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.profiles (id) on delete cascade,
  full_name text not null,
  doc_type public.doc_type,
  doc_number text,
  relationship text not null,
  phone text not null,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint guardians_full_name_not_blank check (btrim(full_name) <> ''),
  constraint guardians_relationship_not_blank check (btrim(relationship) <> ''),
  constraint guardians_phone_not_blank check (btrim(phone) <> ''),
  constraint guardians_document_pair check ((doc_type is null) = (doc_number is null))
);

comment on table public.guardians is
  'Guardians of an athlete (ADR-0022): the primary one (phone required for minors; document from '
  'the consent) and an optional second one. At most 2 per athlete.';

create unique index guardians_one_primary_idx on public.guardians (athlete_id) where is_primary;
create index guardians_athlete_idx on public.guardians (athlete_id);

-- Guardians belong to athletes; at most 2 per athlete (serialized per athlete).
create function public.guardians_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_profile_role(new.athlete_id, 'athlete', false, 'guardians');
  perform pg_advisory_xact_lock(hashtext('guardians:' || new.athlete_id::text));

  if (
    select count(*) from public.guardians g
    where g.athlete_id = new.athlete_id and g.id <> new.id
  ) >= 2 then
    raise exception 'guardians: an athlete can have at most 2 guardians' using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function public.guardians_before_write() from public, anon, authenticated;

create trigger guardians_before_write
  before insert or update of athlete_id on public.guardians
  for each row execute function public.guardians_before_write();

-- ---------------------------------------------------------------------------
-- personal_data
-- ---------------------------------------------------------------------------

create table public.personal_data (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  birth_date date,
  photo_path text,
  phone text,
  address text,
  neighborhood text,
  city text,
  emergency_name text,
  emergency_phone text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint personal_data_complete check (
    completed_at is null or (
      birth_date is not null
      and nullif(btrim(address), '') is not null
      and nullif(btrim(neighborhood), '') is not null
      and nullif(btrim(city), '') is not null
      and nullif(btrim(emergency_name), '') is not null
      and nullif(btrim(emergency_phone), '') is not null
    )
  )
);

comment on table public.personal_data is
  'Personal data form of ADR-0022, saved step by step. completed_at is set when the required '
  'fields are present (and, for minors, a primary guardian with a phone). Age is derived from birth_date.';
comment on column public.personal_data.photo_path is
  'Path in the private Storage bucket (ADR-0014); never public. Upload comes in a later task.';

-- Birth date sanity and, on completion, the minor's primary guardian.
create function public.personal_data_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.birth_date is not null
     and (new.birth_date > current_date or new.birth_date < date '1900-01-01') then
    raise exception 'personal_data: invalid birth date' using errcode = '23514';
  end if;

  if new.completed_at is not null
     and (tg_op = 'INSERT' or old.completed_at is null)
     and exists (select 1 from public.profiles p where p.id = new.profile_id and p.is_minor)
     and not exists (
       select 1 from public.guardians g
       where g.athlete_id = new.profile_id and g.is_primary and btrim(g.phone) <> ''
     ) then
    raise exception 'personal_data: a minor needs a primary guardian with a phone before completing'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function public.personal_data_before_write() from public, anon, authenticated;

create trigger personal_data_before_write
  before insert or update on public.personal_data
  for each row execute function public.personal_data_before_write();

-- ---------------------------------------------------------------------------
-- health_data (sensitive, optional)
-- ---------------------------------------------------------------------------

create table public.health_data (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  eps text,
  blood_type text,
  allergies text,
  conditions text,
  medications text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint health_data_blood_type check (
    blood_type is null or blood_type in ('O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-')
  )
);

comment on table public.health_data is
  'Sensitive health data (Law 1581 art. 5-6, ADR-0022): every field optional. Readable only by '
  'the owner, admins and the coaches of the athlete.';

-- updated_at
create trigger guardians_set_updated_at before update on public.guardians
  for each row execute function public.set_updated_at();
create trigger personal_data_set_updated_at before update on public.personal_data
  for each row execute function public.set_updated_at();
create trigger health_data_set_updated_at before update on public.health_data
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- current_consents_ok
-- ---------------------------------------------------------------------------

-- Whether the profile accepted the current (latest published) version of every legal
-- document kind. A kind with no published version requires nothing. Users only get
-- their own answer (false for others); admins and server-side callers any profile.
create function public.current_consents_ok(p_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    (
      p_profile_id = (select auth.uid())
      or (select auth.uid()) is null
      or public.is_admin()
    )
    and not exists (
      select 1
      from (
        select distinct on (d.kind) d.id
        from public.legal_documents d
        where d.published_at is not null and d.published_at <= now()
        order by d.kind, d.version desc
      ) current_doc
      where not exists (
        select 1 from public.consents c
        where c.profile_id = p_profile_id and c.legal_document_id = current_doc.id
      )
    );
$$;

comment on function public.current_consents_ok(uuid) is
  'True when the profile accepted the latest published version of the terms and the data policy (ADR-0021).';

revoke all on function public.current_consents_ok(uuid) from public, anon;
grant execute on function public.current_consents_ok(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Grants and RLS (ADR-0016). anon: nothing. service_role: full access (bypasses RLS).
-- ---------------------------------------------------------------------------

revoke all on table public.legal_documents from public, anon, authenticated;
grant select on table public.legal_documents to authenticated;
grant all on table public.legal_documents to service_role;

revoke all on table public.consents from public, anon, authenticated;
grant select, insert on table public.consents to authenticated;
grant all on table public.consents to service_role;

revoke all on table public.guardians from public, anon, authenticated;
grant select, insert, update, delete on table public.guardians to authenticated;
grant all on table public.guardians to service_role;

revoke all on table public.personal_data from public, anon, authenticated;
grant select, insert, update on table public.personal_data to authenticated;
grant all on table public.personal_data to service_role;

revoke all on table public.health_data from public, anon, authenticated;
grant select, insert, update on table public.health_data to authenticated;
grant all on table public.health_data to service_role;

alter table public.legal_documents enable row level security;
alter table public.consents enable row level security;
alter table public.guardians enable row level security;
alter table public.personal_data enable row level security;
alter table public.health_data enable row level security;

-- legal_documents: every active user reads the published versions; admins also drafts.
create policy legal_documents_select
  on public.legal_documents
  for select
  to authenticated
  using (
    (published_at is not null and published_at <= now() and (select public.current_app_role()) is not null)
    or (select public.is_admin())
  );

-- consents: the owner records and reads her own (published documents only); admins read all.
create policy consents_select_own_or_admin
  on public.consents
  for select
  to authenticated
  using (profile_id = (select auth.uid()) or (select public.is_admin()));

create policy consents_insert_own
  on public.consents
  for insert
  to authenticated
  with check (
    profile_id = (select auth.uid())
    and (select public.current_app_role()) is not null
    and exists (
      select 1 from public.legal_documents d
      where d.id = legal_document_id
        and d.published_at is not null
        and d.published_at <= now()
    )
  );

-- guardians: the athlete manages her own; admins read all.
create policy guardians_select_own_or_admin
  on public.guardians
  for select
  to authenticated
  using (athlete_id = (select auth.uid()) or (select public.is_admin()));

create policy guardians_insert_own
  on public.guardians
  for insert
  to authenticated
  with check (athlete_id = (select auth.uid()) and (select public.current_app_role()) is not null);

create policy guardians_update_own
  on public.guardians
  for update
  to authenticated
  using (athlete_id = (select auth.uid()))
  with check (athlete_id = (select auth.uid()) and (select public.current_app_role()) is not null);

create policy guardians_delete_own
  on public.guardians
  for delete
  to authenticated
  using (athlete_id = (select auth.uid()) and (select public.current_app_role()) is not null);

-- personal_data and health_data: owner reads/writes; admins read; coaches read the
-- athletes they teach (ADR-0036).
create policy personal_data_select
  on public.personal_data
  for select
  to authenticated
  using (
    profile_id = (select auth.uid())
    or (select public.is_admin())
    or public.coach_teaches_athlete(profile_id)
  );

create policy personal_data_insert_own
  on public.personal_data
  for insert
  to authenticated
  with check (profile_id = (select auth.uid()) and (select public.current_app_role()) is not null);

create policy personal_data_update_own
  on public.personal_data
  for update
  to authenticated
  using (profile_id = (select auth.uid()))
  with check (profile_id = (select auth.uid()) and (select public.current_app_role()) is not null);

create policy health_data_select
  on public.health_data
  for select
  to authenticated
  using (
    profile_id = (select auth.uid())
    or (select public.is_admin())
    or public.coach_teaches_athlete(profile_id)
  );

create policy health_data_insert_own
  on public.health_data
  for insert
  to authenticated
  with check (profile_id = (select auth.uid()) and (select public.current_app_role()) is not null);

create policy health_data_update_own
  on public.health_data
  for update
  to authenticated
  using (profile_id = (select auth.uid()))
  with check (profile_id = (select auth.uid()) and (select public.current_app_role()) is not null);

notify pgrst, 'reload schema';
