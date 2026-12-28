-- Fix (L51): enrollment and group triggers call public.assert_profile_role(), whose EXECUTE was
-- revoked from public. Remote projects then reject inserts by service_role (admin athlete creation)
-- with "permission denied for function assert_profile_role". The function is security definer and
-- only raises when the referenced profile has the wrong role, so callers that may write these tables
-- need EXECUTE on it. anon stays without it.
grant execute on function public.assert_profile_role(uuid, public.app_role, boolean, text)
  to authenticated, service_role;

notify pgrst, 'reload schema';
