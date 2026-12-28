-- Catalog and settings (S6): disciplines, enrollments, packages, personalized-class
-- tiers, groups, schedules, admin-configurable settings, Bre-B keys and the
-- append-only admin audit log, with their RLS.
--
-- ADR-0008  Discipline is a first-class entity; artistic gymnastics first, Porras later.
-- ADR-0009  Modalities competitive (levels 1-5) and recreational (no level); an athlete
--           may hold both; monthly packages (X classes/month, admin CRUD); personalized
--           classes (unit price 45,000 COP, configurable; bundles with their own price).
-- ADR-0010  The admin configures which group (discipline, modality, level) trains on
--           which weekdays and times; class reminders.
-- ADR-0012  Payments due days 1-5; reminders from day 6 with admin-set frequency and hour.
-- ADR-0014  Receipt retention configurable in months (default 12).
-- ADR-0016  RLS on every client-exposed table; schema only via migrations.
-- ADR-0034  Multiple Bre-B keys with optional label; the last one cannot be removed;
--           athletes see every active key; @3232940600 is the initial key.
-- ADR-0036  The admin assigns discipline, modality and level; no rooms in schedules;
--           business values are settings, not code; class reminder 1 hour before;
--           admin audit log viewer.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create type public.modality as enum ('competitive', 'recreational');

comment on type public.modality is
  'Training modality (ADR-0009): competitive (levels 1-5) or recreational (no level).';

-- Role of the current user when her account is active; null otherwise (anonymous,
-- missing profile, inactive or retired). SECURITY DEFINER so policies can call it
-- without depending on profiles' own RLS; empty search_path (ADR-0016).
-- Named current_app_role because CURRENT_ROLE is a reserved SQL keyword.
create function public.current_app_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = (select auth.uid())
    and p.status = 'active';
$$;

comment on function public.current_app_role() is
  'Role of auth.uid() when the account is active, else null (ADR-0015). Used by RLS policies.';

revoke all on function public.current_app_role() from public, anon;
grant execute on function public.current_app_role() to authenticated, service_role;

-- Raises check_violation unless the profile has the given role (and, when required,
-- status active). Used by the enrollments and groups triggers; SECURITY DEFINER so
-- the check sees the profile regardless of the writer's RLS.
create function public.assert_profile_role(
  p_profile_id uuid,
  p_role public.app_role,
  p_require_active boolean,
  p_context text
)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.profiles p
    where p.id = p_profile_id
      and p.role = p_role
      and (not p_require_active or p.status = 'active')
  ) then
    raise exception '%: profile % must have role % (%)',
      p_context, p_profile_id, p_role,
      case when p_require_active then 'and status active' else 'any status' end
      using errcode = '23514';
  end if;
end;
$$;

revoke all on function public.assert_profile_role(uuid, public.app_role, boolean, text)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- disciplines (ADR-0008)
-- ---------------------------------------------------------------------------

create table public.disciplines (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint disciplines_name_not_blank check (btrim(name) <> '')
);

comment on table public.disciplines is
  'Disciplines (ADR-0008). Gimnasia artística is active; Porras is phase 2 (inactive).';
comment on column public.disciplines.active is
  'Inactive disciplines stay in the catalog but are not offered yet (Porras, ADR-0023).';

-- ---------------------------------------------------------------------------
-- enrollments (ADR-0009, ADR-0036: assigned by the admin)
-- ---------------------------------------------------------------------------

create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.profiles (id) on delete cascade,
  discipline_id uuid not null references public.disciplines (id) on delete restrict,
  modality public.modality not null,
  level smallint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint enrollments_unique unique (athlete_id, discipline_id, modality),
  constraint enrollments_level_rule check (
    (modality = 'competitive' and level is not null and level between 1 and 5)
    or (modality = 'recreational' and level is null)
  )
);

comment on table public.enrollments is
  'Athlete x discipline x modality, assigned by the admin (ADR-0036). An athlete may hold both modalities (ADR-0009).';
comment on column public.enrollments.level is
  'Required 1-5 for competitive; null for recreational (ADR-0009). The admin can change it at any time.';

