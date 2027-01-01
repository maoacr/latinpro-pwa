-- Authorization to take and publish photos and videos of an athlete (owner, L95).
--
-- ADR-0040  A yes or a no, apart from the terms, that can change at any time. No answer is a no.
--           For a minor only her legal representative says yes, after hearing her opinion
--           (Law 1581 of 2012, art. 7; Decree 1377 of 2013, art. 12). When she turns 18, that yes
--           stops counting and she decides. A yes is signed, drawn on the screen or from an image,
--           and what was signed is kept as proof. Leaving it for later never blocks anybody.
-- ADR-0021  The guardian is the one who accepted the terms: his data stays there, once.
-- ADR-0014  The signature is a file of a private bucket that only the server writes.
-- ADR-0016  RLS on every client-exposed table.

-- ---------------------------------------------------------------------------
-- The text
-- ---------------------------------------------------------------------------

-- Provisional, like the terms: the reviewed one is a new version, and everybody answers and signs
-- again. What she signs is exactly the text of her record, so each audience has its own.
insert into public.legal_documents (kind, version, title, body, published_at) values (
  'image_use_minor', 1, 'Permiso para usar fotos y videos',
  'Texto provisional, pendiente de revisión legal.

Autorizo a la academia a tomar y publicar fotos y videos de la deportista en sus redes sociales, su página web y su publicidad. Es opcional. Si no autorizas, la deportista entrena y compite igual. Puedes retirar el permiso cuando quieras.

Le expliqué a la deportista dónde se pueden ver sus fotos y videos, y escuché su opinión.

Firmo este permiso como representante legal de la deportista. La firma es mía.

Puedes firmar después. Sin tu firma no publicamos fotos ni videos. La guardamos con este texto, tus datos, la fecha, la hora, la dirección IP y el dispositivo, solo como constancia de este permiso.',
  now()
), (
  'image_use_adult', 1, 'Permiso para usar fotos y videos',
  'Texto provisional, pendiente de revisión legal.

Autorizo a la academia a tomar y publicar fotos y videos míos en sus redes sociales, su página web y su publicidad. Es opcional. Si no autorizas, entrenas y compites igual. Puedes retirar el permiso cuando quieras.

Firmo este permiso en mi nombre. La firma es mía.

Puedes firmar después. Sin tu firma no publicamos fotos ni videos. La guardamos con este texto, tus datos, la fecha, la hora, la dirección IP y el dispositivo, solo como constancia de este permiso.',
  now()
);

-- It is answered in its own table, so it can never be "accepted" together with the terms.
alter policy consents_insert_own on public.consents
  with check (
    profile_id = (select auth.uid())
    and (select public.current_app_role()) is not null
    and exists (
      select 1 from public.legal_documents d
      where d.id = legal_document_id
        and d.kind in ('terms', 'data_policy')
        and d.published_at is not null
        and d.published_at <= now()
    )
  );

-- Same as before, only for the documents that must be accepted to enter.
create or replace function public.current_consents_ok(p_profile_id uuid)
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
        where d.kind in ('terms', 'data_policy') and d.published_at is not null and d.published_at <= now()
        order by d.kind, d.version desc
      ) current_doc
      where not exists (
        select 1 from public.consents c
        where c.profile_id = p_profile_id and c.legal_document_id = current_doc.id
      )
    );
$$;

-- ---------------------------------------------------------------------------
-- The signatures
-- ---------------------------------------------------------------------------

-- Of whoever signs a yes, and for nothing else. Nobody writes with a client key: the server checks
-- the image, rebuilds it as WebP and uploads it with the service role. A coach reads none.
insert into storage.buckets (id, name, public, allowed_mime_types, file_size_limit)
values ('image-signatures', 'image-signatures', false, array['image/webp'], 524288)
on conflict (id) do update
  set public = false, allowed_mime_types = excluded.allowed_mime_types,
      file_size_limit = excluded.file_size_limit;

create policy image_signatures_select_own_or_admin
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'image-signatures'
    and (
      (
        (storage.foldername(name))[1] = (select auth.uid())::text
        and (select public.current_app_role()) is not null
      )
      or (select public.is_admin())
    )
  );

-- ---------------------------------------------------------------------------
-- The answers (append-only)
-- ---------------------------------------------------------------------------

