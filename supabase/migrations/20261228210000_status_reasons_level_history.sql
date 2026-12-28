-- Status reasons and level history (S10; ADR-0036 resolved in log L54).
--
-- ADR-0036  "Inactiva" and "Retirada" pick a reason from a fixed list: Lesión, Cambio de
--           ciudad, Motivos económicos, Cambio de academia, Otro; "Otro" needs free text.
--           Level/modality changes keep a history with an admin-chosen effective date
--           ("Aplica desde"), past (backdating) or future (scheduled). The current level
--           is the latest entry whose effective date is on or before today.
-- ADR-0011  Dates are local America/Bogota.
-- ADR-0016  RLS on every client-exposed table; schema only via migrations.
--
-- Independent of the onboarding tables: it only extends profiles and enrollments.

-- ---------------------------------------------------------------------------
-- Status reasons
-- ---------------------------------------------------------------------------

create type public.status_reason_kind as enum (
  'injury', 'city_change', 'economic', 'academy_change', 'other'
);

comment on type public.status_reason_kind is
  'Reason of an "Inactiva" / "Retirada" status (ADR-0036): Lesión, Cambio de ciudad, '
  'Motivos económicos, Cambio de academia, Otro (with free text in profiles.status_reason).';

alter table public.profiles add column status_reason_kind public.status_reason_kind;

comment on column public.profiles.status_reason_kind is
  'Reason of the inactive/retired status (ADR-0036). Required for non-active athletes, null '
  'when active. Staff accounts have no status screens yet, so it is optional for them.';
comment on column public.profiles.status_reason is
  'Free text of the reason: required when status_reason_kind = other (ADR-0036).';

-- Backfill: every existing non-active row becomes "Otro" keeping its text.
update public.profiles
set status_reason_kind = 'other',
    status_reason = coalesce(nullif(btrim(status_reason), ''), 'Sin motivo registrado')
where status <> 'active';

alter table public.profiles
  add constraint profiles_status_reason_kind_rule check (
    case
      when status = 'active' then status_reason_kind is null
      when role = 'athlete' then status_reason_kind is not null
      else true
    end
  ),
  add constraint profiles_status_reason_other_text check (
    status_reason_kind is distinct from 'other'
    or nullif(btrim(status_reason), '') is not null
  );

-- Writers that only know the free-text reason (S8 shape) store it as "Otro".
create function public.profiles_default_status_reason_kind()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status <> 'active'
     and new.status_reason_kind is null
     and nullif(btrim(new.status_reason), '') is not null then
    new.status_reason_kind := 'other';
  end if;
  return new;
end;
$$;

revoke all on function public.profiles_default_status_reason_kind() from public, anon, authenticated;

create trigger profiles_default_status_reason_kind
  before insert or update on public.profiles
  for each row execute function public.profiles_default_status_reason_kind();