create index enrollments_discipline_modality_level_idx
  on public.enrollments (discipline_id, modality, level);

create function public.enrollments_check_athlete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform public.assert_profile_role(new.athlete_id, 'athlete', false, 'enrollments');
  return new;
end;
$$;

revoke all on function public.enrollments_check_athlete() from public, anon, authenticated;

create trigger enrollments_check_athlete
  before insert or update of athlete_id on public.enrollments
  for each row execute function public.enrollments_check_athlete();

-- ---------------------------------------------------------------------------
-- packages (ADR-0009)
-- ---------------------------------------------------------------------------

create table public.packages (
  id uuid primary key default gen_random_uuid(),
  discipline_id uuid not null references public.disciplines (id) on delete restrict,
  modality public.modality not null,
  level smallint,
  name text not null,
  classes_per_month integer not null,
  price_cop integer not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint packages_name_not_blank check (btrim(name) <> ''),
  constraint packages_classes_per_month_positive check (classes_per_month > 0),
  constraint packages_price_cop_positive check (price_cop > 0),
  constraint packages_level_rule check (
    (modality = 'competitive' and level is not null and level between 1 and 5)
    or (modality = 'recreational' and level is null)
  )
);

comment on table public.packages is
  'Standard monthly packages (ADR-0009): X classes per month for recreational or a competitive level. '
  'A package in use cannot be deleted, only deactivated (active = false): the charges table '
  '(later task) references it with ON DELETE RESTRICT, and the charge freezes the price.';
comment on column public.packages.price_cop is
  'Monthly price in whole Colombian pesos (ADR-0011). Editing it never changes past charges (ADR-0009).';
comment on column public.packages.active is
  'Deactivate instead of delete. Athletes only see active packages of their enrollments.';

create index packages_discipline_modality_level_idx
  on public.packages (discipline_id, modality, level);

-- ---------------------------------------------------------------------------
-- personalized_tiers (ADR-0009)
-- ---------------------------------------------------------------------------

create table public.personalized_tiers (
  id uuid primary key default gen_random_uuid(),
  quantity integer not null unique,
  price_cop integer not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint personalized_tiers_quantity_bundle check (quantity >= 2),
  constraint personalized_tiers_price_cop_positive check (price_cop > 0)
);

comment on table public.personalized_tiers is
  'Personalized-class bundles (ADR-0009): quantity (>= 2) of classes and total price in COP. '
  'The single-class price is the setting personalized_unit_price_cop, never a tier.';
comment on column public.personalized_tiers.active is
  'Deactivate instead of delete. Non-admins read only active tiers.';

-- ---------------------------------------------------------------------------
-- groups and schedules (ADR-0010; no rooms, ADR-0036)
-- ---------------------------------------------------------------------------

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  discipline_id uuid not null references public.disciplines (id) on delete restrict,
  modality public.modality not null,
  level smallint,
  coach_id uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint groups_level_rule check (
    (modality = 'competitive' and level is not null and level between 1 and 5)
    or (modality = 'recreational' and level is null)
  )
);

comment on table public.groups is
  'Training group: discipline, modality, level and its coach (ADR-0010). '
  'Athletes belong to a group through a matching enrollment (discipline, modality, level). '
  'Several groups may share the same discipline, modality and level (owner, L49): no uniqueness rule.';
comment on column public.groups.coach_id is
  'Must be a profile with role coach and status active when assigned.';

create index groups_coach_id_idx on public.groups (coach_id);
create index groups_discipline_modality_level_idx on public.groups (discipline_id, modality, level);

create function public.groups_check_coach()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform public.assert_profile_role(new.coach_id, 'coach', true, 'groups');
  return new;
end;
$$;

revoke all on function public.groups_check_coach() from public, anon, authenticated;

create trigger groups_check_coach
  before insert or update of coach_id on public.groups
  for each row execute function public.groups_check_coach();

create table public.schedules (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  weekday smallint not null,
  starts_at time not null,
  ends_at time not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint schedules_weekday_iso check (weekday between 1 and 7),
  constraint schedules_ends_after_starts check (starts_at < ends_at)
);

