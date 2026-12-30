-- Reads of the "Inicio" screens that the tables alone do not give: the classes an athlete
-- has taken this month, and which athletes need the attention of the admin.
--
-- ADR-0012  The athlete sees her classes bought, taken and remaining.
-- ADR-0013  "Clases tomadas" are the classes she came to, of the ones she pays that month.
--           Who marked each class, and which ones, stays with the coach and the admin.
-- ADR-0021  Every athlete accepts the current terms; an account is of a minor unless the
--           admin says otherwise.

-- Only the two totals, and only her own.
create function public.my_class_usage(p_month date)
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

  return jsonb_build_object(
    -- Same count as public.athlete_attendance().
    'paidClasses', (
      select coalesce(c.classes_included, c.package_classes_per_month)
      from public.monthly_charges c
      where c.athlete_id = v_athlete and c.period = v_from
    ),
    'takenClasses', (
      select count(*)
      from public.attendance a
      where a.athlete_id = v_athlete
        and a.status = 'present'
        and a.class_date >= v_from
        and a.class_date < v_from + interval '1 month'
    )
  );
end;
$$;

comment on function public.my_class_usage(date) is
  'Athlete: classes she pays in a month (null without a charge) and how many she came to (ADR-0012, ADR-0013).';

revoke all on function public.my_class_usage(date) from public, anon;
grant execute on function public.my_class_usage(date) to authenticated, service_role;

-- Active athletes the admin should look at (design brief 6.1), by name:
--   minorMismatch  her birth date says she is an adult and her account says minor, or the
--                  other way round; isMinor is what the account says
--   withoutPlan    she has never chosen a plan
--   withoutTerms   she has not accepted the current terms and data policy
create function public.athlete_alerts()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_adult_since date := (public.bogota_date(now()) - interval '18 years')::date;
begin
  if not public.is_admin() then
    raise exception 'athlete_alerts: only an admin' using errcode = '42501';
  end if;

  return (
    with athletes as (
      select
        p.id,
        p.is_minor,
        row_number() over (order by p.first_name, p.first_surname, p.id) as position,
        jsonb_build_object(
          'id', p.id,
          'name', p.first_name || ' ' || p.first_surname,
          'isMinor', p.is_minor
        ) as athlete,
        d.birth_date
      from public.profiles p
      left join public.personal_data d on d.profile_id = p.id
      where p.role = 'athlete' and p.status = 'active'
    )
    select jsonb_build_object(
      'minorMismatch', coalesce(
        jsonb_agg(a.athlete order by a.position) filter (where a.is_minor = (a.birth_date <= v_adult_since)),
        '[]'::jsonb
      ),
      'withoutPlan', coalesce(
        jsonb_agg(a.athlete order by a.position) filter (
          where not exists (select 1 from public.plan_selections s where s.athlete_id = a.id)
        ),
        '[]'::jsonb
      ),
      'withoutTerms', coalesce(
        jsonb_agg(a.athlete order by a.position) filter (where not public.current_consents_ok(a.id)),
        '[]'::jsonb
      )
    )
    from athletes a
  );
end;
$$;

comment on function public.athlete_alerts() is
  'Admin: active athletes whose birth date contradicts the minor mark, without a plan, or without the '
  'current terms accepted (ADR-0013, ADR-0021).';

revoke all on function public.athlete_alerts() from public, anon;
grant execute on function public.athlete_alerts() to authenticated, service_role;

notify pgrst, 'reload schema';
