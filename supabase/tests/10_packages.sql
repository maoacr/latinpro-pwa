-- S12 / ADR-0009: a discipline cannot have two ACTIVE packages of the same number of
-- classes for the same modality and level, because the athlete would see duplicates
-- when she picks her plan. Recreational packages have no level, and a NULL level must
-- still collide with another NULL level. Inactive packages are exempt: deactivating one
-- and creating its replacement is how the catalog works (S6), so the rule bites when
-- the old one is reactivated instead.
begin;
create extension if not exists pgtap with schema extensions;

select plan(9);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000b1', 'admin@test.local');
insert into public.profiles (id, role, username, first_name, first_surname, doc_type, doc_number) values
  ('00000000-0000-0000-0000-0000000000b1', 'admin', 'adminpkg', 'Ada', 'Admin', 'CC', '9001');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';

select lives_ok(
  $$insert into public.packages (discipline_id, modality, level, name, classes_per_month, price_cop)
    select id, 'competitive', 2, 'Paquete de 8 clases', 8, 180000
    from public.disciplines where name = 'Gimnasia artística'$$,
  'admin: creates a competitive package'
);

select throws_ok(
  $$insert into public.packages (discipline_id, modality, level, name, classes_per_month, price_cop)
    select id, 'competitive', 2, 'Otro nombre', 8, 200000
    from public.disciplines where name = 'Gimnasia artística'$$,
  '23505', null,
  'same discipline, modality, level and classes: rejected even with another name and price'
);

select lives_ok(
  $$insert into public.packages (discipline_id, modality, level, name, classes_per_month, price_cop)
    select id, 'competitive', 3, 'Paquete de 8 clases', 8, 190000
    from public.disciplines where name = 'Gimnasia artística'$$,
  'another level with the same number of classes is allowed'
);

select lives_ok(
  $$insert into public.packages (discipline_id, modality, level, name, classes_per_month, price_cop)
    select id, 'competitive', 2, 'Paquete de 12 clases', 12, 240000
    from public.disciplines where name = 'Gimnasia artística'$$,
  'another number of classes on the same level is allowed'
);

select lives_ok(
  $$insert into public.packages (discipline_id, modality, level, name, classes_per_month, price_cop)
    select id, 'recreational', null, 'Paquete de 8 clases', 8, 150000
    from public.disciplines where name = 'Gimnasia artística'$$,
  'the recreational package of 8 classes does not collide with the competitive one'
);

-- NULL levels must collide with each other: without `nulls not distinct` the database
-- would accept unlimited duplicates of every recreational package.
select throws_ok(
  $$insert into public.packages (discipline_id, modality, level, name, classes_per_month, price_cop)
    select id, 'recreational', null, 'Recreativo 8', 8, 160000
    from public.disciplines where name = 'Gimnasia artística'$$,
  '23505', null,
  'two recreational packages of 8 classes: rejected (null levels are not distinct)'
);

select lives_ok(
  $$insert into public.packages (discipline_id, modality, level, name, classes_per_month, price_cop)
    select id, 'recreational', null, 'Paquete de 8 clases', 8, 150000
    from public.disciplines where name = 'Porras'$$,
  'another discipline may repeat the same package'
);

-- Replacing a package: deactivate the old one, create the new one with the same size
-- and level. The old row stays for the charges that froze its price (ADR-0009).
update public.packages set active = false where name = 'Paquete de 12 clases';

select lives_ok(
  $$insert into public.packages (discipline_id, modality, level, name, classes_per_month, price_cop)
    select id, 'competitive', 2, 'Paquete de 12 clases 2027', 12, 250000
    from public.disciplines where name = 'Gimnasia artística'$$,
  'an inactive package does not block its replacement'
);

-- Reactivating the old one is the moment the athlete would see both, so that is what
-- the rule refuses.
select throws_ok(
  $$update public.packages set active = true where name = 'Paquete de 12 clases'$$,
  '23505', null,
  'reactivating a package whose replacement is active: rejected'
);

select * from finish();
rollback;
