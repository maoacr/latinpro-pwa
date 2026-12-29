-- S12 (ADR-0009): one ACTIVE package per discipline, modality, level and number of
-- classes.
--
-- Two active packages of 8 classes for Nivel 2 would show up twice when the athlete
-- picks her plan, with no way to tell them apart. `nulls not distinct` makes the rule
-- hold for recreational packages too, whose level is null.
--
-- The rule covers active rows only, because deactivating a package and creating its
-- replacement with the same size and level is how the catalog already works (S6, and
-- the fixtures of supabase/tests/02_catalog_rls.sql): the inactive row stays for the
-- charges that froze its price (ADR-0009). Reactivating an old package while its
-- replacement is active is what the index then refuses, which is the right moment:
-- that is when the athlete would see both.

create unique index packages_active_catalog_unique
  on public.packages (discipline_id, modality, level, classes_per_month)
  nulls not distinct
  where active;

comment on index public.packages_active_catalog_unique is
  'ADR-0009: the athlete must never see two active packages of the same size for her modality and level.';

notify pgrst, 'reload schema';