create table public.image_authorizations (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  legal_document_id uuid not null references public.legal_documents (id) on delete restrict,
  authorized boolean not null,
  guardian_consent_id bigint references public.consents (id) on delete cascade,
  declaration_accepted boolean not null default false,
  opinion_heard boolean not null default false,
  answered_at timestamptz not null default now(),
  ip inet,
  user_agent text,

  -- Only a yes: who signed, for whom and how, as it was that day.
  signature_path text unique,
  signature_method text,
  signer_name text,
  signer_doc_type public.doc_type,
  signer_doc_number text,
  signer_relationship text,
  athlete_name text,
  athlete_doc_type public.doc_type,
  athlete_doc_number text,
  evidence_sha256 text,

  constraint image_authorizations_signature check (
    case
      when authorized then
        num_nulls(signature_path, signature_method, signer_name, signer_doc_type, signer_doc_number,
          athlete_name, athlete_doc_type, athlete_doc_number, evidence_sha256) = 0
        and signature_method in ('drawn', 'uploaded')
        and signature_path ~ ('^' || profile_id::text
          || '/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}-[0-9a-f]{64}\.webp$')
      else
        num_nonnulls(signature_path, signature_method, signer_name, signer_doc_type, signer_doc_number,
          signer_relationship, athlete_name, athlete_doc_type, athlete_doc_number, evidence_sha256) = 0
    end
  ),
  constraint image_authorizations_guardian check (
    guardian_consent_id is null or (authorized and declaration_accepted and opinion_heard)
  ),
  constraint image_authorizations_user_agent_length check (user_agent is null or char_length(user_agent) <= 512)
);

comment on table public.image_authorizations is
  'Every answer about publishing her photos and videos (ADR-0040): the last one counts. Append-only while '
  'the account exists; removed only with the account (cascade).';
comment on column public.image_authorizations.guardian_consent_id is
  'A minor''s yes: the acceptance of the terms with the name and document of the guardian who authorizes. '
  'Set by the trigger. Null on an adult''s yes and on every no, which does not need a guardian.';
comment on column public.image_authorizations.opinion_heard is
  'A minor''s yes: the guardian says that she was asked and her opinion was taken into account.';

comment on column public.image_authorizations.signature_path is
  'Object of the private bucket image-signatures: {profile_id}/{uuid}-{sha256 of the file}.webp. Only the '
  'server writes there, so the name proves which image was signed; unique, so it never signs twice.';
comment on column public.image_authorizations.evidence_sha256 is
  'SHA-256 of image_evidence(): the text, who signed, when, from where and the signature, together.';

create index image_authorizations_profile_idx on public.image_authorizations (profile_id, id desc);
create index image_authorizations_consent_idx on public.image_authorizations (guardian_consent_id);

-- The version that is asked now to a minor or to an adult; null when none is published.
create function public.current_image_document(p_is_minor boolean)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select d.id
  from public.legal_documents d
  where d.kind = (case when p_is_minor then 'image_use_minor' else 'image_use_adult' end)::public.legal_document_kind
    and d.published_at is not null and d.published_at <= now()
  order by d.version desc
  limit 1;
$$;

revoke all on function public.current_image_document(boolean) from public, anon, authenticated;

-- Who gives the yes: 'guardian' for a minor, 'athlete' for an adult. When her birth date contradicts
-- the mark of minor it is 'academy': the admin corrects the mark first (it is in the alerts of
-- "Inicio"). She writes her own birth date, so that date alone never lets her decide.
create function public.image_answered_by(p_is_minor boolean, p_birth_date date)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when p_is_minor = (p_birth_date <= (public.bogota_date(now()) - interval '18 years')::date) then 'academy'
    when p_is_minor then 'guardian'
    else 'athlete'
  end;
$$;

revoke all on function public.image_answered_by(boolean, date) from public, anon, authenticated;

