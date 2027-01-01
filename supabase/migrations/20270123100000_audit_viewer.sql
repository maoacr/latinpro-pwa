-- "Auditoría" (ADR-0036, L99): what the audit log keeps, ready to be read by an admin.
--
-- The log has one row per row that changed, so one step of a person leaves several. This function
-- puts together the ones of the same transaction about the same thing, leaves out the ones that
-- say nothing new, and adds the names. It changes nothing of the log: it stays append-only.

create function public.audit_entries(
  p_area text default null,        -- section of the admin; null for all
  p_people uuid[] default null,    -- changes made by them or about them; null for everybody
  p_from date default null,        -- days of the academy, both included
  p_to date default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_entries jsonb;
  v_ids uuid[];
  v_limit integer := least(greatest(p_limit, 0), 200);
  v_last date := least(p_to, (now() at time zone 'America/Bogota')::date + 1);
  v_days integer;
  v_from date;
begin
  if not public.is_admin() then
    raise exception 'audit_entries: only an admin' using errcode = '42501';
  end if;

  -- The log only grows, and what somebody wants is almost always recent: it looks at a month, and
  -- further back only when that does not fill the page.
  foreach v_days in array array[31, 366, null] loop
    v_from := greatest(p_from, v_last - v_days);

    with facts as (
      select l.id, l.at, l.actor_id, l.action, l.entity, l.entity_id,
        l.details,
        coalesce(l.details -> 'new', l.details -> 'old', l.details) as item
      from public.audit_log l
      where (v_from is null or l.at >= v_from::timestamp at time zone 'America/Bogota')
        and (p_to is null or l.at < (p_to + 1)::timestamp at time zone 'America/Bogota')
        -- Saved again without changing anything.
        and not (
          l.action = 'update'
          and (l.details -> 'old') - '{created_at,created_by,updated_at,updated_by,mark_id,marked_at,marked_by}'::text[]
            = (l.details -> 'new') - '{created_at,created_by,updated_at,updated_by,mark_id,marked_at,marked_by}'::text[]
        )
    ),
    themed as (
      select f.id, f.at, f.actor_id, t.theme, t.about,
        -- now() is the same in the whole transaction. The marks of a class arrive one by one, as
        -- they are tapped: the ones of a day are one step.
        case when f.entity = 'attendance' then date_trunc('day', f.at, 'America/Bogota') else f.at end as step
      from facts f
      left join public.profiles p
        on f.entity = 'profiles' and p.id::text = f.entity_id  -- other rows have ids that are not uuids
      -- Deleting a group also takes its athletes and its cancelled classes out.
      cross join lateral (
        select f.action = 'delete' and f.entity in ('athlete_group_memberships', 'cancelled_group_classes') and exists (
          select 1 from public.audit_log g
          where g.at = f.at and g.entity = 'groups' and g.action = 'delete' and g.entity_id = f.item ->> 'group_id'
        ) as with_group
      ) d
      cross join lateral (
        select
          case
            when d.with_group or f.entity in ('groups', 'schedules') then 'group'
            when f.entity in ('enrollments', 'enrollment_level_history') or f.action like 'level.%' then 'level'
            when f.entity in ('weekly_hours', 'coaches_without_personalized') then 'hours'
            when f.entity in ('hours_exceptions', 'cancelled_group_classes') then 'closure'
            when f.entity = 'settings' and f.entity_id = 'personalized_unit_price_cop' then 'unit_price'
            when f.entity in ('settings', 'payment_due_days') then 'settings'
            when f.action ~ '^(personal_data|health_data|guardian)\.' then 'personal_data'
            when f.entity = 'profiles' then 'account'
            else f.entity
          end as theme,
          case
            when d.with_group or f.entity = 'schedules' then f.item ->> 'group_id'
            when f.entity = 'enrollment_level_history' or f.action = 'level.scheduled_cancelled'
              then f.item ->> 'enrollment_id'
            when f.entity = 'weekly_hours' then f.item ->> 'coach_id'
            when f.entity = 'attendance' then concat_ws(' ', f.item ->> 'group_id', f.item ->> 'class_date', f.item ->> 'starts_at')
            when f.entity in (
              'athlete_group_memberships', 'personalized_credit_entries', 'personalized_classes', 'hours_exceptions',
              'cancelled_group_classes', 'settings', 'payment_due_days', 'breb_keys'
            ) then null
            when f.entity = 'plan_selections' then f.item ->> 'athlete_id'
            else f.entity_id
          end as about
      ) t
      cross join lateral (
        select case
          when f.entity in ('payments', 'monthly_charges') then 'payments'
          when f.entity = 'attendance' then 'attendance'
          when f.entity in ('personalized_classes', 'personalized_credit_entries') then 'personalized'
          when f.entity in ('packages', 'personalized_tiers') or t.theme = 'unit_price' then 'packages'
          when f.entity in ('documents', 'requested_documents') then 'documents'
          when t.theme in ('hours', 'closure') and (f.item ? 'coach_id' and f.item ->> 'coach_id' is not null
            or f.entity = 'coaches_without_personalized') then 'coaches'
          when t.theme in ('group', 'hours', 'closure') then 'schedules'
          when t.theme in ('level', 'athlete_group_memberships', 'plan_selections') then 'athletes'
          -- By the role of the account; one that was deleted only has the name of the action.
          when f.entity = 'profiles' then case coalesce(p.role::text, split_part(f.action, '.', 1))
            when 'athlete' then 'athletes' when 'coach' then 'coaches' else 'settings' end
          when f.entity in ('settings', 'payment_due_days', 'breb_keys', 'disciplines') then 'settings'
        end as area
      ) a
      where (p_area is null or a.area = p_area)
        and (p_people is null or f.actor_id = any (p_people) or exists (
          select 1
          from unnest(array[
            case when f.entity in ('profiles', 'documents', 'coaches_without_personalized') then f.entity_id end,
            f.details ->> 'athlete_id',
            f.details #>> '{old,athlete_id}', f.details #>> '{new,athlete_id}',
            f.details #>> '{old,coach_id}', f.details #>> '{new,coach_id}'
          ]) as x (person)
          where x.person = any (p_people::text[])
        ))
        -- The server writes the level of an athlete without a session, and right after it the row
        -- that says who did it. That one is enough.
        and not (
          f.actor_id is null and f.entity in ('enrollments', 'enrollment_level_history') and exists (
            select 1 from public.audit_log w
            where w.at >= f.at and w.at < f.at + interval '1 minute' and w.entity = 'profiles'
              and w.action in ('athlete.created', 'athlete.enrollment_added', 'athlete.enrollment_changed')
              and (
                w.details ->> 'enrollment_id' = coalesce(f.item ->> 'enrollment_id', f.entity_id)
                or (w.action = 'athlete.created' and w.entity_id = coalesce(f.item ->> 'athlete_id', w.entity_id))
              )
          )
        )
        -- A credit follows from a payment or a class of the same step.
        and not (
          f.entity = 'personalized_credit_entries' and exists (
            select 1 from public.audit_log w
            where w.at = f.at and w.entity in ('payments', 'personalized_classes')
          )
        )
        -- What goes away with the account of a coach.
        and not (
          f.action = 'delete' and f.entity in ('weekly_hours', 'hours_exceptions', 'coaches_without_personalized')
          and exists (
            select 1 from public.audit_log w
            where w.at = f.at and w.action = 'coach.deleted' and w.entity_id = coalesce(f.item ->> 'coach_id', f.entity_id)
          )
        )
    ),
    page as (
      select max(t.id) as id, max(t.at) as at, t.actor_id, t.theme, array_agg(t.id order by t.id) as rows
      from themed t
      group by t.step, t.actor_id, t.theme, t.about
      order by 2 desc, 1 desc
      limit v_limit offset greatest(p_offset, 0)
    )
    select coalesce(jsonb_agg(
      jsonb_build_object('id', e.id, 'at', e.at, 'actorId', e.actor_id, 'theme', e.theme, 'changes', (
        select jsonb_agg(
          -- Where a receipt is stored is of no use here.
          jsonb_build_object('action', l.action, 'entity', l.entity, 'entityId', l.entity_id, 'details', l.details - 'receipt_path')
          order by l.id
        )
        from public.audit_log l
        where l.id = any (e.rows)
      ))
      order by e.at desc, e.id desc
    ), '[]')
    into v_entries
    from page e;

    exit when v_days is null or v_from = p_from or jsonb_array_length(v_entries) = v_limit;
  end loop;

  -- Every id of the page that can have a name.
  select coalesce(array_agg(distinct m.id[1]::uuid), '{}') into v_ids
  from regexp_matches(
    v_entries::text, '"([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})"', 'g'
  ) as m (id);

  return jsonb_build_object(
    'entries', v_entries,
    'names', coalesce((
      select jsonb_object_agg(n.id, n.name)
      from (
        select p.id, public.profile_short_name(p.id) as name from public.profiles p where p.id = any (v_ids)
        union all
        select g.id, g.name from public.groups g where g.id = any (v_ids)
        union all
        select k.id, k.name from public.packages k where k.id = any (v_ids)
        union all
        select s.id, s.name from public.disciplines s where s.id = any (v_ids)
        union all
        -- A row of the history of a level only has the enrollment.
        select e.id, public.profile_short_name(e.athlete_id) from public.enrollments e where e.id = any (v_ids)
        union all
        -- What does not exist any more keeps the name it had.
        (select distinct on (l.entity_id) l.entity_id::uuid,
          coalesce(l.details #>> '{old,name}', concat_ws(' ', l.details ->> 'first_name', l.details ->> 'first_surname'))
        from public.audit_log l
        where l.entity in ('groups', 'packages', 'profiles') and l.action in ('delete', 'coach.deleted')
          and l.entity_id = any (v_ids::text[])
        order by l.entity_id, l.id desc)
      ) n
    ), '{}'),
    -- Porras is stored as Recreativo and has no levels (L65).
    'withoutLevels', coalesce((select jsonb_agg(s.id) from public.disciplines s where not s.has_levels), '[]')
  );
end;
$$;

comment on function public.audit_entries(text, uuid[], date, date, integer, integer) is
  'Admin: the audit log by steps, last first, with the names of what it mentions (ADR-0036, L99). '
  'Filters by section, by people (who did it or whom it is about) and by day of Bogotá.';
revoke all on function public.audit_entries(text, uuid[], date, date, integer, integer) from public, anon;
grant execute on function public.audit_entries(text, uuid[], date, date, integer, integer) to authenticated, service_role;

notify pgrst, 'reload schema';
