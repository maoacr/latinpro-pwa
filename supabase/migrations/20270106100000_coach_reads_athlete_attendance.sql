-- The attendance of an athlete, also for her coach.
--
-- ADR-0036  The coach sees contact, emergency, health and attendance of her athletes, not payments.
-- ADR-0013  "Asistencias del mes" counts the classes of the month that pays for them.
--
-- athlete_attendance() was only for admins. A coach now calls it for an athlete who is today
-- in one of her groups (coach_teaches_athlete), and gets only the classes of the groups she
-- leads. The classes the athlete pays are part of her payments: a coach always gets null.
-- The answer of an admin does not change.
create or replace function public.athlete_attendance(p_athlete_id uuid, p_month date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_is_admin boolean := public.is_admin();
  v_from date := date_trunc('month', p_month)::date;
  v_to date := (v_from + interval '1 month - 1 day')::date;
  v_today date := public.bogota_date(now());
begin
  if not v_is_admin and not public.coach_teaches_athlete(p_athlete_id) then
    raise exception 'athlete_attendance: only an admin or her coach' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'paidClasses', (
      select coalesce(c.classes_included, c.package_classes_per_month)
      from public.monthly_charges c
      where v_is_admin and c.athlete_id = p_athlete_id and c.period = v_from
    ),
    'classes', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'groupId', k.group_id,
          'groupName', k.group_name,
          'date', k.class_date,
          'startsAt', to_char(k.starts_at, 'HH24:MI'),
          'status', k.status,
          'markedAt', k.marked_at,
          'markedBy', public.profile_short_name(k.marked_by)
        )
        order by k.class_date desc, k.starts_at desc, k.group_name
      )
      from (
        select a.group_id, coalesce(g.name, a.group_name) as group_name,
               a.class_date, a.starts_at, a.status, a.marked_at, a.marked_by
        from public.attendance a
        left join public.groups g on g.id = a.group_id
        where a.athlete_id = p_athlete_id and a.counts_on between v_from and v_to
          and (v_is_admin or g.coach_id = (select auth.uid()))
        union all
        select c.group_id, g.name, c.class_date, c.starts_at, null, null, null
        from public.attendance_classes(v_from, v_today) c
        join public.groups g on g.id = c.group_id
        where c.counts_on between v_from and v_to
          and (v_is_admin or g.coach_id = (select auth.uid()))
          and public.in_group_on(p_athlete_id, c.group_id, c.class_date)
          and not exists (
            select 1 from public.attendance a
            where a.athlete_id = p_athlete_id and a.group_id = c.group_id
              and a.class_date = c.class_date and a.starts_at = c.starts_at
          )
      ) k
    ), '[]'::jsonb)
  );
end;
$$;

comment on function public.athlete_attendance(uuid, date) is
  'Classes of an athlete in a month up to today, with her marks (ADR-0013). Admin: every group, and the '
  'classes she pays that month. Coach: only athletes who are in one of her groups today, only the '
  'classes of her groups and never the paid ones (ADR-0036).';

notify pgrst, 'reload schema';
