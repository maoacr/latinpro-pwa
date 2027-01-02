-- The app that is open hears of a notice at once, with the notices of the phone on or off
-- (owner, L108).
--
-- ADR-0039  A notice is written with the change it tells. From here on, whoever it is for also gets
--           an empty signal on her own private channel of Supabase Realtime: the app that is open
--           reads its screen again. The signal says nothing by itself, so it leaks nothing; what
--           changed is read as always, with RLS.

-- One signal per notice that is written, taken away or corrected. Reading it or sending it to the
-- phone changes nothing she sees. It never undoes the change that wrote the notice.
create function public.notices_signal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send('{}'::jsonb, 'changed', 'notices:' || coalesce(new.profile_id, old.profile_id), true);
  return null;
exception when others then
  raise warning 'notices_signal: % %', sqlstate, sqlerrm;
  return null;
end;
$$;

comment on function public.notices_signal() is
  'Tells the open apps of the person that her notices changed (ADR-0039). Without anybody '
  'connected it does nothing useful and costs one row that Realtime deletes in three days.';
revoke all on function public.notices_signal() from public, anon, authenticated;

create trigger notices_signal_insert_delete
  after insert or delete on public.notices
  for each row execute function public.notices_signal();
create trigger notices_signal_update
  after update of data on public.notices
  for each row when (old.data is distinct from new.data)
  execute function public.notices_signal();

-- Each active person listens to her own channel. Nobody can write to one: there is no policy for
-- inserting, and the signals come from the database.
create policy notices_signal_own on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and (select realtime.topic()) = 'notices:' || (select auth.uid())
    and (select public.current_app_role()) is not null
  );

notify pgrst, 'reload schema';
