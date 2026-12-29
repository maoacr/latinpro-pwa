-- Level history follow-ups (S11; ADR-0036 resolved in log L56, ADR-0028).
--
-- ADR-0036  L56: a daily job at 00:01 (America/Bogota) applies scheduled level changes on
--           their effective date; "Aplica desde" cannot be earlier than the athlete's
--           registration date; the admin can cancel a "Programado" change (confirmation,
--           audited); deactivating coaches and admins also requires a listed reason.
-- ADR-0028  Scheduled jobs run with Supabase pg_cron; jobs are idempotent and logged.
-- ADR-0011  Dates are local America/Bogota (no daylight saving: UTC-5 all year).
--
-- Extends 20261228210000_status_reasons_level_history.sql (S10).

-- ---------------------------------------------------------------------------
-- "Aplica desde" is never earlier than the athlete's registration date
-- ---------------------------------------------------------------------------

-- Registration date = the day (America/Bogota) her profile was created. SECURITY DEFINER
-- so the rule holds whoever writes the entry (admin session or service role).
create function public.enrollment_level_history_check_registration()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_registered date;
begin
  select (p.created_at at time zone 'America/Bogota')::date
  into v_registered
  from public.enrollments e
  join public.profiles p on p.id = e.athlete_id
  where e.id = new.enrollment_id;

  if v_registered is not null and new.effective_from < v_registered then
    raise exception 'enrollment_level_history: effective_from % cannot be earlier than the athlete registration date %',
      new.effective_from, v_registered
      using errcode = '23514',
            detail = format('registration_date=%s', v_registered),
            hint = 'Choose an "Aplica desde" date on or after the registration date.';
  end if;

  return new;
end;
$$;

revoke all on function public.enrollment_level_history_check_registration() from public, anon, authenticated;

create trigger enrollment_level_history_check_registration
  before insert or update of effective_from, enrollment_id on public.enrollment_level_history
  for each row execute function public.enrollment_level_history_check_registration();

-- ---------------------------------------------------------------------------
-- Daily job: apply scheduled level changes on their effective date
-- ---------------------------------------------------------------------------

-- Moves every enrollment whose current history entry (current_enrollment_level) differs
-- from its modality/level, and logs each move in audit_log (actor null: the system).
-- Idempotent: a second run finds nothing to move. An entry whose modality the athlete
-- already holds in the discipline is skipped with a warning (the rest still apply).
create function public.apply_scheduled_level_changes()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row record;
  v_applied integer := 0;
begin
  for v_row in
    select e.id, e.athlete_id, e.modality as old_modality, e.level as old_level,
           c.id as history_id, c.modality, c.level, c.effective_from
    from public.enrollments e
    cross join lateral public.current_enrollment_level(e.id) c
    where c.id is not null
      and (e.modality, e.level) is distinct from (c.modality, c.level)
    order by e.id
  loop
    begin
      update public.enrollments
      set modality = v_row.modality, level = v_row.level
      where id = v_row.id;

      insert into public.audit_log (actor_id, action, entity, entity_id, details)
      values (
        null,
        'level.scheduled_applied',
        'enrollments',
        v_row.id::text,
        jsonb_build_object(
          'athlete_id', v_row.athlete_id,
          'history_id', v_row.history_id,
          'effective_from', v_row.effective_from,
          'old', jsonb_build_object('modality', v_row.old_modality, 'level', v_row.old_level),
          'new', jsonb_build_object('modality', v_row.modality, 'level', v_row.level)
        )
      );
      v_applied := v_applied + 1;
    exception
      when unique_violation then
        raise warning 'apply_scheduled_level_changes: enrollment % skipped: %', v_row.id, sqlerrm;
    end;
  end loop;

  return v_applied;
end;
$$;

comment on function public.apply_scheduled_level_changes() is
  'Daily job (pg_cron, 00:01 America/Bogota): moves each enrollment to its current level '
  'history entry and audits it as level.scheduled_applied. Idempotent (ADR-0028, ADR-0036).';

revoke all on function public.apply_scheduled_level_changes() from public, anon, authenticated;
grant execute on function public.apply_scheduled_level_changes() to service_role;

-- pg_cron (Supabase installs it in pg_catalog; jobs live in the cron schema).
create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;

-- pg_cron runs in UTC: 00:01 America/Bogota (UTC-5, no DST) = 05:01 UTC.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'apply-scheduled-level-changes') then
    perform cron.unschedule('apply-scheduled-level-changes');
  end if;
end;
$$;

select cron.schedule(
  'apply-scheduled-level-changes',
  '1 5 * * *',
  'select public.apply_scheduled_level_changes()'
);

-- ---------------------------------------------------------------------------
-- Cancel a scheduled ("Programado") level change
-- ---------------------------------------------------------------------------

-- Only an active admin (her session: auth.uid()) cancels, and only an entry effective
-- after today (America/Bogota); past and current entries stay. Audited with the admin
-- as actor (the history audit trigger also logs the delete).
--   42501  caller is not an active admin
--   P0002  unknown entry
--   23514  the entry is not scheduled (effective today or earlier)
create function public.cancel_scheduled_level_change(p_entry_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entry public.enrollment_level_history;
  v_athlete_id uuid;
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'cancel_scheduled_level_change: only an admin can cancel a scheduled level change'
      using errcode = '42501';
  end if;

  select h.* into v_entry
  from public.enrollment_level_history h
  where h.id = p_entry_id
  for update;

  if v_entry.id is null then
    raise exception 'cancel_scheduled_level_change: level history entry % not found', p_entry_id
      using errcode = 'P0002';
  end if;

  if v_entry.effective_from <= (now() at time zone 'America/Bogota')::date then
    raise exception 'cancel_scheduled_level_change: only a scheduled (future) level change can be cancelled'
      using errcode = '23514';
  end if;

  v_athlete_id := public.enrollment_athlete_id(v_entry.enrollment_id);

  delete from public.enrollment_level_history where id = v_entry.id;

  insert into public.audit_log (actor_id, action, entity, entity_id, details)
  values (
    (select auth.uid()),
    'level.scheduled_cancelled',
    'profiles',
    v_athlete_id::text,
    jsonb_build_object(
      'history_id', v_entry.id,
      'enrollment_id', v_entry.enrollment_id,
      'modality', v_entry.modality,
      'level', v_entry.level,
      'effective_from', v_entry.effective_from
    )
  );
end;
$$;

comment on function public.cancel_scheduled_level_change(uuid) is
  'Admin cancels a scheduled ("Programado") level history entry; past/current entries '
  'cannot be cancelled. Audited as level.scheduled_cancelled (ADR-0036, L56).';

revoke all on function public.cancel_scheduled_level_change(uuid) from public, anon;
grant execute on function public.cancel_scheduled_level_change(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Staff deactivation requires a listed reason too
-- ---------------------------------------------------------------------------

-- Existing non-active staff without a kind become "Otro" keeping their text.
update public.profiles
set status_reason_kind = 'other',
    status_reason = coalesce(nullif(btrim(status_reason), ''), 'Sin motivo registrado')
where status <> 'active'
  and status_reason_kind is null;

alter table public.profiles drop constraint profiles_status_reason_kind_rule;
alter table public.profiles
  add constraint profiles_status_reason_kind_rule check (
    case
      when status = 'active' then status_reason_kind is null
      else status_reason_kind is not null
    end
  );

comment on column public.profiles.status_reason_kind is
  'Reason of the inactive/retired status (ADR-0036): required for every non-active account '
  '(athletes, coaches and admins, L56), null when active.';

notify pgrst, 'reload schema';