comment on table public.schedules is
  'Weekly slots of a group (ADR-0010). Times are local America/Bogota (ADR-0011). No rooms (ADR-0036).';
comment on column public.schedules.weekday is
  'ISO 8601 weekday: 1 = Monday ... 7 = Sunday (same as extract(isodow from ...)).';

create index schedules_group_id_idx on public.schedules (group_id);

-- ---------------------------------------------------------------------------
-- settings (ADR-0036: business values are settings, not code)
-- ---------------------------------------------------------------------------

create table public.settings (
  key text primary key,
  value jsonb not null,
  is_public boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,

  constraint settings_key_format check (key ~ '^[a-z][a-z0-9_]*$')
);

comment on table public.settings is
  'Admin-configurable business values (ADR-0036). Admins read/write all; other '
  'authenticated users read only rows with is_public = true.';
comment on column public.settings.is_public is
  'Readable by every authenticated user. Security values (lockout_*) are admin-only.';
comment on column public.settings.updated_by is
  'auth.uid() of the last writer; null for migration seeds and service-role writes.';

-- Validates the value of every known key (integers within their range) and
-- stamps updated_at / updated_by.
create function public.settings_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_min integer;
  v_max integer;
  v_int integer;
begin
  select r.min_value, r.max_value
  into v_min, v_max
  from (values
    ('payment_due_start_day', 1, 31),
    ('payment_due_end_day', 1, 31),
    ('payment_reminder_every_days', 1, null),
    ('payment_reminder_hour', 0, 23),
    ('class_reminder_lead_minutes', 1, null),
    ('receipt_retention_months', 1, null),
    ('personalized_unit_price_cop', 1, null),
    ('lockout_user_max', 1, null),
    ('lockout_ip_max', 1, null),
    ('lockout_window_minutes', 1, null)
  ) as r (key, min_value, max_value)
  where r.key = new.key;

  if found then
    if jsonb_typeof(new.value) <> 'number' then
      raise exception 'settings: % must be an integer', new.key using errcode = '23514';
    end if;
    if new.value::numeric <> trunc(new.value::numeric) then
      raise exception 'settings: % must be an integer', new.key using errcode = '23514';
    end if;
    v_int := new.value::integer;
    if v_int < v_min or (v_max is not null and v_int > v_max) then
      raise exception 'settings: % must be between % and %', new.key, v_min, coalesce(v_max::text, 'any')
        using errcode = '23514';
    end if;
  end if;

  new.updated_at := now();
  new.updated_by := (select auth.uid());
  return new;
end;
$$;

revoke all on function public.settings_before_write() from public, anon, authenticated;

create trigger settings_before_write
  before insert or update on public.settings
  for each row execute function public.settings_before_write();

-- The payment due window must satisfy start <= end. Checked after each statement
-- (constraint trigger, deferrable), so one statement or a deferred transaction can
-- move both days at once.
create function public.settings_check_due_window()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_start integer;
  v_end integer;
begin
  select (s.value)::integer into v_start
  from public.settings s where s.key = 'payment_due_start_day';
  select (s.value)::integer into v_end
  from public.settings s where s.key = 'payment_due_end_day';

  if v_start is not null and v_end is not null and v_start > v_end then
    raise exception 'settings: payment_due_start_day (%) must be <= payment_due_end_day (%)',
      v_start, v_end
      using errcode = '23514';
  end if;

  return null;
end;
$$;

revoke all on function public.settings_check_due_window() from public, anon, authenticated;

create constraint trigger settings_check_due_window
  after insert or update on public.settings
  deferrable initially immediate
  for each row
  when (new.key in ('payment_due_start_day', 'payment_due_end_day'))
  execute function public.settings_check_due_window();

insert into public.settings (key, value, is_public) values
  ('payment_due_start_day', '1', true),
  ('payment_due_end_day', '5', true),
  ('payment_reminder_every_days', '2', true),
  ('payment_reminder_hour', '9', true),
  ('class_reminder_lead_minutes', '60', true),
  ('receipt_retention_months', '12', true),
  ('personalized_unit_price_cop', '45000', true),
  ('lockout_user_max', '5', false),
  ('lockout_ip_max', '30', false),
  ('lockout_window_minutes', '15', false);