-- The reason kind is protected like status and status_reason (S2): only an active admin
-- changes it, never on her own row.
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

  if (
       new.role is distinct from old.role
    or new.username is distinct from old.username
    or new.doc_type is distinct from old.doc_type
    or new.doc_number is distinct from old.doc_number
    or new.is_minor is distinct from old.is_minor
    or new.status is distinct from old.status
    or new.status_reason is distinct from old.status_reason
    or new.status_reason_kind is distinct from old.status_reason_kind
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

-- ---------------------------------------------------------------------------
-- enrollment_level_history
-- ---------------------------------------------------------------------------

create table public.enrollment_level_history (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null references public.enrollments (id) on delete cascade,
  modality public.modality not null,
  level smallint,
  effective_from date not null,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  -- clock_timestamp(): two entries with the same date in one transaction keep their order.
  created_at timestamptz not null default clock_timestamp(),

  constraint enrollment_level_history_level_rule check (
    (modality = 'competitive' and level is not null and level between 1 and 5)
    or (modality = 'recreational' and level is null)
  )
);

comment on table public.enrollment_level_history is
  'Level/modality of an enrollment over time (ADR-0036). The current entry is the latest with '
  'effective_from <= today (America/Bogota); later entries are scheduled changes. Writing an '
  'entry moves the enrollment to the current entry.';
comment on column public.enrollment_level_history.effective_from is
  '"Aplica desde" chosen by the admin: past (backdating) or future (scheduled).';
comment on column public.enrollment_level_history.created_by is
  'Admin who recorded the entry; null for the initial entry of an enrollment and the backfill.';

create index enrollment_level_history_enrollment_idx
  on public.enrollment_level_history (enrollment_id, effective_from desc, created_at desc);

-- Backfill: one entry per existing enrollment, effective the day it was created.
insert into public.enrollment_level_history (enrollment_id, modality, level, effective_from, created_by, created_at)
select e.id, e.modality, e.level, (e.created_at at time zone 'America/Bogota')::date, null, e.created_at
from public.enrollments e;

-- Latest entry effective on or before today (America/Bogota). SECURITY INVOKER: callers
-- see only the entries their RLS allows.
create function public.current_enrollment_level(p_enrollment_id uuid)
returns public.enrollment_level_history
language sql
stable
set search_path = ''
as $$
  select h.*
  from public.enrollment_level_history h
  where h.enrollment_id = p_enrollment_id
    and h.effective_from <= (now() at time zone 'America/Bogota')::date
  order by h.effective_from desc, h.created_at desc, h.id desc
  limit 1;
$$;

comment on function public.current_enrollment_level(uuid) is
  'Current level of an enrollment: latest history entry with effective_from <= today (America/Bogota) (ADR-0036).';

revoke all on function public.current_enrollment_level(uuid) from public, anon;
grant execute on function public.current_enrollment_level(uuid) to authenticated, service_role;

-- Athlete of an enrollment, for the history policies. SECURITY DEFINER so a coach sees
-- the history of every enrollment of an athlete she teaches, even enrollments outside
-- her groups (enrollments' own RLS would hide those).
create function public.enrollment_athlete_id(p_enrollment_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select e.athlete_id from public.enrollments e where e.id = p_enrollment_id;
$$;

revoke all on function public.enrollment_athlete_id(uuid) from public, anon;
grant execute on function public.enrollment_athlete_id(uuid) to authenticated, service_role;

-- Moves the enrollment to its current entry after every history write. SECURITY DEFINER
-- so the enrollment follows the history whoever writes it. A modality the athlete
-- already holds in the discipline fails with enrollments_unique and undoes the write.
create function public.enrollment_level_history_sync()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_enrollment_id uuid := case when tg_op = 'DELETE' then old.enrollment_id else new.enrollment_id end;
  v_current public.enrollment_level_history;
begin
  v_current := public.current_enrollment_level(v_enrollment_id);
  if v_current.id is null then
    return null;
  end if;

  update public.enrollments e
  set modality = v_current.modality, level = v_current.level
  where e.id = v_enrollment_id
    and (e.modality, e.level) is distinct from (v_current.modality, v_current.level);

  return null;
end;
$$;

revoke all on function public.enrollment_level_history_sync() from public, anon, authenticated;

create trigger enrollment_level_history_sync
  after insert or update or delete on public.enrollment_level_history
  for each row execute function public.enrollment_level_history_sync();

-- Every new enrollment starts its history, effective the day it is created.
create function public.enrollments_start_level_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.enrollment_level_history (enrollment_id, modality, level, effective_from, created_by)
  values (new.id, new.modality, new.level, (new.created_at at time zone 'America/Bogota')::date, null);
  return null;
end;
$$;

revoke all on function public.enrollments_start_level_history() from public, anon, authenticated;

create trigger enrollments_start_level_history
  after insert on public.enrollments
  for each row execute function public.enrollments_start_level_history();

-- Audited like every catalog table (actor = auth.uid()).
create trigger enrollment_level_history_audit
  after insert or update or delete on public.enrollment_level_history
  for each row execute function public.audit_row_write();

-- ---------------------------------------------------------------------------
-- Grants and RLS
-- ---------------------------------------------------------------------------

revoke all on table public.enrollment_level_history from public, anon, authenticated;
grant select, insert, update, delete on table public.enrollment_level_history to authenticated;
grant all on table public.enrollment_level_history to service_role;

alter table public.enrollment_level_history enable row level security;

-- Admins: everything. Athletes: their own enrollments. Coaches: the athletes they teach.
create policy enrollment_level_history_select
  on public.enrollment_level_history
  for select
  to authenticated
  using (
    (select public.is_admin())
    or (
      (select public.current_app_role()) = 'athlete'
      and public.enrollment_athlete_id(enrollment_id) = (select auth.uid())
    )
    or public.coach_teaches_athlete(public.enrollment_athlete_id(enrollment_id))
  );

create policy enrollment_level_history_insert_admin
  on public.enrollment_level_history
  for insert
  to authenticated
  with check ((select public.is_admin()));

create policy enrollment_level_history_update_admin
  on public.enrollment_level_history
  for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy enrollment_level_history_delete_admin
  on public.enrollment_level_history
  for delete
  to authenticated
  using ((select public.is_admin()));

notify pgrst, 'reload schema';
