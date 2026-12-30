-- The detail of a group class says who teaches it (brief 4.2, artboard "clase detalle"). An
-- athlete cannot read the profile of her coach, which has the document and the phone: this
-- gives only the name, and only of the groups she is in today.
create function public.my_group_coaches()
returns table (group_id uuid, coach_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.current_app_role() is distinct from 'athlete'::public.app_role then
    raise exception 'my_group_coaches: only an athlete' using errcode = '42501';
  end if;
  return query
    select g.id, p.first_name || ' ' || p.first_surname
    from public.groups g
    join public.profiles p on p.id = g.coach_id
    where public.in_group_on((select auth.uid()), g.id, public.bogota_date(now()));
end;
$$;

comment on function public.my_group_coaches() is
  'Athlete: the name of the coach of each group she is in today, and nothing else of the profile.';
revoke all on function public.my_group_coaches() from public, anon;
grant execute on function public.my_group_coaches() to authenticated, service_role;

notify pgrst, 'reload schema';