comment on column public.settings.value is
  'JSON value. Defaults: payment_due_start_day 1, payment_due_end_day 5 (ADR-0012); '
  'payment_reminder_every_days 2 and payment_reminder_hour 9 (America/Bogota; '
  'confirmed by owner (L49)); class_reminder_lead_minutes 60 (ADR-0036); '
  'receipt_retention_months 12 (ADR-0014); personalized_unit_price_cop 45000 (ADR-0009); '
  'lockout_user_max 5, lockout_ip_max 30, lockout_window_minutes 15 (ADR-0007, S5).';

-- ---------------------------------------------------------------------------
-- breb_keys (ADR-0034)
-- ---------------------------------------------------------------------------

create table public.breb_keys (
  id uuid primary key default gen_random_uuid(),
  label text,
  key text not null unique,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint breb_keys_key_not_blank check (btrim(key) <> '')
);

comment on table public.breb_keys is
  'Bre-B transfer keys shown on the payments screen (ADR-0034). The last active key '
  'cannot be deleted or deactivated (trigger breb_keys_keep_one_active).';

-- Rejects deleting or deactivating the last active key. Locks the active keys first
-- so two concurrent removals cannot both pass the check.
create function public.breb_keys_keep_one_active()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not old.active then
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  if tg_op = 'UPDATE' and new.active then
    return new;
  end if;

  perform 1 from public.breb_keys k where k.active for update;

  if not exists (
    select 1 from public.breb_keys k where k.active and k.id <> old.id
  ) then
    raise exception 'breb_keys: at least one active Bre-B key is required';
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

revoke all on function public.breb_keys_keep_one_active() from public, anon, authenticated;

create trigger breb_keys_keep_one_active
  before update of active or delete on public.breb_keys
  for each row execute function public.breb_keys_keep_one_active();

-- ---------------------------------------------------------------------------
-- Seeds (real business data, every environment)
-- ---------------------------------------------------------------------------

insert into public.disciplines (name, active) values
  ('Gimnasia artística', true),
  ('Porras', false);

insert into public.breb_keys (label, key, active) values
  ('Principal', '@3232940600', true);

-- ---------------------------------------------------------------------------
-- audit_log (append-only)
-- ---------------------------------------------------------------------------

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  at timestamptz not null default now(),

  constraint audit_log_action_not_blank check (btrim(action) <> ''),
  constraint audit_log_entity_not_blank check (btrim(entity) <> '')
);

comment on table public.audit_log is
  'Append-only record of admin writes (ADR-0036 audit log viewer). Rows are written only '
  'by SECURITY DEFINER audit triggers; nobody can update or delete them.';
comment on column public.audit_log.actor_id is
  'auth.uid() of the writer; null for service-role or migration writes. No FK so history survives account deletion.';
comment on column public.audit_log.action is
  'insert | update | delete for table triggers; later features may add domain actions.';
comment on column public.audit_log.entity is 'Table name (e.g. packages).';
comment on column public.audit_log.entity_id is 'Primary key of the row as text (id or key).';
comment on column public.audit_log.details is
  'Row snapshot: {"new": ...} on insert, {"old": ..., "new": ...} on update, {"old": ...} on delete.';

create index audit_log_at_idx on public.audit_log (at desc);
create index audit_log_entity_idx on public.audit_log (entity, entity_id);

-- Rejects every update, delete and truncate, including by the table owner.
create function public.audit_log_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_log is append-only' using errcode = '42501';
end;
$$;

revoke all on function public.audit_log_append_only() from public, anon, authenticated;

create trigger audit_log_no_update_delete
  before update or delete on public.audit_log
  for each row execute function public.audit_log_append_only();

create trigger audit_log_no_truncate
  before truncate on public.audit_log
  for each statement execute function public.audit_log_append_only();

