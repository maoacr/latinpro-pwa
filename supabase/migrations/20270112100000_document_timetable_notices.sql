-- Two more notices (owner, L91): the academy asks for a new document, and the timetable of a
-- group changes.
--
-- ADR-0010  A group has weekly slots, a coach and its athletes.
-- ADR-0033  Two lists of requested documents, one of the athletes and one of the coaches.
-- ADR-0039  A notice is written in the same transaction as the change it tells.
--
-- An admin rarely changes one thing: she writes a list of documents, or saves a timetable and
-- corrects it. So both wait a few minutes after the last change (notice_settle_time), and what
-- changes meanwhile goes in the same notice, or takes it away. The notification center has it
-- at once.
--
-- The new kinds are only named inside plpgsql bodies: a value added to an enum cannot be used
-- in the transaction that adds it.

alter type public.notice_kind add value 'document_requested';
alter type public.notice_kind add value 'group_timetable_changed';

create function public.notice_settle_time()
returns interval
language sql
immutable
set search_path = ''
as $$ select interval '5 minutes'; $$;

comment on function public.notice_settle_time() is
  'How long a notice that may still change waits after its last change before it goes to the phone (ADR-0039).';
revoke all on function public.notice_settle_time() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Requested documents: {"documents": [{"id", "name"}]}
-- ---------------------------------------------------------------------------

