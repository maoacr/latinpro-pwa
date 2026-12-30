-- A coach reads the data of an athlete only while the athlete is in one of her groups.
--
-- ADR-0036  The coach sees contact, emergency and health data "for her athletes".
-- ADR-0022  Health data is sensitive (Law 1581 of 2012).
--
-- coach_teaches_athlete() dates from before athlete_group_memberships: it compared the
-- discipline, modality and level of the enrollment with the groups of the coach, so every
-- coach of a level read the athletes of all the others. It now asks for the group itself.
--
-- It is replaced, not only for health_data, because its four policies protect each other:
-- profiles holds the document number, which is also the password (ADR-0007), so a coach who
-- reads the profile of an athlete could sign in as her and read her health data that way.
-- The policies do not change: health_data_select, personal_data_select,
-- profiles_select_coach_athletes and enrollment_level_history_select.

create or replace function public.coach_teaches_athlete(p_athlete_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.current_app_role() = 'coach'
    and exists (
      select 1 from public.profiles p where p.id = p_athlete_id and p.status = 'active'
    )
    and exists (
      select 1
      from public.groups g
      where g.coach_id = (select auth.uid())
        and public.in_group_on(p_athlete_id, g.id, public.bogota_date(now()))
    );
$$;

comment on function public.coach_teaches_athlete(uuid) is
  'True when the current user is an active coach and the athlete, with an active account, is today '
  '(Bogotá) in one of her groups (ADR-0036). A past or future membership does not count, nor does '
  'sharing the level. Used by the policies of profiles, personal_data, health_data and '
  'enrollment_level_history.';

comment on table public.health_data is
  'Sensitive health data (Law 1581 art. 5-6, ADR-0022): every field optional. Readable only by '
  'the owner, admins and the coach of the group the athlete is in today.';

notify pgrst, 'reload schema';