-- Generic row audit for the catalog tables. SECURITY DEFINER because clients have no
-- insert privilege on audit_log.
create function public.audit_row_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row jsonb;
  v_details jsonb;
begin
  if tg_op = 'INSERT' then
    v_row := to_jsonb(new);
    v_details := jsonb_build_object('new', v_row);
  elsif tg_op = 'UPDATE' then
    v_row := to_jsonb(new);
    v_details := jsonb_build_object('old', to_jsonb(old), 'new', v_row);
  else
    v_row := to_jsonb(old);
    v_details := jsonb_build_object('old', v_row);
  end if;

  insert into public.audit_log (actor_id, action, entity, entity_id, details)
  values (
    (select auth.uid()),
    lower(tg_op),
    tg_table_name,
    coalesce(v_row ->> 'id', v_row ->> 'key'),
    v_details
  );

  return null;
end;
$$;

revoke all on function public.audit_row_write() from public, anon, authenticated;

-- Attached after the seeds so the log starts with real admin activity only.
create trigger disciplines_audit after insert or update or delete on public.disciplines
  for each row execute function public.audit_row_write();
create trigger enrollments_audit after insert or update or delete on public.enrollments
  for each row execute function public.audit_row_write();
create trigger packages_audit after insert or update or delete on public.packages
  for each row execute function public.audit_row_write();
create trigger personalized_tiers_audit after insert or update or delete on public.personalized_tiers
  for each row execute function public.audit_row_write();
create trigger groups_audit after insert or update or delete on public.groups
  for each row execute function public.audit_row_write();
create trigger schedules_audit after insert or update or delete on public.schedules
  for each row execute function public.audit_row_write();
create trigger settings_audit after insert or update or delete on public.settings
  for each row execute function public.audit_row_write();
create trigger breb_keys_audit after insert or update or delete on public.breb_keys
  for each row execute function public.audit_row_write();

-- updated_at for the tables that have it (settings stamps its own).
create trigger disciplines_set_updated_at before update on public.disciplines
  for each row execute function public.set_updated_at();
create trigger enrollments_set_updated_at before update on public.enrollments
  for each row execute function public.set_updated_at();
create trigger packages_set_updated_at before update on public.packages
  for each row execute function public.set_updated_at();
create trigger personalized_tiers_set_updated_at before update on public.personalized_tiers
  for each row execute function public.set_updated_at();
create trigger groups_set_updated_at before update on public.groups
  for each row execute function public.set_updated_at();
create trigger schedules_set_updated_at before update on public.schedules
  for each row execute function public.set_updated_at();
create trigger breb_keys_set_updated_at before update on public.breb_keys
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Grants and RLS (ADR-0016). anon: nothing. authenticated: only what the policies
-- allow; only active admins write. service_role keeps full access (bypasses RLS).
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'disciplines', 'enrollments', 'packages', 'personalized_tiers',
    'groups', 'schedules', 'settings', 'breb_keys'
  ] loop
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
    execute format('alter table public.%I enable row level security', t);

    execute format(
      'create policy %I on public.%I for insert to authenticated with check ((select public.is_admin()))',
      t || '_insert_admin', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))',
      t || '_update_admin', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using ((select public.is_admin()))',
      t || '_delete_admin', t);
  end loop;
end;
$$;

-- Group scope helpers for RLS. A group's athletes are those with an enrollment of the
-- same discipline, modality and level (ADR-0010). SECURITY DEFINER so the policies on
-- enrollments, groups, schedules, packages and profiles do not recurse into each
-- other's RLS; empty search_path.