-- Tells the active athletes, or coaches, who still have to deliver it. Who was told of it in the
-- last day is not told again: "Dejar de pedir" and "Volver a pedir" is how a slip is undone.
create function public.tell_requested_document(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.requested_documents;
  v_document jsonb;
begin
  select r.* into v_request from public.requested_documents r where r.id = p_request_id;
  v_document := jsonb_build_array(jsonb_build_object('id', v_request.id, 'name', v_request.name));

  with people as (
    select p.id
    from public.profiles p
    where p.role = v_request.audience and p.status = 'active'
      and not exists (select 1 from public.documents d where d.owner_id = p.id and d.request_id = p_request_id)
      and not exists (
        select 1 from public.notices n
        where n.profile_id = p.id and n.kind = 'document_requested' and n.created_at > now() - interval '1 day'
          and n.data -> 'documents' @> jsonb_build_array(jsonb_build_object('id', p_request_id))
      )
  ),
  joined as (
    update public.notices n
    set data = jsonb_build_object('documents', n.data -> 'documents' || v_document),
        created_at = now(), read_at = null, push_after = now() + public.notice_settle_time()
    from people
    where n.profile_id = people.id and n.kind = 'document_requested' and n.push_status = 'pending'
    returning n.profile_id
  )
  insert into public.notices (profile_id, kind, data, event_key, push_after)
  select people.id, 'document_requested', jsonb_build_object('documents', v_document),
         'document_requested:' || gen_random_uuid(), now() + public.notice_settle_time()
  from people
  where people.id not in (select joined.profile_id from joined);
end;
$$;

-- Takes a document out of the notices that have not gone out: of one person, or of everybody.
create function public.untell_requested_document(p_request_id uuid, p_profile_id uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  with rest as (
    select n.id, jsonb_agg(item.value order by item.position) filter (where item.value ->> 'id' <> p_request_id::text) as documents
    from public.notices n
    cross join lateral jsonb_array_elements(n.data -> 'documents') with ordinality as item (value, position)
    where n.kind = 'document_requested' and n.push_status = 'pending'
      and (p_profile_id is null or n.profile_id = p_profile_id)
      and n.data -> 'documents' @> jsonb_build_array(jsonb_build_object('id', p_request_id))
    group by n.id
  ),
  emptied as (
    delete from public.notices n using rest
    where n.id = rest.id and rest.documents is null and n.push_status = 'pending'
  )
  update public.notices n
  set data = jsonb_build_object('documents', rest.documents)
  from rest
  where n.id = rest.id and rest.documents is not null and n.push_status = 'pending';
end;
$$;

create function public.requested_documents_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.active then
      perform public.tell_requested_document(new.id);
    end if;
    return null;
  end if;

  -- A corrected name is not news: the notices already written say the right one.
  if new.name <> old.name then
    update public.notices n
    set data = jsonb_build_object('documents', (
      select jsonb_agg(
        case when item.value ->> 'id' = new.id::text then jsonb_build_object('id', new.id, 'name', new.name) else item.value end
        order by item.position
      )
      from jsonb_array_elements(n.data -> 'documents') with ordinality as item (value, position)
    ))
    where n.kind = 'document_requested'
      and n.data -> 'documents' @> jsonb_build_array(jsonb_build_object('id', new.id));
  end if;

  if new.active and not old.active then
    perform public.tell_requested_document(new.id);
  elsif old.active and not new.active then
    perform public.untell_requested_document(new.id);
  end if;
  return null;
end;
$$;

create trigger requested_documents_notify
  after insert or update of name, active on public.requested_documents
  for each row execute function public.requested_documents_notify();

-- Delivered before the phone was told: there is nothing left to ask.
create function public.documents_untell()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.untell_requested_document(new.request_id, new.owner_id);
  return null;
end;
$$;

create trigger documents_untell
  after insert on public.documents
  for each row execute function public.documents_untell();

revoke all on function public.tell_requested_document(uuid) from public, anon, authenticated;
revoke all on function public.untell_requested_document(uuid, uuid) from public, anon, authenticated;
revoke all on function public.requested_documents_notify() from public, anon, authenticated;
revoke all on function public.documents_untell() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Timetable of a group: {"groupId", "groupName", "slots", "was"}
-- ---------------------------------------------------------------------------

-- Whoever is in a group on a date or enters it later, and its coach.
create function public.group_people_from(p_group_id uuid, p_date date)
returns setof uuid
language sql
stable
set search_path = ''
as $$
  select m.athlete_id
  from public.athlete_group_memberships m
  where m.group_id = p_group_id and (m.to_date is null or m.to_date >= p_date)
  union
  select g.coach_id from public.groups g where g.id = p_group_id;
$$;

revoke all on function public.group_people_from(uuid, date) from public, anon, authenticated;

-- save_group takes out the slots that go and then adds the new ones, each in its statement. The
-- first one writes the notice with the timetable as it was, and the next ones, also of another
-- save before it goes out, only bring it up to date. Back to how it was, there is no notice.
--
-- Only days and hours: the name, the levels and the coach of a group are not in its slots. A
-- group that had none is new, and nobody is told of it.
create function public.schedules_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_group record;
begin
  for v_group in
    with slot as (
      select s.id, s.group_id, s.weekday, s.starts_at, s.ends_at, true as stands
      from public.schedules s
      where s.group_id in (select c.group_id from changed c)
      union all
      select c.id, c.group_id, c.weekday, c.starts_at, c.ends_at, false from changed c where tg_op = 'DELETE'
    ),
    item as (
      select slot.*,
             jsonb_build_object(
               'weekday', slot.weekday,
               'startsAt', to_char(slot.starts_at, 'HH24:MI'), 'endsAt', to_char(slot.ends_at, 'HH24:MI')
             ) as value,
             tg_op = 'DELETE' or slot.id not in (select c.id from changed c) as stood
      from slot
    )
    -- Deleting a group deletes its slots too: there is no timetable left to tell.
    select g.id, g.name,
           coalesce(jsonb_agg(i.value order by i.weekday, i.starts_at) filter (where i.stands), '[]') as slots,
           coalesce(jsonb_agg(i.value order by i.weekday, i.starts_at) filter (where i.stood), '[]') as was
    from item i
    join public.groups g on g.id = i.group_id
    group by g.id, g.name
  loop
    with people as (
      select p.id
      from public.group_people_from(v_group.id, public.bogota_date(now())) as person (id)
      join public.profiles p on p.id = person.id and p.status = 'active' and p.id is distinct from (select auth.uid())
    ),
    joined as (
      update public.notices n
      set data = n.data || jsonb_build_object('groupName', v_group.name, 'slots', v_group.slots),
          created_at = now(), read_at = null, push_after = now() + public.notice_settle_time()
      from people
      where n.profile_id = people.id and n.kind = 'group_timetable_changed' and n.push_status = 'pending'
        and n.data ->> 'groupId' = v_group.id::text
      returning n.profile_id
    )
    insert into public.notices (profile_id, kind, data, event_key, push_after)
    select people.id, 'group_timetable_changed',
           jsonb_build_object('groupId', v_group.id, 'groupName', v_group.name, 'slots', v_group.slots, 'was', v_group.was),
           'group_timetable_changed:' || gen_random_uuid(), now() + public.notice_settle_time()
    from people
    where v_group.was <> '[]' and people.id not in (select joined.profile_id from joined);

    delete from public.notices n
    where n.kind = 'group_timetable_changed' and n.push_status = 'pending'
      and n.data ->> 'groupId' = v_group.id::text and n.data -> 'slots' = n.data -> 'was';
  end loop;
  return null;
end;
$$;

revoke all on function public.schedules_notify() from public, anon, authenticated;

create trigger schedules_notify_insert
  after insert on public.schedules
  referencing new table as changed
  for each statement execute function public.schedules_notify();
create trigger schedules_notify_delete
  after delete on public.schedules
  referencing old table as changed
  for each statement execute function public.schedules_notify();

-- ---------------------------------------------------------------------------
-- Sending
-- ---------------------------------------------------------------------------

-- As in 20270103100000, and it also forgets the timetable of a group she is no longer in, or
-- that is gone: groups are often put in order all at once.
create or replace function public.settle_notices_without_push()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Cancelled or moved between the reminder and its sending.
  delete from public.notices n
  where n.push_status = 'pending' and n.kind = 'class_reminder' and not public.reminded_class_stands(n);
  delete from public.notices n
  where n.push_status = 'pending' and n.kind = 'group_timetable_changed'
    and n.profile_id not in (
      select person.id
      from public.group_people_from((n.data ->> 'groupId')::uuid, public.bogota_date(now())) as person (id)
    );

  update public.notices n
  set push_status = case
        when p.status <> 'active' or n.created_at < now() - interval '12 hours'
          or (n.kind = 'class_reminder'
              and (n.data ->> 'date')::date + (n.data ->> 'startsAt')::time <= public.bogota_now()) then 'skipped'
        when n.push_attempts >= 3 then 'failed'
        else 'no_device'
      end::public.notice_push_status,
      pushed_at = now()
  from public.profiles p
  where p.id = n.profile_id
    and n.push_status in ('pending', 'sending') and n.push_after <= now()
    and (
      p.status <> 'active'
      or n.created_at < now() - interval '12 hours'
      or n.push_attempts >= 3
      or (n.kind = 'class_reminder'
          and (n.data ->> 'date')::date + (n.data ->> 'startsAt')::time <= public.bogota_now())
      or not exists (select 1 from public.push_subscriptions s where s.profile_id = n.profile_id)
    );
end;
$$;

notify pgrst, 'reload schema';
