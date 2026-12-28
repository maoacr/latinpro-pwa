begin;
select plan(3);

select ok(
  has_function_privilege('service_role', 'public.assert_profile_role(uuid, public.app_role, boolean, text)', 'execute'),
  'service_role can execute assert_profile_role (enrollment/group triggers)'
);
select ok(
  has_function_privilege('authenticated', 'public.assert_profile_role(uuid, public.app_role, boolean, text)', 'execute'),
  'authenticated can execute assert_profile_role (admin writes under RLS)'
);
select ok(
  not has_function_privilege('anon', 'public.assert_profile_role(uuid, public.app_role, boolean, text)', 'execute'),
  'anon cannot execute assert_profile_role'
);

select * from finish();
rollback;