-- The current user (active athlete) has an enrollment in this scope.
create function public.athlete_has_scope(
  p_discipline_id uuid,
  p_modality public.modality,
  p_level smallint
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.current_app_role() = 'athlete'
    and exists (
      select 1
      from public.enrollments e
      where e.athlete_id = (select auth.uid())
        and e.discipline_id = p_discipline_id
        and e.modality = p_modality
        and e.level is not distinct from p_level
    );
$$;

-- The current user (active coach) coaches a group in this scope.
create function public.coach_has_scope(
  p_discipline_id uuid,
  p_modality public.modality,
  p_level smallint
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.current_app_role() = 'coach'
    and exists (
      select 1
      from public.groups g
      where g.coach_id = (select auth.uid())
        and g.discipline_id = p_discipline_id
        and g.modality = p_modality
        and g.level is not distinct from p_level
    );
$$;

-- The current user (active coach) coaches a group the athlete is enrolled in.
create function public.coach_teaches_athlete(p_athlete_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.current_app_role() = 'coach'
    and exists (
      select 1
      from public.enrollments e
      join public.groups g
        on g.discipline_id = e.discipline_id
       and g.modality = e.modality
       and g.level is not distinct from e.level
      where e.athlete_id = p_athlete_id
        and g.coach_id = (select auth.uid())
    );
$$;

revoke all on function public.athlete_has_scope(uuid, public.modality, smallint) from public, anon;
revoke all on function public.coach_has_scope(uuid, public.modality, smallint) from public, anon;
revoke all on function public.coach_teaches_athlete(uuid) from public, anon;
grant execute on function public.athlete_has_scope(uuid, public.modality, smallint) to authenticated, service_role;
grant execute on function public.coach_has_scope(uuid, public.modality, smallint) to authenticated, service_role;
grant execute on function public.coach_teaches_athlete(uuid) to authenticated, service_role;

-- audit_log: admins read; nobody writes directly (triggers only); no update/delete.
revoke all on table public.audit_log from public, anon, authenticated, service_role;
grant select on table public.audit_log to authenticated;
grant select, insert on table public.audit_log to service_role;

alter table public.audit_log enable row level security;

create policy audit_log_select_admin
  on public.audit_log
  for select
  to authenticated
  using ((select public.is_admin()));

-- Read policies.

create policy disciplines_select_authenticated
  on public.disciplines
  for select
  to authenticated
  using (true);

create policy personalized_tiers_select_active_or_admin
  on public.personalized_tiers
  for select
  to authenticated
  using (active or (select public.is_admin()));

create policy settings_select_public_or_admin
  on public.settings
  for select
  to authenticated
  using (is_public or (select public.is_admin()));

create policy breb_keys_select_active_or_admin
  on public.breb_keys
  for select
  to authenticated
  using (active or (select public.is_admin()));

-- Athletes: their own enrollments. Coaches: enrollments matching one of their groups.
create policy enrollments_select
  on public.enrollments
  for select
  to authenticated
  using (
    (select public.is_admin())
    or (
      (select public.current_app_role()) = 'athlete'
      and athlete_id = (select auth.uid())
    )
    or public.coach_has_scope(discipline_id, modality, level)
  );

-- Athletes: active packages matching one of their enrollments.
create policy packages_select
  on public.packages
  for select
  to authenticated
  using (
    (select public.is_admin())
    or (active and public.athlete_has_scope(discipline_id, modality, level))
  );

-- Coaches: their own groups and those groups' schedules. Athletes: the groups matching
-- one of their enrollments and those groups' schedules (ADR-0010 reminders, "Mis clases").
create policy groups_select
  on public.groups
  for select
  to authenticated
  using (
    (select public.is_admin())
    or (
      (select public.current_app_role()) = 'coach'
      and coach_id = (select auth.uid())
    )
    or public.athlete_has_scope(discipline_id, modality, level)
  );

create policy schedules_select
  on public.schedules
  for select
  to authenticated
  using (
    (select public.is_admin())
    or exists (
      select 1
      from public.groups g
      where g.id = schedules.group_id
        and (
          (
            (select public.current_app_role()) = 'coach'
            and g.coach_id = (select auth.uid())
          )
          or public.athlete_has_scope(g.discipline_id, g.modality, g.level)
        )
    )
  );

-- Coaches read the profiles of the athletes enrolled in their groups (same discipline,
-- modality and level). Profiles only; contact/health tables get their own policies.
-- Athletes still read only their own profile (profiles_select_own_or_admin).
create policy profiles_select_coach_athletes
  on public.profiles
  for select
  to authenticated
  using (public.coach_teaches_athlete(id));
