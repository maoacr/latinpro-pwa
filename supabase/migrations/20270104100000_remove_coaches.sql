-- The admin takes a coach out: "Dar de baja" keeps her history and can be undone, "Eliminar"
-- is only for an account that never gave a class (owner, L80).
--
-- ADR-0036  Every change of status has a reason of the same list (L56).
-- ADR-0010  A group always has an active coach, so her groups change hands in the same step.
-- ADR-0038  Booked classes that are lost are confirmed first; the academy cancels them and
--           their credits return.
-- ADR-0014  What an athlete did is never lost because of an account that is deleted.

-- ---------------------------------------------------------------------------
-- Dar de baja
-- ---------------------------------------------------------------------------

-- p_groups: [{"group_id", "coach_id"}], who takes each of her groups.
--   saved | not_found | conflict (she already left)
--   groups   one of her groups has no other active coach in p_groups
--   confirm  the personalized classes that would be cancelled: hers, and the ones of the new
--            coaches at the hours of the groups they take
create function public.retire_coach(
  p_coach_id uuid,
  p_reason_kind public.status_reason_kind,
  p_reason text default null,
  p_groups jsonb default '[]',
  p_confirmed uuid[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := case when p_reason_kind = 'other' then nullif(btrim(p_reason), '') end;
  v_status public.account_status;
  v_before uuid[];
  v_lost uuid[];
  v_classes jsonb;
begin
  perform public.assert_admin('retire_coach');
  if p_reason_kind is null or (p_reason_kind = 'other' and v_reason is null) or char_length(v_reason) > 300 then
    raise exception 'retire_coach: a reason of up to 300 characters is required' using errcode = '23514';
  end if;
  if p_groups is null or jsonb_typeof(p_groups) <> 'array' then
    raise exception 'retire_coach: a list of groups is required' using errcode = '23514';
  end if;

  perform public.lock_agenda();
  select p.status into v_status
  from public.profiles p
  where p.id = p_coach_id and p.role = 'coach'
  for update;
  if v_status is null then
    return jsonb_build_object('status', 'not_found');
  elsif v_status = 'retired' then
    return jsonb_build_object('status', 'conflict');
  end if;

  if exists (
    select 1
    from public.groups g
    where g.coach_id = p_coach_id
      and not exists (
        select 1
        from jsonb_to_recordset(p_groups) as r (group_id uuid, coach_id uuid)
        join public.profiles c on c.id = r.coach_id and c.role = 'coach' and c.status = 'active'
        where r.group_id = g.id and r.coach_id <> p_coach_id
      )
  ) then
    return jsonb_build_object('status', 'groups');
  end if;

  v_before := public.agenda_misfits();
  begin
    update public.groups g
    set coach_id = r.coach_id
    from jsonb_to_recordset(p_groups) as r (group_id uuid, coach_id uuid)
    where g.id = r.group_id and g.coach_id = p_coach_id;

    select coalesce(array_agg(c.id), '{}') into v_lost
    from public.personalized_classes c
    where c.status = 'scheduled' and c.attendance is null
      and c.class_date + c.starts_at > public.bogota_now()
      and (c.coach_id = p_coach_id or (c.id = any (public.agenda_misfits()) and c.id <> all (v_before)));

    if not v_lost <@ coalesce(p_confirmed, '{}') then
      select jsonb_agg(public.personalized_class_json(c) order by c.class_date, c.starts_at) into v_classes
      from public.personalized_classes c
      where c.id = any (v_lost);
      raise exception using errcode = 'LP002';
    end if;

    -- Cancels her own classes (profiles_cancel_agenda) and forgets her devices.
    update public.profiles p
    set status = 'retired', status_reason_kind = p_reason_kind, status_reason = v_reason
    where p.id = p_coach_id;
    -- And the ones of the coaches who take her groups.
    perform public.settle_misfits(v_before, v_lost, 'A esa hora hay una clase de grupo');
  exception
    when sqlstate 'LP002' then
      return jsonb_build_object('status', 'confirm', 'classes', v_classes);
  end;

  insert into public.audit_log (actor_id, action, entity, entity_id, details)
  values ((select auth.uid()), 'coach.retired', 'profiles', p_coach_id::text, jsonb_build_object(
    'previous_status', v_status, 'reason_kind', p_reason_kind, 'reason', v_reason,
    'cancelled_classes', cardinality(v_lost)
  ));
  return jsonb_build_object('status', 'saved');
end;
$$;

comment on function public.retire_coach(uuid, public.status_reason_kind, text, jsonb, uuid[]) is
  'Admin: "Dar de baja" a coach, with a reason and who takes each of her groups (ADR-0036, L80). Asks to '
  'confirm when booked classes are lost. Her history stays and reactivate_coach() brings her back.';
revoke all on function public.retire_coach(uuid, public.status_reason_kind, text, jsonb, uuid[]) from public, anon;
grant execute on function public.retire_coach(uuid, public.status_reason_kind, text, jsonb, uuid[])
  to authenticated, service_role;

-- She comes back with her hours and without groups. Her cancelled classes stay cancelled.
--   saved | not_found | conflict (already active)
create function public.reactivate_coach(p_coach_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.profiles;
begin
  perform public.assert_admin('reactivate_coach');
  select p.* into v_old from public.profiles p where p.id = p_coach_id and p.role = 'coach' for update;
  if v_old.id is null then
    return jsonb_build_object('status', 'not_found');
  elsif v_old.status = 'active' then
    return jsonb_build_object('status', 'conflict');
  end if;

  update public.profiles p
  set status = 'active', status_reason_kind = null, status_reason = null
  where p.id = p_coach_id;
  insert into public.audit_log (actor_id, action, entity, entity_id, details)
  values ((select auth.uid()), 'coach.reactivated', 'profiles', p_coach_id::text, jsonb_build_object(
    'previous_status', v_old.status, 'previous_reason_kind', v_old.status_reason_kind,
    'previous_reason', v_old.status_reason
  ));
  return jsonb_build_object('status', 'saved');
end;
$$;

comment on function public.reactivate_coach(uuid) is 'Admin: gives a coach her access back (ADR-0036, L80).';
revoke all on function public.reactivate_coach(uuid) from public, anon;
grant execute on function public.reactivate_coach(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Eliminar
-- ---------------------------------------------------------------------------

-- Why a coach cannot be deleted; null when she can.
--   history  she marked attendance once, or has a personalized class, also a cancelled one:
--            the athlete still reads with whom it was
--   groups   she still has groups
create function public.coach_deletion_block(p_coach_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin('coach_deletion_block');
  if exists (select 1 from public.personalized_classes c where c.coach_id = p_coach_id)
     or exists (select 1 from public.attendance a where a.marked_by = p_coach_id)
     -- A mark the admin corrected later is no longer hers in the table.
     or exists (select 1 from public.audit_log l where l.entity = 'attendance' and l.actor_id = p_coach_id) then
    return 'history';
  elsif exists (select 1 from public.groups g where g.coach_id = p_coach_id) then
    return 'groups';
  end if;
  return null;
end;
$$;

comment on function public.coach_deletion_block(uuid) is
  'Admin: why a coach cannot be deleted (history, groups), or null (L80).';
revoke all on function public.coach_deletion_block(uuid) from public, anon;
grant execute on function public.coach_deletion_block(uuid) to authenticated, service_role;

-- Deletes the account and everything that is only hers: personal data, hours, notices and
-- devices. The file of her photo is deleted by the app. The audit keeps her name.
--   deleted | not_found | history | groups
create function public.delete_coach(p_coach_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_coach public.profiles;
  v_block text;
begin
  perform public.assert_admin('delete_coach');
  -- Nobody can give her a group or a class from here on: both reference this row.
  select p.* into v_coach from public.profiles p where p.id = p_coach_id and p.role = 'coach' for update;
  if v_coach.id is null then
    return jsonb_build_object('status', 'not_found');
  end if;
  v_block := public.coach_deletion_block(p_coach_id);
  if v_block is not null then
    return jsonb_build_object('status', v_block);
  end if;

  delete from auth.users u where u.id = p_coach_id;
  insert into public.audit_log (actor_id, action, entity, entity_id, details)
  values ((select auth.uid()), 'coach.deleted', 'profiles', p_coach_id::text, jsonb_build_object(
    'username', v_coach.username, 'first_name', v_coach.first_name, 'first_surname', v_coach.first_surname
  ));
  return jsonb_build_object('status', 'deleted');
end;
$$;

comment on function public.delete_coach(uuid) is
  'Admin: deletes for good a coach without history or groups, created by mistake or as a test (L80).';
revoke all on function public.delete_coach(uuid) from public, anon;
grant execute on function public.delete_coach(uuid) to authenticated, service_role;

notify pgrst, 'reload schema';
