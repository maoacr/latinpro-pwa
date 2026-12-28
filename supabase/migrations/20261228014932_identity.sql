-- Identity: roles, profiles 1:1 with auth.users, and their RLS.
--
-- ADR-0006  admin-provisioned accounts, username format (unique).
-- ADR-0007  password = ID document; it lives only as a hash in auth.users, never here.
-- ADR-0015  Supabase Auth; roles live in the app database and are enforced with RLS;
--           accounts are created only server-side with the service role.
-- ADR-0016  RLS on every table exposed to clients; schema only via migrations.
-- ADR-0021  every athlete is a minor by default (is_minor default true).
-- ADR-0035  each user reads/updates only her own profile row ("Mi cuenta");
--           username and document stay managed by the academy.
-- ADR-0036  doc_type CC | TI, unique per type + number; states active/inactive/retired
--           with a reason.

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

create type public.app_role as enum ('admin', 'coach', 'athlete');

comment on type public.app_role is 'Application role (ADR-0015). Stored in public.profiles, enforced with RLS.';

create type public.doc_type as enum ('CC', 'TI');

comment on type public.doc_type is 'ID document type: CC = Cédula de ciudadanía, TI = Tarjeta de identidad (ADR-0036).';

create type public.account_status as enum ('active', 'inactive', 'retired');

comment on type public.account_status is 'Account state: active, inactive ("Inactiva"), retired ("Retirada") (ADR-0036).';

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.app_role not null,
  username text not null unique,
  first_name text not null,
  second_name text,
  first_surname text not null,
  second_surname text,
  doc_type public.doc_type not null,
  doc_number text not null,
  is_minor boolean not null default true,
  status public.account_status not null default 'active',
  status_reason text,
  onboarding_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint profiles_username_format check (username ~ '^[a-z0-9]+$'),
  constraint profiles_first_name_not_blank check (btrim(first_name) <> ''),
  constraint profiles_first_surname_not_blank check (btrim(first_surname) <> ''),
  constraint profiles_doc_number_not_blank check (btrim(doc_number) <> ''),
  constraint profiles_doc_unique unique (doc_type, doc_number)
);

comment on table public.profiles is
  'One row per auth.users account (ADR-0015). Created only server-side with the service role (ADR-0006).';
comment on column public.profiles.username is
  'Generated login name (ADR-0006). Internal email = <username>@usuarios.somoslatinpro.com (ADR-0015). Read-only for the user (ADR-0035).';
comment on column public.profiles.doc_number is
  'ID document number; unique per doc_type (ADR-0036). It is also the password, which is stored only as a hash in auth.users (ADR-0007).';
comment on column public.profiles.is_minor is
  'Minor by default for athletes; the admin marks adults at registration (ADR-0021). Coaches and admins are created with false.';
comment on column public.profiles.status_reason is
  'Reason for inactive/retired (ADR-0036).';

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- Whether the current user is an active admin. SECURITY DEFINER so policies on
-- profiles can call it without recursing into profiles' own RLS; empty search_path
-- so every reference is schema-qualified (ADR-0015, ADR-0016).
create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'admin'
      and p.status = 'active'
  );
$$;

comment on function public.is_admin() is
  'True when auth.uid() has role admin and status active (ADR-0015). Used by RLS policies.';

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;

-- Keeps updated_at current on every update.
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.set_updated_at() from public, anon, authenticated;

-- Self-service edits ("Mi cuenta", ADR-0035) cannot escalate: for API users
-- (anon/authenticated), only an active admin may change the protected columns, and
-- never on her own row (nobody changes her own role, username or document). id and
-- created_at are immutable for API users. The service role and the database owner
-- (server-side admin operations, ADR-0015) are not restricted by this trigger.
create function public.profiles_guard_protected_columns()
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

  if (
       new.role is distinct from old.role
    or new.username is distinct from old.username
    or new.doc_type is distinct from old.doc_type
    or new.doc_number is distinct from old.doc_number
    or new.is_minor is distinct from old.is_minor
    or new.status is distinct from old.status
    or new.status_reason is distinct from old.status_reason
  ) and (
       not public.is_admin()
    or old.id = (select auth.uid())
  ) then
    raise exception 'profiles: only an admin can change role, username, document, minor flag or status of another account'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function public.profiles_guard_protected_columns() from public, anon, authenticated;

create trigger profiles_guard_protected_columns
  before update on public.profiles
  for each row execute function public.profiles_guard_protected_columns();

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Grants and RLS (ADR-0016: RLS on every client-exposed table)
-- ---------------------------------------------------------------------------

-- Drop the default broad grants; anon gets nothing. authenticated gets only the
-- statements the policies below allow. service_role keeps full access (bypasses RLS).
revoke all on table public.profiles from public, anon, authenticated;
grant select, insert, update, delete on table public.profiles to authenticated;
grant all on table public.profiles to service_role;

alter table public.profiles enable row level security;

create policy profiles_select_own_or_admin
  on public.profiles
  for select
  to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

create policy profiles_insert_admin
  on public.profiles
  for insert
  to authenticated
  with check ((select public.is_admin()));

create policy profiles_update_own
  on public.profiles
  for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy profiles_update_admin
  on public.profiles
  for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy profiles_delete_admin
  on public.profiles
  for delete
  to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- Verification (expected behavior; becomes pgTAP tests in a later task, once the
-- local Docker stack is available). U = athlete, A = active admin, B = other user.
-- ---------------------------------------------------------------------------
--
-- Schema
--   - insert with username 'María' or 'maria gomez'          -> check violation (profiles_username_format)
--   - two rows with the same username                         -> unique violation
--   - two rows with the same (doc_type, doc_number)           -> unique violation (profiles_doc_unique)
--   - same doc_number with CC and TI                          -> allowed
--   - insert without is_minor/status                          -> is_minor = true, status = 'active'
--   - delete from auth.users                                  -> profile row deleted (on delete cascade)
--   - any update                                              -> updated_at advances
--
-- anon
--   - select/insert/update/delete on profiles                 -> permission denied (no grants)
--
-- authenticated as U (athlete)
--   - select * from profiles                                  -> only U's row
--   - update own first_name / second_surname / onboarding_completed_at -> ok
--   - update own role/username/doc_type/doc_number/is_minor/status/status_reason -> error 42501
--   - update B's row                                          -> 0 rows (RLS)
--   - insert any row / delete any row                         -> RLS violation / 0 rows
--   - select public.is_admin()                                -> false
--
-- authenticated as A (admin, status active)
--   - select * from profiles                                  -> all rows
--   - insert/update/delete B's row, incl. role/status/document -> ok
--   - update own role/username/document/status                -> error 42501 (nobody changes her own)
--   - select public.is_admin()                                -> true
--
-- authenticated as an admin with status inactive or retired
--   - public.is_admin()                                       -> false; behaves like U
--
-- service_role (server-side admin operations, scripts/bootstrap-admin.ts)
--   - full access; RLS bypassed; guard trigger does not apply
