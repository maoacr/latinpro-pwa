-- Profile photos (ADR-0014, ADR-0022, ADR-0035): a private bucket nobody writes to
-- directly, files read only by their owner and active admins, and set_profile_photo as
-- the only way to change personal_data.photo_path.
begin;
create extension if not exists pgtap with schema extensions;

select plan(37);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000061aa', 'ph-admin@test.local'),
  ('00000000-0000-0000-0000-0000000061ab', 'ph-admin-off@test.local'),
  ('00000000-0000-0000-0000-0000000061b1', 'ph-athlete@test.local'),
  ('00000000-0000-0000-0000-0000000061b2', 'ph-other@test.local'),
  ('00000000-0000-0000-0000-0000000061c1', 'ph-coach@test.local'),
  ('00000000-0000-0000-0000-0000000061c2', 'ph-coach-two@test.local');

insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number, is_minor) values
  ('00000000-0000-0000-0000-0000000061aa', 'admin', 'phadmin', 'Ada', 'Admin', 'CC', '610001', false),
  ('00000000-0000-0000-0000-0000000061ab', 'admin', 'phadminoff', 'Ana', 'Inactiva', 'CC', '610002', false),
  ('00000000-0000-0000-0000-0000000061b1', 'athlete', 'phathlete', 'Bea', 'Atleta', 'TI', '610003', true),
  ('00000000-0000-0000-0000-0000000061b2', 'athlete', 'phother', 'Berta', 'Otra', 'TI', '610004', true),
  ('00000000-0000-0000-0000-0000000061c1', 'coach', 'phcoach', 'Carla', 'Coach', 'CC', '610005', false),
  ('00000000-0000-0000-0000-0000000061c2', 'coach', 'phcoachtwo', 'Celia', 'Coach', 'CC', '610006', false);

update public.profiles set status = 'inactive', status_reason_kind = 'other', status_reason = 'Prueba'
where id = '00000000-0000-0000-0000-0000000061ab';

-- Carla teaches Bea: she reads her contact data (ADR-0036) but not her photo.
with grp as (
  insert into public.groups (name, discipline_id, levels, recreational, coach_id)
  select 'Fotos', d.id, '{2}'::smallint[], false, '00000000-0000-0000-0000-0000000061c1'
  from public.disciplines d where d.name = 'Gimnasia artística'
  returning id, discipline_id
), enrollment as (
  insert into public.enrollments (athlete_id, discipline_id, modality, level)
  select '00000000-0000-0000-0000-0000000061b1', discipline_id, 'competitive', 2 from grp
)
insert into public.athlete_group_memberships (athlete_id, group_id, from_date)
select '00000000-0000-0000-0000-0000000061b1', id, '2026-01-01' from grp;

insert into storage.objects (bucket_id, name, metadata) values
  ('profile-photos', '00000000-0000-0000-0000-0000000061b1/11111111-1111-4111-8111-111111111111.webp', '{"mimetype":"image/webp","size":40000}'),
  ('profile-photos', '00000000-0000-0000-0000-0000000061b1/22222222-2222-4222-8222-222222222222.jpg', '{"mimetype":"image/jpeg","size":40000}'),
  ('profile-photos', '00000000-0000-0000-0000-0000000061b2/33333333-3333-4333-8333-333333333333.webp', '{"mimetype":"image/webp","size":40000}'),
  ('profile-photos', '00000000-0000-0000-0000-0000000061c1/44444444-4444-4444-8444-444444444444.webp', '{"mimetype":"image/webp","size":40000}');

