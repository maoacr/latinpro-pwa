-- Only an athlete can have a "Registro civil" (ADR-0036, L83): coaches, admins and the
-- guardian who accepts the terms are adults. The forms do not offer it to them; an athlete
-- writes her own consent and guardians through the Data API, so the rule is also here.
--
-- No row can break these checks: no RC exists before the migration right before this one.

alter table public.profiles
  add constraint profiles_civil_registry_athlete check (doc_type <> 'RC' or role = 'athlete');

alter table public.consents
  add constraint consents_guardian_not_civil_registry check (guardian_doc_type <> 'RC');

alter table public.guardians
  add constraint guardians_not_civil_registry check (doc_type <> 'RC');

notify pgrst, 'reload schema';
