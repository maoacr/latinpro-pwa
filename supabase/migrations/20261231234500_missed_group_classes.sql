-- A group class the athlete missed uses up one of the classes she pays that month.
--
-- ADR-0013  Owner, log L70. Same rule as a missed personalized class (ADR-0037).
--
-- my_class_usage() also returns the classes she was marked absent from. A class nobody has
-- marked counts neither as taken nor as missed (L67).
create or replace function public.my_class_usage(p_month date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_from date := date_trunc('month', p_month)::date;
  v_athlete uuid := (select auth.uid());
begin
  if public.current_app_role() is distinct from 'athlete'::public.app_role then
    raise exception 'my_class_usage: only an athlete' using errcode = '42501';
  end if;
  if v_from is null then
    raise exception 'my_class_usage: a month is required' using errcode = '23514';
  end if;

  return (
    select jsonb_build_object(
      -- Same count as public.athlete_attendance().
      'paidClasses', (
        select coalesce(c.classes_included, c.package_classes_per_month)
        from public.monthly_charges c
        where c.athlete_id = v_athlete and c.period = v_from
      ),
      'takenClasses', count(*) filter (where a.status = 'present'),
      'missedClasses', count(*) filter (where a.status = 'absent')
    )
    from public.attendance a
    where a.athlete_id = v_athlete
      and a.class_date >= v_from
      and a.class_date < v_from + interval '1 month'
  );
end;
$$;

comment on function public.my_class_usage(date) is
  'Athlete: classes she pays in a month (null without a charge), how many she came to and how many she '
  'missed; both use up the paid ones (ADR-0012, ADR-0013).';

notify pgrst, 'reload schema';