create function pg_temp.act_as(p_id text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000061' || p_id, 'role', 'authenticated')::text, true);
$$;
grant execute on function pg_temp.act_as(text) to public;

create function pg_temp.visible_photos() returns integer language sql as $$
  select count(*)::integer from storage.objects where bucket_id = 'profile-photos';
$$;
grant execute on function pg_temp.visible_photos() to public;

-- ---------------------------------------------------------------------------
-- Bucket and grants
-- ---------------------------------------------------------------------------

select results_eq(
  $$select public, allowed_mime_types, file_size_limit from storage.buckets where id = 'profile-photos'$$,
  $$values (false, array['image/webp', 'image/jpeg'], 524288::bigint)$$,
  'the bucket is private, WebP or JPEG only, up to 512 KB'
);
select ok(not has_function_privilege('anon', 'public.set_profile_photo(uuid, text)', 'execute'), 'anon cannot execute set_profile_photo');
select ok(has_function_privilege('authenticated', 'public.set_profile_photo(uuid, text)', 'execute'), 'authenticated can execute set_profile_photo');

-- ---------------------------------------------------------------------------
-- Reading files
-- ---------------------------------------------------------------------------

set local role anon;
select is(pg_temp.visible_photos(), 0, 'anon reads no photo');

set local role authenticated;
select pg_temp.act_as('b1');
select results_eq(
  $$select distinct (storage.foldername(name))[1] from storage.objects where bucket_id = 'profile-photos'$$,
  $$values ('00000000-0000-0000-0000-0000000061b1')$$,
  'an athlete reads only her own folder'
);
select pg_temp.act_as('b2');
select is(
  (select count(*)::integer from storage.objects where bucket_id = 'profile-photos' and name like '%61b1/%'),
  0, 'an athlete cannot read the photo of another athlete'
);
select pg_temp.act_as('c1');
select ok(
  public.coach_teaches_athlete('00000000-0000-0000-0000-0000000061b1'), 'the coach teaches that athlete'
);
select is(
  (select count(*)::integer from storage.objects where bucket_id = 'profile-photos' and name like '%61b1/%'),
  0, 'the coach who teaches her cannot read her photo'
);
select is(pg_temp.visible_photos(), 1, 'a coach reads her own photo');
select pg_temp.act_as('aa');
select is(pg_temp.visible_photos(), 4, 'an active admin reads every photo');
select pg_temp.act_as('ab');
select is(pg_temp.visible_photos(), 0, 'an inactive admin reads none');

-- ---------------------------------------------------------------------------
-- Nobody writes files directly
-- ---------------------------------------------------------------------------

select pg_temp.act_as('b1');
select throws_ok(
  $$insert into storage.objects (bucket_id, name, owner_id)
    values ('profile-photos', '00000000-0000-0000-0000-0000000061b1/55555555-5555-4555-8555-555555555555.webp', '00000000-0000-0000-0000-0000000061b1')$$,
  '42501', null, 'an athlete cannot upload a file herself, not even to her folder'
);
select pg_temp.act_as('aa');
select throws_ok(
  $$insert into storage.objects (bucket_id, name, owner_id)
    values ('profile-photos', '00000000-0000-0000-0000-0000000061b1/55555555-5555-4555-8555-555555555555.webp', '00000000-0000-0000-0000-0000000061aa')$$,
  '42501', null, 'an admin cannot upload a file directly either'
);
select pg_temp.act_as('b1');
select throws_ok(
  $$insert into public.personal_data (profile_id, photo_path)
    values ('00000000-0000-0000-0000-0000000061b1', '00000000-0000-0000-0000-0000000061b1/11111111-1111-4111-8111-111111111111.webp')$$,
  '42501', null, 'photo_path cannot be inserted by hand'
);
select lives_ok(
  $$insert into public.personal_data (profile_id, city) values ('00000000-0000-0000-0000-0000000061b1', 'Bogotá')$$,
  'the rest of the personal data still can'
);
select throws_ok(
  $$update public.personal_data set photo_path = '00000000-0000-0000-0000-0000000061b1/11111111-1111-4111-8111-111111111111.webp'
    where profile_id = '00000000-0000-0000-0000-0000000061b1'$$,
  '42501', null, 'photo_path cannot be updated by hand'
);

-- ---------------------------------------------------------------------------
-- The athlete and her own photo
-- ---------------------------------------------------------------------------

select lives_ok(
  $$select public.set_profile_photo('00000000-0000-0000-0000-0000000061b1', '00000000-0000-0000-0000-0000000061b1/11111111-1111-4111-8111-111111111111.webp')$$,
  'an athlete sets her photo'
);
select results_eq(
  $$select photo_path, city from public.personal_data where profile_id = '00000000-0000-0000-0000-0000000061b1'$$,
  $$values ('00000000-0000-0000-0000-0000000061b1/11111111-1111-4111-8111-111111111111.webp', 'Bogotá')$$,
  'only the photo changes'
);
select lives_ok(
  $$select public.set_profile_photo('00000000-0000-0000-0000-0000000061b1', '00000000-0000-0000-0000-0000000061b1/22222222-2222-4222-8222-222222222222.jpg')$$,
  'she replaces it'
);
select throws_ok(
  $$select public.set_profile_photo('00000000-0000-0000-0000-0000000061b1', '00000000-0000-0000-0000-0000000061b2/33333333-3333-4333-8333-333333333333.webp')$$,
  '23514', null, 'the file of another person is refused'
);
select throws_ok(
  $$select public.set_profile_photo('00000000-0000-0000-0000-0000000061b1', '00000000-0000-0000-0000-0000000061b1/66666666-6666-4666-8666-666666666666.webp')$$,
  '23514', null, 'a file that does not exist is refused'
);
select throws_ok(
  $$select public.set_profile_photo('00000000-0000-0000-0000-0000000061b2', '00000000-0000-0000-0000-0000000061b2/33333333-3333-4333-8333-333333333333.webp')$$,
  '42501', null, 'an athlete cannot change the photo of another athlete'
);
select throws_ok(
  $$select public.set_profile_photo('00000000-0000-0000-0000-0000000061c1', null)$$,
  '42501', null, 'an athlete cannot remove the photo of a coach'
);

-- ---------------------------------------------------------------------------
-- The admin and the coaches
-- ---------------------------------------------------------------------------

select pg_temp.act_as('aa');
select lives_ok(
  $$select public.set_profile_photo('00000000-0000-0000-0000-0000000061c1', '00000000-0000-0000-0000-0000000061c1/44444444-4444-4444-8444-444444444444.webp')$$,
  'an admin sets the photo of a coach without personal data'
);
select throws_ok(
  $$select public.set_profile_photo('00000000-0000-0000-0000-0000000061b1', null)$$,
  '42501', null, 'an admin does not change the photo of an athlete (ADR-0035)'
);
select throws_ok(
  $$select public.set_profile_photo('00000000-0000-0000-0000-0000000061ff', null)$$,
  '42501', null, 'an unknown account is refused'
);
select results_eq(
  $$select photo_path from public.personal_data where profile_id = '00000000-0000-0000-0000-0000000061b1'$$,
  $$values ('00000000-0000-0000-0000-0000000061b1/22222222-2222-4222-8222-222222222222.jpg')$$,
  'the photo of the athlete is untouched and the admin reads its path'
);
select pg_temp.act_as('c1');
select throws_ok(
  $$select public.set_profile_photo('00000000-0000-0000-0000-0000000061c2', null)$$,
  '42501', null, 'a coach cannot change the photo of another coach'
);
select throws_ok(
  $$select public.set_profile_photo('00000000-0000-0000-0000-0000000061b1', null)$$,
  '42501', null, 'a coach cannot change the photo of an athlete'
);
select pg_temp.act_as('ab');
select throws_ok(
  $$select public.set_profile_photo('00000000-0000-0000-0000-0000000061c1', null)$$,
  '42501', null, 'an inactive admin cannot change a photo'
);

-- ---------------------------------------------------------------------------
-- Removing and audit
-- ---------------------------------------------------------------------------

select pg_temp.act_as('b1');
select lives_ok(
  $$select public.set_profile_photo('00000000-0000-0000-0000-0000000061b1', null)$$,
  'an athlete removes her photo'
);
select is(
  (select photo_path from public.personal_data where profile_id = '00000000-0000-0000-0000-0000000061b1'),
  null, 'the photo is no longer linked'
);
select lives_ok(
  $$select public.set_profile_photo('00000000-0000-0000-0000-0000000061b1', null)$$,
  'removing again changes nothing'
);

reset role;
select results_eq(
  $$select action, actor_id from public.audit_log
    where entity = 'profiles' and entity_id = '00000000-0000-0000-0000-0000000061b1' and action like 'profile.photo%' order by id$$,
  $$values ('profile.photo_set', '00000000-0000-0000-0000-0000000061b1'::uuid),
           ('profile.photo_set', '00000000-0000-0000-0000-0000000061b1'::uuid),
           ('profile.photo_removed', '00000000-0000-0000-0000-0000000061b1'::uuid)$$,
  'every change leaves one audit row with who did it'
);
select is(
  (select count(*)::integer from public.audit_log where action like 'profile.photo%' and details <> '{}'::jsonb),
  0, 'the audit rows hold no path'
);
select results_eq(
  $$select actor_id from public.audit_log where entity_id = '00000000-0000-0000-0000-0000000061c1' and action = 'profile.photo_set'$$,
  $$values ('00000000-0000-0000-0000-0000000061aa'::uuid)$$,
  'the photo of a coach is audited with the admin as actor'
);
select throws_ok(
  $$update public.personal_data set photo_path = 'https://example.com/x.webp' where profile_id = '00000000-0000-0000-0000-0000000061b1'$$,
  '23514', null, 'even the server can only store a path in the folder of its owner'
);

select * from finish();
rollback;