-- What was signed, as one text: changing any part of it changes its SHA-256.
create function public.image_evidence(p_row public.image_authorizations)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select concat_ws(E'\n',
    'Latin Pro: permiso para usar fotos y videos',
    'Texto: ' || d.title || ', versión ' || d.version,
    d.body,
    'Firma: ' || p_row.signer_name || ', ' || p_row.signer_doc_type || ' ' || p_row.signer_doc_number,
    'Parentesco: ' || p_row.signer_relationship,
    'Deportista: ' || p_row.athlete_name || ', ' || p_row.athlete_doc_type || ' ' || p_row.athlete_doc_number,
    'Fecha: ' || to_char(p_row.answered_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    'IP: ' || host(p_row.ip),
    'Dispositivo: ' || p_row.user_agent,
    'Modo: ' || p_row.signature_method,
    'Imagen de la firma: ' || right(p_row.signature_path, 69)
  )
  from public.legal_documents d
  where d.id = p_row.legal_document_id;
$$;

revoke all on function public.image_evidence(public.image_authorizations) from public, anon, authenticated;

create function public.text_sha256(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(sha256(convert_to(p_text, 'UTF8')), 'hex');
$$;

revoke all on function public.text_sha256(text) from public, anon, authenticated;

-- Stamps the server time and who authorizes and signs, whatever the call says.
create function public.image_authorizations_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_answered_by text;
  v_athlete public.profiles;
  v_guardian public.consents;
begin
  new.answered_at := now();
  new.guardian_consent_id := null;
  new.signer_name := null;
  new.signer_doc_type := null;
  new.signer_doc_number := null;
  new.signer_relationship := null;
  new.athlete_name := null;
  new.athlete_doc_type := null;
  new.athlete_doc_number := null;
  new.evidence_sha256 := null;

  select p.* into v_athlete from public.profiles p where p.id = new.profile_id and p.role = 'athlete';
  if not found then
    raise exception 'image_authorizations: only about an athlete' using errcode = '23514';
  end if;
  if new.legal_document_id is distinct from public.current_image_document(v_athlete.is_minor) then
    raise exception 'image_authorizations: not the current text' using errcode = '55000';
  end if;

  if not new.authorized then
    new.declaration_accepted := false;
    new.opinion_heard := false;
    new.signature_path := null;
    new.signature_method := null;
    return new;
  end if;

  select public.image_answered_by(v_athlete.is_minor, d.birth_date) into v_answered_by
  from (select 1) one
  left join public.personal_data d on d.profile_id = v_athlete.id;
  if v_answered_by = 'academy' then
    raise exception 'image_authorizations: her birth date contradicts the mark of minor' using errcode = '23514';
  end if;

  if not exists (
    select 1 from storage.objects o where o.bucket_id = 'image-signatures' and o.name = new.signature_path
  ) then
    raise exception 'image_authorizations: a yes is signed' using errcode = '23514';
  end if;

  new.athlete_name := public.person_full_name(
    v_athlete.first_name, v_athlete.second_name, v_athlete.first_surname, v_athlete.second_surname
  );
  new.athlete_doc_type := v_athlete.doc_type;
  new.athlete_doc_number := v_athlete.doc_number;

  if v_answered_by = 'athlete' then
    new.declaration_accepted := false;
    new.opinion_heard := false;
    new.signer_name := new.athlete_name;
    new.signer_doc_type := new.athlete_doc_type;
    new.signer_doc_number := new.athlete_doc_number;
  else
    if not (new.declaration_accepted and new.opinion_heard) then
      raise exception 'image_authorizations: a guardian authorizes for a minor, after hearing her opinion'
        using errcode = '23514';
    end if;
    select c.* into v_guardian
    from public.consents c
    where c.profile_id = new.profile_id and c.guardian_full_name is not null and c.declaration_accepted
    order by c.id desc
    limit 1;
    if not found then
      raise exception 'image_authorizations: no guardian has accepted the terms yet' using errcode = '23514';
    end if;
    new.guardian_consent_id := v_guardian.id;
    new.signer_name := v_guardian.guardian_full_name;
    new.signer_doc_type := v_guardian.guardian_doc_type;
    new.signer_doc_number := v_guardian.guardian_doc_number;
    new.signer_relationship := v_guardian.guardian_relationship;
  end if;
  new.evidence_sha256 := public.text_sha256(public.image_evidence(new));
  return new;
end;
$$;

revoke all on function public.image_authorizations_before_insert() from public, anon, authenticated;

create trigger image_authorizations_before_insert
  before insert on public.image_authorizations
  for each row execute function public.image_authorizations_before_insert();

create trigger image_authorizations_no_update_delete
  before update or delete on public.image_authorizations
  for each row execute function public.consents_append_only();

create trigger image_authorizations_no_truncate
  before truncate on public.image_authorizations
  for each statement execute function public.consents_append_only();

revoke all on table public.image_authorizations from public, anon, authenticated;
grant select, insert on table public.image_authorizations to authenticated;
grant all on table public.image_authorizations to service_role;

alter table public.image_authorizations enable row level security;

create policy image_authorizations_select_own_or_admin
  on public.image_authorizations
  for select
  to authenticated
  using (profile_id = (select auth.uid()) or (select public.is_admin()));

create policy image_authorizations_insert_own
  on public.image_authorizations
  for insert
  to authenticated
  with check (profile_id = (select auth.uid()) and (select public.current_app_role()) = 'athlete');

-- ---------------------------------------------------------------------------
-- Leaving it for later
-- ---------------------------------------------------------------------------

-- The question shows once for each text. After that it waits in "Documentos" and asks nobody again.
create table public.image_question_postponed (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  legal_document_id uuid not null references public.legal_documents (id) on delete cascade,
  postponed_at timestamptz not null default now()
);

comment on table public.image_question_postponed is
  'Athletes who left the question about photos and videos for later, and for which text (ADR-0040). '
  'It is not an answer. Written only by postpone_image_question().';

create index image_question_postponed_document_idx on public.image_question_postponed (legal_document_id);
revoke all on table public.image_question_postponed from public, anon, authenticated;
grant all on table public.image_question_postponed to service_role;
alter table public.image_question_postponed enable row level security;

create function public.postpone_image_question()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select public.current_app_role()) is distinct from 'athlete' then
    raise exception 'postpone_image_question: only an athlete' using errcode = '42501';
  end if;
  insert into public.image_question_postponed (profile_id, legal_document_id)
  select p.id, public.current_image_document(p.is_minor)
  from public.profiles p
  where p.id = (select auth.uid()) and public.current_image_document(p.is_minor) is not null
  on conflict (profile_id) do update
    set legal_document_id = excluded.legal_document_id, postponed_at = now();
end;
$$;

comment on function public.postpone_image_question() is
  '"Responder después": the signed-in athlete goes on, and the question waits in "Documentos" (ADR-0040).';
revoke all on function public.postpone_image_question() from public, anon;
grant execute on function public.postpone_image_question() to authenticated;

-- ---------------------------------------------------------------------------
-- What counts today
-- ---------------------------------------------------------------------------

-- One row for each athlete while there is a published text for her, which is `document_id`.
-- `authorized` is null without an answer that counts: she never answered, the text changed, she is an
-- adult now, or the academy has to correct her mark of minor first.
-- `withdrawn`: there was a yes before this no, so there may be something to take down.
-- `postponed`: she left the text of today for later.
create function public.image_use_state(p_athlete_id uuid default null)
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
      where l.profile_id = s.id and l.legal_document_id = s.document_id
    ),
    s.document_id
  from (
    select
      p.id,
      d.id as document_id,
      public.image_answered_by(p.is_minor, b.birth_date) as who,
      a.authorized as answer
    from public.profiles p
    cross join lateral (select public.current_image_document(p.is_minor) as id) d
    left join public.personal_data b on b.profile_id = p.id
    left join lateral (
      select i.authorized
      from public.image_authorizations i
      where i.profile_id = p.id and i.legal_document_id = d.id
      order by i.id desc
      limit 1
    ) a on true
    where d.id is not null
      and p.role = 'athlete'
      and (p_athlete_id is null or p.id = p_athlete_id)
      and (p.id = (select auth.uid()) or (select auth.uid()) is null or (select public.is_admin()))
  ) s;
