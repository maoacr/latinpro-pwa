-- Authorization to take and publish photos and videos of an athlete (owner, L94).
--
-- ADR-0040  A yes or a no, apart from the terms, that can change at any time. No answer is a no.
--           For a minor only her legal representative says yes, after hearing her opinion
--           (Law 1581 of 2012, art. 7; Decree 1377 of 2013, art. 12). When she turns 18, that yes
--           stops counting and she decides.
-- ADR-0021  The guardian is the one who accepted the terms: his data stays there, once.
-- ADR-0016  RLS on every client-exposed table.

-- ---------------------------------------------------------------------------
-- The text
-- ---------------------------------------------------------------------------

-- Provisional, like the terms: the reviewed one is a new version, and everybody answers again. One
-- document holds the text for a minor and for an adult.
insert into public.legal_documents (kind, version, title, body, published_at) values (
  'image_use', 1, 'Permiso para usar fotos y videos',
  'Texto provisional, pendiente de revisión legal.

Deportista menor de edad
Autorizo a la academia a tomar y publicar fotos y videos de la deportista en sus redes sociales, su página web y su publicidad. Es opcional. Si no autorizas, la deportista entrena y compite igual. Puedes retirar el permiso cuando quieras.

Deportista mayor de edad
Autorizo a la academia a tomar y publicar fotos y videos míos en sus redes sociales, su página web y su publicidad. Es opcional. Si no autorizas, entrenas y compites igual. Puedes retirar el permiso cuando quieras.',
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

create index image_authorizations_profile_idx on public.image_authorizations (profile_id, id desc);
create index image_authorizations_consent_idx on public.image_authorizations (guardian_consent_id);

-- The version that is asked now; null when none is published.
create function public.current_image_document()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select d.id
  from public.legal_documents d
  where d.kind = 'image_use' and d.published_at is not null and d.published_at <= now()
  order by d.version desc
  limit 1;
$$;

revoke all on function public.current_image_document() from public, anon, authenticated;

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

-- Stamps the server time and who authorizes, whatever the call says.
create function public.image_authorizations_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_answered_by text;
begin
  new.answered_at := now();
  new.guardian_consent_id := null;

  select public.image_answered_by(p.is_minor, d.birth_date) into v_answered_by
  from public.profiles p
  left join public.personal_data d on d.profile_id = p.id
  where p.id = new.profile_id and p.role = 'athlete';
  if not found then
    raise exception 'image_authorizations: only about an athlete' using errcode = '23514';
  end if;
  if new.legal_document_id is distinct from public.current_image_document() then
    raise exception 'image_authorizations: not the current text' using errcode = '55000';
  end if;

  if new.authorized and v_answered_by = 'academy' then
    raise exception 'image_authorizations: her birth date contradicts the mark of minor' using errcode = '23514';
  end if;

  if not new.authorized or v_answered_by = 'athlete' then
    new.declaration_accepted := false;
    new.opinion_heard := false;
    return new;
  end if;

  if not (new.declaration_accepted and new.opinion_heard) then
    raise exception 'image_authorizations: a guardian authorizes for a minor, after hearing her opinion'
      using errcode = '23514';
  end if;
  select c.id into new.guardian_consent_id
  from public.consents c
  where c.profile_id = new.profile_id and c.guardian_full_name is not null and c.declaration_accepted
  order by c.id desc
  limit 1;
  if new.guardian_consent_id is null then
    raise exception 'image_authorizations: no guardian has accepted the terms yet' using errcode = '23514';
  end if;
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
-- What counts today
-- ---------------------------------------------------------------------------

-- One row for each athlete while there is a published text. `authorized` is null without an answer
-- that counts: she never answered, the text changed, or somebody else has to give the yes now.
-- `withdrawn`: there was a yes before this no, so there may be something to take down.
create function public.image_use_state(p_athlete_id uuid default null)
returns table (athlete_id uuid, authorized boolean, withdrawn boolean, answered_by text)
language sql
stable
security definer
set search_path = ''
as $$
  select
    s.id,
    case
      when s.answer and s.who <> (case when s.has_guardian then 'guardian' else 'athlete' end) then null
      else s.answer
    end,
    s.answer is false and exists (
      select 1 from public.image_authorizations y where y.profile_id = s.id and y.authorized
    ),
    s.who
  from (
    select
      p.id,
      public.image_answered_by(p.is_minor, b.birth_date) as who,
      a.authorized as answer,
      a.guardian_consent_id is not null as has_guardian
    from public.profiles p
    cross join (select public.current_image_document() as id) d
    left join public.personal_data b on b.profile_id = p.id
    left join lateral (
      select i.authorized, i.guardian_consent_id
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

notify pgrst, 'reload schema';