$$;

comment on function public.image_use_state(uuid) is
  'Whether the academy may publish the photos and videos of an athlete (ADR-0040): true, false, or null '
  'without an answer, which is a no. Herself or an admin.';

revoke all on function public.image_use_state(uuid) from public, anon;
grant execute on function public.image_use_state(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- The record of a signature
-- ---------------------------------------------------------------------------

-- Everything the record of a yes shows. It stays after the permission is withdrawn, with the day.
-- `intact`: nothing of what was signed changed since then.
create function public.image_authorization_record(p_id bigint)
returns table (
  title text, version integer, body text, answered_at timestamptz, withdrawn_at timestamptz,
  ip text, user_agent text, signature_path text, signature_method text,
  signer_name text, signer_doc_type public.doc_type, signer_doc_number text, signer_relationship text,
  athlete_name text, athlete_doc_type public.doc_type, athlete_doc_number text,
  evidence_sha256 text, intact boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    d.title, d.version, d.body, i.answered_at,
    (
      select min(n.answered_at) from public.image_authorizations n
      where n.profile_id = i.profile_id and n.id > i.id and not n.authorized
    ),
    host(i.ip), i.user_agent, i.signature_path, i.signature_method,
    i.signer_name, i.signer_doc_type, i.signer_doc_number, i.signer_relationship,
    i.athlete_name, i.athlete_doc_type, i.athlete_doc_number,
    i.evidence_sha256, i.evidence_sha256 = public.text_sha256(public.image_evidence(i))
  from public.image_authorizations i
  join public.legal_documents d on d.id = i.legal_document_id
  where i.id = p_id
    and i.authorized
    and (
      (i.profile_id = (select auth.uid()) and (select public.current_app_role()) is not null)
      or (select public.is_admin())
    );
$$;

comment on function public.image_authorization_record(bigint) is
  'A signed permission with its text, who signed and its codes (ADR-0040). Herself or an admin.';
revoke all on function public.image_authorization_record(bigint) from public, anon;
grant execute on function public.image_authorization_record(bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- Signatures without an owner
-- ---------------------------------------------------------------------------

-- Same as before (20270110100000), and the signatures whose answer was not saved or went away with
-- the account.
create or replace function public.leftover_document_files(p_limit integer default 500)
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
     or (
       o.bucket_id = 'image-signatures'
       and o.created_at < now() - interval '1 hour'
       and not exists (select 1 from public.image_authorizations i where i.signature_path = o.name)
     )
  order by o.created_at
  limit p_limit;
$$;

notify pgrst, 'reload schema';
